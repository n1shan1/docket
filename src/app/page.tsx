import Link from "next/link";
import { FollowUps } from "@/components/landing/follow-ups";
import { StartDemo } from "@/components/start-demo";
import { TCard } from "@/components/tcard";
import { contactUrl } from "@/lib/contact";
import { myBusiness } from "@/lib/session";
import type { Card } from "@/lib/store";

// The cards on this page use a fixed week, so they look the same on every visit.
const WEDNESDAY = "2027-06-09";
const NOW = new Date("2027-06-09T13:15:00Z");
const BASE = {
  id: "example", status: "new", service: "Storm damage repair", urgency: "soon", source: "website_form", needs_reply_since: null, follow_ups_stopped: null, next_action: null, next_action_on: null, enquiries: 1,
  created_at: "2027-06-09T00:40:00Z", last_enquiry_at: "2027-06-09T00:40:00Z", customer: { name: "Marguerite Dell", phone: "", address: null }, team_member: null, message: [], appointment: [],
};
const show = (changes: object = {}, now = NOW) => <TCard lead={{ ...BASE, ...changes } as unknown as Card} today={WEDNESDAY} now={now} timeZone="America/New_York" />;

const TROUBLE = [
  ["A message doesn’t go out", "The card says so in red. One button sends it again, and the follow-ups wait until you decide."],
  ["Two customers want the same time", "Both get it if two of your crew are free. If not, one gets it and the other chooses again. Nobody is booked twice."],
  ["A customer cancels", "The time is free again, and the card says it needs a next step."],
  ["You forget a job", "A card with no next step says “No next action” until you give it one."],
  ["Someone sends STOP", "All messages end. Filling in the form again doesn’t restart them."],
];
const PARTS = [
  ["Messages", "A simulated phone. Nothing is sent.", "Your WhatsApp Business number and your email."],
  ["Calendar", "The app’s own.", "The app’s own, or Cal.com."],
  ["Enquiries", "A sample roofing form.", "The form on your website. The app also takes requests from an AI receptionist."],
  ["Rules", "Sample hours, services and crew.", "Your hours, days off, services, crew and wording."],
];
const QUESTIONS = [
  ["Does it message people who didn’t agree?", "No. The form asks for each channel, and without a yes nothing is sent. It isn’t for cold messages or bulk campaigns."],
  ["Is it AI?", "No. The messages are fixed texts, and rules decide when they go. You always know what a customer was told."],
  ["Can customers change a visit?", "Yes, from the link in their message. They don’t need an account."],
  ["What happens to what I type in the demo?", "Only you can see your demo. It’s deleted within 25 hours."],
];
const heading = "text-3xl leading-[1.1] font-extrabold sm:text-[2.75rem]";
const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-6";

export default async function Home() {
  const business = await myBusiness();
  const contact = contactUrl();
  const demo = business ? <Link href="/demo" className="button text-lg">Open your demo</Link> : <StartDemo />;
  return (
    <>
      <header className="bg-ink text-white">
        <div className={`${wrap} flex min-h-14 flex-wrap items-center justify-between gap-x-6`}>
          <p className="font-extrabold">Lead board</p>
          <nav aria-label="Page" className="flex gap-5">
            <a href="#follow-ups" className="link inline-flex min-h-11 items-center">Follow-ups</a>
            <a href="#your-version" className="link inline-flex min-h-11 items-center">Your version</a>
          </nav>
        </div>
      </header>
      <main className="flex-1">
        <section className={`${wrap} grid gap-12 py-12 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:py-20`}>
          <div className="self-center">
            <h1 className="text-[2.6rem] leading-[1.05] font-extrabold sm:text-6xl">Answer every enquiry while you&rsquo;re still on the roof.</h1>
            <p className="mt-5 max-w-[34rem] text-lg">Someone fills in the form on your website. They get a reply at once with your free times, then follow-ups until they book a visit. You get one clear card on your board.</p>
            <div className="mt-7">{demo}</div>
            <p className="mt-3 max-w-[34rem] text-muted">No sign-up. Be the customer on a phone and watch the owner&rsquo;s board change. It takes about a minute.</p>
          </div>
          <div inert aria-hidden="true" className="grid content-center gap-3 text-[0.9375rem] leading-snug">
            <div className="hang sheet mr-10 p-4 sm:mr-20"><p className="text-sm text-muted">Your website form, 8:40 PM</p><p className="mt-1">The wind took some shingles off. Can someone come and look?</p></div>
            <div className="hang ml-10 rounded-xl bg-ink p-4 text-white [animation-delay:500ms] sm:ml-20"><p className="text-sm text-steel">Your reply, 8:40 PM</p><p className="mt-1">Hi Marguerite, this is Harrow & Pike Roofing. We have your enquiry about storm damage repair. The next free times are Wed, Jun 9 at 8:00 AM, 9:30 AM, and 11:00 AM.</p></div>
            <div className="mt-2 mr-10 rounded bg-slot p-3 pb-5 sm:mr-20"><p className="mb-2 px-1 font-extrabold">New</p><div className="hang [animation-delay:1000ms]">{show({ next_action: "Call back", next_action_on: WEDNESDAY, team_member: { name: "Caleb Harrow" } }, new Date("2027-06-09T00:40:20Z"))}</div></div>
          </div>
        </section>

        <section id="follow-ups" aria-labelledby="h-follow-ups" className="scroll-mt-4 bg-slot py-14 sm:py-20">
          <div className={wrap}>
            <h2 id="h-follow-ups" className={heading}>It keeps asking, so you don&rsquo;t have to.</h2>
            <p className="mt-4 mb-7 max-w-[36rem] text-lg">Marguerite asks for a visit on Tuesday evening, after you&rsquo;ve closed. Choose what happens next.</p>
            <FollowUps cards={{
              nothing: show({}, new Date("2027-06-12T13:01:00Z")),
              books: show({ status: "booked", next_action: "Visit", next_action_on: "2027-06-10", appointment: [{ starts_at: "2027-06-10T12:00:00Z" }], team_member: { name: "Caleb Harrow" } }),
              replies: show({ needs_reply_since: NOW.toISOString() }),
              stop: show(),
            }} />
          </div>
        </section>

        <section className={`${wrap} grid items-center gap-10 py-16 sm:py-24 lg:grid-cols-[1fr_1.1fr] lg:gap-20`}>
          <div>
            <h2 className={heading}>One customer, one card. Even if they ask twice.</h2>
            <p className="mt-4 max-w-[34rem] text-lg">Worried people send the form again. If the phone number matches an open job, the new words join its card, however the number was typed. Nobody calls the same customer twice.</p>
          </div>
          <div inert aria-hidden="true">
            <div className="grid grid-cols-2 gap-4 text-[0.9375rem] leading-snug">
              <div className="sheet p-4"><p className="font-semibold">614-555-0157</p><p className="mt-1">Water is coming through the kitchen ceiling right now.</p></div>
              <div className="sheet mt-8 p-4"><p className="font-semibold">(614) 555 0157</p><p className="mt-1">Did you get my message? It&rsquo;s getting worse.</p></div>
            </div>
            <svg viewBox="0 0 400 56" className="block w-full" fill="none" stroke="#1b2024" strokeWidth="2.5"><path d="M100 0v14q0 14 14 14h172q14 0 14-14V0M200 28v22m-8-8 8 8 8-8" /></svg>
            <div className="mx-auto max-w-80 rounded bg-slot p-3 pb-5">
              {show({ service: "Leak repair", urgency: "emergency", enquiries: 2, created_at: "2027-06-09T12:24:00Z", last_enquiry_at: "2027-06-09T13:06:00Z", next_action: "Call back", next_action_on: WEDNESDAY, customer: { name: "Dorothy Vance" }, team_member: { name: "Caleb Harrow" } })}
            </div>
          </div>
        </section>

        <section className="bg-ink py-16 text-white sm:py-24">
          <div className={`${wrap} grid gap-x-16 gap-y-8 lg:grid-cols-[1fr_2fr]`}>
            <h2 className={heading}>When something goes wrong, you see it.</h2>
            <dl>
              {TROUBLE.map(([problem, result]) => (
                <div key={problem} className="grid gap-x-8 gap-y-1 border-t border-field py-5 sm:grid-cols-[13rem_1fr]">
                  <dt className="text-lg leading-snug font-semibold">{problem}</dt><dd className="text-steel">{result}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="your-version" aria-labelledby="h-your-version" className={`${wrap} scroll-mt-4 py-16 sm:py-24`}>
          <h2 id="h-your-version" className={heading}>What changes in your version</h2>
          <p className="mt-4 max-w-[40rem] text-lg">The rules, the board and the booking page work today. The links to WhatsApp, email and Cal.com aren&rsquo;t built yet, because each one needs your own account.</p>
          <div className="mt-8">
            <div aria-hidden="true" className="hidden grid-cols-[9rem_1fr_1fr] gap-x-8 px-5 pb-2 font-semibold sm:grid"><span /><span>In this demo</span><span>In your version</span></div>
            <dl className="sheet divide-y divide-rule">
              {PARTS.map(([part, now, yours]) => (
                <div key={part} className="grid gap-x-8 gap-y-1 px-5 py-4 sm:grid-cols-[9rem_1fr_1fr]">
                  <dt className="font-extrabold">{part}</dt>
                  <dd className="text-muted"><span className="font-semibold sm:sr-only">In this demo: </span>{now}</dd>
                  <dd><span className="font-semibold sm:sr-only">In your version: </span>{yours}</dd>
                </div>
              ))}
            </dl>
          </div>
          <h2 className="mt-16 text-2xl font-extrabold">Questions</h2>
          <dl className="mt-5 grid gap-x-16 gap-y-7 sm:grid-cols-2">
            {QUESTIONS.map(([question, answer]) => <div key={question}><dt className="text-lg font-semibold">{question}</dt><dd className="mt-1 max-w-[34rem]">{answer}</dd></div>)}
          </dl>
        </section>

        <section className="bg-marigold py-14 sm:py-20">
          <div className={`${wrap} flex flex-wrap items-center justify-between gap-x-12 gap-y-6`}>
            <h2 className={`${heading} max-w-[18ch]`}>See it from your customer&rsquo;s side.</h2>
            <div className="flex flex-wrap items-start gap-3">{demo}{contact && <a href={contact} className="button quiet text-lg">Ask for one like this</a>}</div>
          </div>
        </section>
      </main>
    </>
  );
}
