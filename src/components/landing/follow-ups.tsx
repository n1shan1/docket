"use client";

import { useState, type ReactNode } from "react";

// The times are what the app really does with an enquiry on a Tuesday at 8:40 PM. A test in tests/messages.db.test.ts checks them.
const MESSAGES = [
  { when: "Tuesday, 8:40 PM", why: "At once, day or night.", text: "Hi Marguerite, this is Harrow & Pike Roofing. We have your enquiry about storm damage repair. Choose a time for a visit:" },
  { when: "Wednesday, 8:00 AM", why: "One hour later you’re closed, so it waits until you open.", text: "Hi Marguerite, it’s Harrow & Pike Roofing again. Would you like us to come and look? Choose a time:" },
  { when: "Thursday, 8:00 AM", why: "After one day, when you open.", text: "Hi Marguerite, your enquiry about storm damage repair is still open with Harrow & Pike Roofing. Choose a time for a visit:" },
  { when: "Saturday, 9:00 AM", why: "After three days, when you open. Then it stops.", text: "Hi Marguerite, this is our last message about your storm damage repair. If you still want a visit, choose a time:" },
];
const CHOICES = {
  nothing: { label: "She doesn’t answer", event: "No answer all week. All four messages go out, then it’s your turn.", unsent: "" },
  books: { label: "She books", event: "Wednesday, 9:15 AM: Marguerite books Thursday at 8:00 AM. The follow-ups stop.", unsent: "Not sent. A visit is booked." },
  replies: { label: "She replies", event: "Wednesday, 9:15 AM: Marguerite writes “Can you come after work?” The follow-ups stop, and a person takes over.", unsent: "Not sent. She replied." },
  stop: { label: "She sends STOP", event: "Wednesday, 9:15 AM: Marguerite sends STOP. She gets no more messages.", unsent: "Not sent. She asked for no messages." },
};
export type Choice = keyof typeof CHOICES;

/** The follow-up rules as something to play with. "cards" is what the board shows after each choice. */
export function FollowUps({ cards }: { cards: Record<Choice, ReactNode> }) {
  const [choice, setChoice] = useState<Choice>("nothing");
  const { event, unsent } = CHOICES[choice];
  return (
    <div>
      <div role="group" aria-label="What Marguerite does" className="flex flex-wrap gap-2">
        {(Object.keys(CHOICES) as Choice[]).map((key) => (
          <button key={key} type="button" aria-pressed={choice === key} onClick={() => setChoice(key)} className="button quiet">{CHOICES[key].label}</button>
        ))}
      </div>
      <p role="status" className="mt-5 max-w-[60ch] text-lg font-semibold sm:min-h-14">{event}</p>
      <ol className="rail mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {MESSAGES.map((m, i) => {
          const off = !!unsent && i > 1;
          return (
            <li key={m.when} data-off={off} className="slot flex flex-col">
              <h3 className="text-lg font-extrabold">{m.when}</h3>
              <p className="mt-1 text-[0.9375rem] leading-snug text-ink/85 lg:min-h-16">{m.why}</p>
              <div className="relative mt-3 flex-1">
                <p className="bubble h-full rounded-xl bg-white px-3.5 py-3 text-[0.9375rem] leading-snug">{m.text} <span className="font-semibold underline underline-offset-4">open booking page</span></p>
                {off && <p key={choice} className="cancel absolute inset-0 grid place-content-center rounded-xl border-2 border-dashed border-field bg-slot p-4 text-center font-semibold">{unsent}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-8 grid items-center gap-x-8 gap-y-3 sm:grid-cols-[19rem_minmax(0,1fr)]">
        <p className="text-lg font-semibold sm:order-1">This is the card on your board by then.</p>
        <div key={choice} className="hang" inert aria-hidden="true">{cards[choice]}</div>
      </div>
    </div>
  );
}
