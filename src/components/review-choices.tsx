"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { askForHelp, codeOpened, reviewOpened } from "@/lib/review-actions";

type From = { token: string; helped: boolean } | { code: string; place: "door" | "invoice" | "van"; form: string };

/** Google's form and private help, always both and always in this order. Nobody is asked first whether they're happy. */
export function ReviewChoices({ from, business, phone, googleUrl }: { from: From; business: string; phone: string; googleUrl: string | null }) {
  const [google, setGoogle] = useState(false);
  const known = "token" in from;
  const report = (chosen: boolean) => { (known ? reviewOpened(from.token, chosen ? "google" : "page") : codeOpened(from.code, from.place, chosen)).catch(() => {}); };

  const reported = useRef(false);
  useEffect(() => {
    // Mail programs and chat apps fetch links to check them. Only a page that someone can see counts as opened.
    const seen = () => { if (document.visibilityState === "visible" && !reported.current) { reported.current = true; report(false); } };
    seen();
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Once for each page, whatever changes on it.
  }, []);

  return (
    <div className="@container">
      <div className="grid gap-x-8 gap-y-6 @lg:grid-cols-2">
        <section aria-labelledby="google" className="flex flex-col items-start">
          <h2 id="google" className="text-xl font-extrabold">Tell everyone</h2>
          <p className="mt-1 mb-4">Your review is public on Google, with your Google name.</p>
          {googleUrl ? <a href={googleUrl} target="_blank" rel="noreferrer" className="button w-full" onClick={() => report(true)}>Write a review on Google</a>
            : <button type="button" className="button w-full" aria-expanded={google} onClick={() => { setGoogle(true); report(true); }}>Write a review on Google</button>}
          {google && <p role="status" className="mt-3 rounded bg-rule p-3 text-[0.9375rem]">Google&rsquo;s own form opens here. {business} is invented, so there is nothing to review.</p>}
        </section>
        <section aria-labelledby="help" className="flex flex-col items-start">
          <h2 id="help" className="text-xl font-extrabold">Tell only us</h2>
          <p className="mt-1 mb-4">If something isn&rsquo;t right, we&rsquo;ll call you. Nobody else reads it.</p>
          {known ? <Help token={from.token} helped={from.helped} phone={phone} /> : <a href={`/enquire/${from.form}`} className="button w-full">Write to us privately</a>}
        </section>
      </div>
    </div>
  );
}

function Help({ token, helped, phone }: { token: string; helped: boolean; phone: ReactNode }) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  /** The same words sent again after a lost connection keep their ID, so they arrive once. */
  const last = useRef({ text: "", id: "" });
  if (sent) return <p role="status" className="w-full rounded bg-rule p-3 font-semibold">We have your message, and someone will call you.</p>;
  return (
    <form className="w-full" onSubmit={(e) => {
      e.preventDefault();
      if (last.current.text !== text) last.current = { text, id: crypto.randomUUID() };
      start(async () => {
        setError("");
        const problem = await askForHelp(token, last.current.id, text).catch(() => `We couldn't reach the server. Your words are still here. Try again, or call ${phone}.`);
        if (problem) setError(problem); else setSent(true);
      });
    }}>
      {helped && <p className="mb-2">We already have a message from you. You can add to it.</p>}
      <label htmlFor="help-text" className="font-semibold">What isn&rsquo;t right?</label>
      <textarea id="help-text" className="field mt-1" rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
      <button disabled={pending} className="button mt-3 w-full">{pending ? "Sending…" : "Send it to us"}</button>
      {error && <p role="alert" className="mt-2 font-semibold text-alarm">{error}</p>}
    </form>
  );
}
