"use client";

import { useState, useTransition } from "react";
import { bookVisit, cancelVisit } from "@/lib/visit-actions";

type Day = { day: string; label: string; times: { startsAt: string; label: string }[] };

export function VisitPicker({ token, asOwner, zone, current, days, none, daysShown = 5 }: { daysShown?: number; token: string; asOwner: boolean; zone: string; current: { startsAt: string; label: string; who: string } | null; days: Day[]; none: string }) {
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<"view" | "change" | "cancel">("view");
  const [chosen, setChosen] = useState("");
  const [all, setAll] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const choosing = !current || mode === "change";
  // A time that someone else has taken is gone from the list, so it can't stay chosen.
  const choice = days.flatMap((d) => d.times.map((t) => ({ ...t, day: d.label }))).find((t) => t.startsAt === chosen);

  const run = (change: () => Promise<string | undefined>, success: string) => start(async () => {
    setError("");
    setDone("");
    const problem = await change().catch(() => "We couldn't reach the server. Check your connection and try again.");
    if (problem) { setError(problem); return; }
    setDone(success);
    setMode("view");
    setChosen("");
  });

  // Laid out by its own width, because the demo shows it inside a phone.
  return (
    <div className="@container">
      <p role="status" className={done ? "mb-4 font-semibold" : "sr-only"}>{done}</p>
      {current && (
        <section aria-label="Booked visit" className="sheet mb-6 p-5 @md:p-6">
          <p className="text-2xl font-extrabold">{current.label}</p>
          <p>{current.who} {asOwner ? "is going." : "will come."}</p>
          {mode === "cancel" ? (
            <div className="mt-4">
              <p className="font-semibold">Cancel this visit? The time becomes free for someone else.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" autoFocus disabled={pending} className="button" onClick={() => run(() => cancelVisit({ token, asOwner, startsAt: current.startsAt }), "The visit is canceled.")}>{pending ? "Canceling…" : "Yes, cancel it"}</button>
                <button type="button" disabled={pending} className="button quiet" onClick={() => setMode("view")}>Keep it</button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={pending} aria-expanded={mode === "change"} className="button quiet" onClick={() => { setMode(mode === "change" ? "view" : "change"); setChosen(""); }}>{mode === "change" ? "Keep this time" : "Change the time"}</button>
              <button type="button" disabled={pending} className="button quiet" onClick={() => setMode("cancel")}>Cancel the visit</button>
            </div>
          )}
        </section>
      )}
      {!choosing && error && <p role="alert" className="font-semibold text-alarm">{error}</p>}

      {choosing && (days.length ? (
        <section aria-labelledby="times">
          <h2 id="times" className="text-xl font-extrabold">{current ? "Choose a new time" : "Free times"}</h2>
          <p className="text-muted">Shown in {zone}.</p>
          <ol className="mt-3 grid gap-3">
            {(all ? days : days.slice(0, daysShown)).map((d) => (
              <li key={d.day} className="grid gap-x-4 gap-y-2 rounded bg-slot p-3 @md:grid-cols-[8.5rem_1fr]">
                <h3 id={d.day} className="font-extrabold @md:pt-2.5">{d.label}</h3>
                <div role="group" aria-labelledby={d.day} className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
                  {d.times.map((t) => (
                    <button key={t.startsAt} type="button" aria-pressed={t.startsAt === chosen} className={`button px-2! ${t.startsAt === chosen ? "" : "bg-white! text-ink! hover:bg-rule!"}`} onClick={() => { setChosen(t.startsAt); setError(""); }}>{t.label}</button>
                  ))}
                </div>
              </li>
            ))}
          </ol>
          {!all && days.length > daysShown && <button type="button" className="button quiet mt-3" onClick={() => setAll(true)}>Show later days</button>}
          {(choice || error) && (
            <div className="sticky bottom-0 mt-4 rounded-t bg-white p-4 shadow-[0_-2px_0_var(--color-edge)]">
              {choice && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-lg font-extrabold">{choice.day} at {choice.label}</p>
                  <button type="button" disabled={pending} className="button" onClick={() => run(() => bookVisit({ token, asOwner, startsAt: choice.startsAt, from: current?.startsAt }), current ? "The visit is moved." : "Done. The visit is booked.")}>{pending ? "Saving…" : current ? "Move the visit" : "Book this time"}</button>
                </div>
              )}
              {error && <p role="alert" className="font-semibold text-alarm">{error}</p>}
            </div>
          )}
        </section>
      ) : <p className="sheet p-5 font-semibold">{none}</p>)}
    </div>
  );
}
