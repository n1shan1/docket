"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Fields } from "@/lib/enquiry";

const EXAMPLE = { name: "Marguerite Dell", phone: "(614) 555-0190", email: "marguerite.dell@example.com", address: "52 Larkhill Dr, Columbus, OH", service: "Storm damage repair", urgency: "soon", note: "The wind took some shingles off above the garage." };
const HOW_SOON = [["emergency", "It’s an emergency", "Water is coming in or something may fall."], ["soon", "This week", ""], ["flexible", "I’m flexible", ""]] as const;

export function EnquiryForm({ form, services, phone, demo, inPhone }: { form: string; services: string[]; phone: string; demo: boolean; /** Inside the demo's phone, where the reply replaces this form. */ inPhone?: boolean }) {
  const router = useRouter();
  const submit = useRef<HTMLButtonElement>(null);
  const ref = useRef<HTMLFormElement>(null);
  /** The last attempt. Sending the same answers again reuses its ID, so a retry can't create a second enquiry. */
  const last = useRef({ answers: "", id: "" });
  const [state, setState] = useState<"ready" | "sending" | "sent">("ready");
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Fields>({});

  useEffect(() => {
    if (!inPhone || state !== "sent") return;
    router.refresh();
    const timer = setInterval(() => router.refresh(), 700);
    return () => clearInterval(timer);
  }, [inPhone, state, router]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "sending") return;
    const data = new FormData(event.currentTarget);
    const answers = { ...Object.fromEntries(data), emailConsent: data.has("emailConsent"), whatsappConsent: data.has("whatsappConsent") };
    const key = JSON.stringify(answers);
    if (last.current.answers !== key) last.current = { answers: key, id: crypto.randomUUID() };
    setState("sending");
    setError("");
    setFields({});
    try {
      const response = await fetch("/api/enquiries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ form, submission: last.current.id, ...answers }), signal: AbortSignal.timeout(20_000) });
      if (response.ok) {
        last.current = { answers: "", id: "" };
        setState("sent");
        return;
      }
      const problem = (await response.json()) as { error: string; fields?: Fields };
      setError(problem.error);
      setFields(problem.fields ?? {});
      const first = Object.keys(problem.fields ?? {}).length ? [...ref.current!.elements].find((e) => (e as HTMLInputElement).name in problem.fields!) : null;
      (first as HTMLElement | null)?.focus();
    } catch {
      setError(`We couldn't reach the server. Your answers are still here. Try again, or call ${phone}.`);
    }
    setState("ready");
  }

  function fillExample() {
    for (const [name, value] of Object.entries(EXAMPLE)) {
      const field = ref.current!.elements.namedItem(name) as HTMLInputElement | RadioNodeList;
      field.value = value;
    }
    (ref.current!.elements.namedItem("whatsappConsent") as HTMLInputElement).checked = true;
    submit.current?.focus(); // Everything is filled in, so sending is next.
  }

  if (state === "sent" && inPhone) return <p role="status" className="sheet p-5 font-semibold">Sent. Waiting for the reply…</p>;

  if (state === "sent") {
    return (
      <div className="sheet p-5 sm:p-8">
        <h2 ref={(h) => h?.focus()} tabIndex={-1} className="text-2xl font-extrabold outline-none">Thanks, we have your enquiry</h2>
        <p className="mt-2">If anything changes, send the form again with the same phone number. It joins this enquiry.</p>
        {demo && <p className="mt-4 rounded bg-rule p-4">This is a demo, so nobody will call. <Link href="/pipeline" className="link font-semibold">See it on the lead board</Link></p>}
        <button type="button" className="button quiet mt-5" onClick={() => setState("ready")}>Send another enquiry</button>
      </div>
    );
  }

  const input = (name: string) => ({ id: name, name, className: "field mt-1", "aria-invalid": !!fields[name], "aria-describedby": fields[name] ? `${name}-error` : undefined });
  const row = (name: string, label: string, control: ReactNode, optional = false) => (
    <div>
      <label htmlFor={name} className="font-semibold">{label}{optional && <span className="font-normal text-muted"> (optional)</span>}</label>
      {control}
      <FieldError name={name} fields={fields} />
    </div>
  );
  return (
    <div className="@container">
    <form ref={ref} onSubmit={send} noValidate className={`sheet grid gap-5 ${inPhone ? "p-4" : "p-5 @md:p-8"}`}>
      {demo && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded bg-rule p-4">
          <p>This is what your customers see. Use made-up details.</p>
          <button type="button" className={`button ${inPhone ? "" : "quiet"}`} onClick={fillExample}>Fill in an example</button>
        </div>
      )}
      {row("service", "What do you need?", <select {...input("service")} defaultValue=""><option value="" disabled>Choose a service</option>{services.map((s) => <option key={s}>{s}</option>)}</select>)}
      <fieldset aria-describedby={fields.urgency ? "urgency-error" : undefined}>
        <legend className="font-semibold">How soon?</legend>
        <div className="mt-1 grid gap-2">
          {HOW_SOON.map(([value, label, hint]) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded border-[1.5px] border-field px-3 py-2 has-checked:border-ink has-checked:bg-rule">
              <input type="radio" name="urgency" value={value} className="size-5 shrink-0 accent-ink" /><span>{label}{hint && <span className="block text-sm text-muted">{hint} For the fastest help, call {phone}.</span>}</span>
            </label>
          ))}
        </div>
        <FieldError name="urgency" fields={fields} />
      </fieldset>
      {row("note", "What’s happening?", <textarea {...input("note")} rows={3} maxLength={2000} />, true)}
      {row("address", "Address of the property", <input {...input("address")} autoComplete="street-address" maxLength={200} />, true)}
      <div className="grid gap-5 @md:grid-cols-2">
        {row("name", "Your name", <input {...input("name")} autoComplete="name" maxLength={100} />)}
        {row("phone", "Phone", <input {...input("phone")} type="tel" autoComplete="tel" maxLength={30} />)}
      </div>
      {row("email", "Email", <input {...input("email")} type="email" autoComplete="email" maxLength={200} />, true)}
      <fieldset>
        <legend className="font-semibold">May we also message you about this job?</legend>
        <p className="text-muted">That includes asking for a review when it&rsquo;s done. If you choose neither, we&rsquo;ll call.</p>
        {([["whatsappConsent", "Yes, by WhatsApp"], ["emailConsent", "Yes, by email"]] as const).map(([name, label]) => (
          <label key={name} className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" name={name} className="size-5 accent-ink" />{label}</label>
        ))}
      </fieldset>
      <div aria-hidden="true" className="absolute -left-[9999px]"><label>Leave this empty<input name="leaveEmpty" tabIndex={-1} autoComplete="off" /></label></div>
      <div>
        <button ref={submit} disabled={state === "sending"} className="button w-full text-lg @md:w-auto">{state === "sending" ? "Sending…" : "Send enquiry"}</button>
        <p role="alert" className="mt-2 font-semibold text-alarm">{error}</p>
      </div>
    </form>
    </div>
  );
}

function FieldError({ name, fields }: { name: string; fields: Fields }) {
  return fields[name] ? <p id={`${name}-error`} className="mt-1 font-semibold text-alarm">{fields[name]}</p> : null;
}
