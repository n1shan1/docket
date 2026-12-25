import Link from "next/link";
import { BoardRack } from "@/components/landing/board-rack";
import { FollowUps } from "@/components/landing/follow-ups";
import { NightScene, Street } from "@/components/landing/night-scene";
import { Tilt } from "@/components/landing/tilt";
import { Words } from "@/components/landing/words";
import { Hanger } from "@/components/hanger";
import { QrCode } from "@/components/qr-code";
import { StartDemo } from "@/components/start-demo";
import { TCard } from "@/components/tcard";
import { contactUrl } from "@/lib/contact";
import { myBusiness } from "@/lib/session";
import { siteAddress } from "@/lib/site";
import type { Card } from "@/lib/store";

// The cards on this page use a fixed week, so they look the same on every visit.
const WEDNESDAY = "2027-06-09";
const NOW = new Date("2027-06-09T13:15:00Z");
const BASE = {
  id: "example", status: "new", service: "Storm damage repair", urgency: "soon", source: "website_form", needs_reply_since: null, follow_ups_stopped: null, next_action: null, next_action_on: null, enquiries: 1,
  created_at: "2027-06-09T00:40:00Z", last_enquiry_at: "2027-06-09T00:40:00Z", customer: { name: "Marguerite Dell", phone: "", address: null }, team_member: null, message: [], appointment: [],
};
const show = (changes: object = {}, now = NOW) => <TCard lead={{ ...BASE, ...changes } as unknown as Card} today={WEDNESDAY} now={now} timeZone="America/New_York" />;

const NIGHT = [
  ["Tuesday, 8:40 PM", "You’ve closed. A form comes in.", "It becomes a card on your board, with everything Marguerite wrote."],
  ["Still 8:40 PM", "She gets a reply at once.", "It says who you are and links to your free times."],
  ["Wednesday, 8:00 AM", "You open. It asks again.", "She hasn’t booked, so the next message goes out. It waited until you were open."],
  ["Wednesday, 9:15 AM", "She books. The rest stops.", "Her card moves to Booked, and the messages still to come are cancelled."],
] as const;
const person = (name: string, service: string, urgency: string, more: object = {}) => show({ service, urgency, customer: { name, phone: "", address: null }, next_action: "Call back", next_action_on: WEDNESDAY, ...more });
const DEMO_STEPS = [
  "Send an enquiry as the customer.",
  "Read the reply on a phone.",
  "Choose a time for the visit.",
  "See the card move to Booked on the owner’s board.",
  "Finish the job, and open the review request.",
];
const PARTS = [
  ["Messages", "A simulated phone. Nothing is sent.", "Your WhatsApp Business number and your email."],
  ["Calendar", "The app’s own.", "The app’s own, or Cal.com."],
  ["Enquiries", "A sample roofing form.", "The form on your website. The app also takes requests from an AI receptionist."],
  ["Reviews", "The page stops where Google’s form would open.", "Your own Google review link."],
  ["Rules", "Sample hours, services and crew.", "Your hours, days off, services, crew and wording."],
];
const FAIR = [
  ["Everyone is asked.", "Also a customer who complained."],
  ["Private help stands beside the public review.", "Never in place of it, and nobody is asked first whether they’re happy."],
  ["Nothing is offered in return.", "No discount and no gift. Google forbids both."],
];
const QUESTIONS = [
  ["Does it message people who didn’t agree?", "No. The form asks for each channel, and without a yes nothing is sent. It isn’t for cold messages or bulk campaigns."],
  ["Can I ask only happy customers for a review?", "No. Google forbids it, so there is no switch for it. Everyone with a finished job is asked the same way."],
  ["Is it AI?", "No. The messages are fixed texts, and rules decide when they go. You always know what a customer was told."],
  ["Can customers change a visit?", "Yes, from the link in their message. They don’t need an account."],
  ["What happens to what I type in the demo?", "Only you can see your demo. It’s deleted within 25 hours."],
];
const heading = "text-3xl leading-[1.1] font-extrabold sm:text-[2.75rem]";
const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-6";

export default async function Home() {
  const [business, site] = await Promise.all([myBusiness(), siteAddress()]);
  const contact = contactUrl();
  const demo = (light = false) => business
    ? <Link href="/demo" className={`button ${light ? "light " : ""}text-lg`}>Open your demo</Link>
    : <StartDemo light={light} />;
  const headerDemo = business
    ? <Link href="/demo" className="button light px-3.5 py-2 text-[0.9375rem]">Open your demo</Link>
    : <StartDemo small light />;

  return (
    <>
      <header className="bg-ink text-white">
        <div className={`${wrap} flex min-h-14 flex-wrap items-center justify-between gap-x-5 gap-y-1 py-2`}>
          <p className="font-extrabold">Docket</p>
          <div className="flex w-full items-center justify-between gap-4 sm:w-auto sm:justify-end sm:gap-5">
            <nav aria-label="Page" className="flex gap-4 sm:gap-5">
              <a href="#follow-ups" className="link inline-flex min-h-11 items-center">Follow-ups</a>
              <a href="#your-version" className="link inline-flex min-h-11 items-center">Your version</a>
            </nav>
            {headerDemo}
          </div>
        </div>
      </header>
      <main className="flex-1 overflow-x-clip">
        <section className="overflow-clip">
          <div className={`${wrap} grid grid-cols-[minmax(0,1fr)] gap-8 pt-7 pb-4 lg:min-h-[calc(100svh-4rem)] lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:py-10`}>
            <div className="self-center">
              <h1 className="text-[2.5rem] leading-[1.02] font-extrabold sm:text-6xl xl:text-[4.25rem]"><Words>Answer every enquiry while you’re still on the roof.</Words></h1>
              <p className="mt-4 max-w-[34rem] text-lg">Someone fills in the form on your website. They get a reply at once with your free times, then follow-ups until they book a visit. You get one clear card on your board.</p>
              <div className="mt-5">{demo()}</div>
              <p className="mt-3 max-w-[34rem] text-base text-muted">No sign-up. Be the customer on a phone and watch the owner&rsquo;s board change. It takes about a minute.</p>
            </div>
            <div inert aria-hidden="true" className="wall lg:self-center">
              <Tilt most={7}><div className="wall-plane">
                <div>
                  <p className="px-1 font-extrabold">New</p>
                  <div className="hook [animation-delay:250ms]">{person("Marguerite Dell", "Storm damage repair", "soon")}</div>
                  <div className="hook [animation-delay:650ms]">{person("Dorothy Vance", "Leak repair", "emergency", { team_member: { name: "Caleb Harrow" } })}</div>
                </div>
                <div>
                  <p className="px-1 font-extrabold">Booked</p>
                  <div className="hook [animation-delay:450ms]">{person("Priya Anand", "Gutter repair", "flexible", { status: "booked", next_action: "Visit", next_action_on: "2027-06-10", appointment: [{ starts_at: "2027-06-10T13:30:00Z" }] })}</div>
                  <div className="hook [animation-delay:850ms]">{person("Ruben Castellano", "Roof inspection", "soon", { status: "booked", next_action: "Visit", next_action_on: "2027-06-11", appointment: [{ starts_at: "2027-06-11T12:00:00Z" }] })}</div>
                </div>
              </div></Tilt>
            </div>
          </div>
        </section>

        <section aria-labelledby="h-night" className="on-dark bg-ink text-white">
          <div className={`${wrap} pt-16 pb-10 sm:pt-28`}><h2 id="h-night" className="words-on-scroll text-[2.9rem] leading-none font-extrabold sm:text-8xl"><Words>Closed on Tuesday. Booked on Wednesday.</Words></h2></div>
          <NightScene steps={NIGHT} />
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

        <section className={`${wrap} py-14 sm:py-20`}>
          <div className="mb-8 max-w-[38rem]">
            <h2 className={heading}>When something goes wrong, you see it.</h2>
            <p className="mt-3 text-lg">Every customer is one card on the board. Anything that needs you is in red.</p>
          </div>
          <BoardRack cards={{
            dorothy: show({ service: "Leak repair", urgency: "emergency", customer: { name: "Dorothy Vance", phone: "", address: null }, message: [{ step: "instant" }], next_action: "Call back", next_action_on: WEDNESDAY }),
            ruben: show({ status: "contacted", service: "Roof inspection", urgency: "soon", customer: { name: "Ruben Castellano", phone: "", address: null }, needs_reply_since: "2027-06-09T12:40:00Z", next_action: "Call back", next_action_on: WEDNESDAY }),
            priya: show({ status: "contacted", service: "Gutter repair", urgency: "flexible", customer: { name: "Priya Anand", phone: "", address: null } }),
            marguerite: show({ status: "booked", next_action: "Visit", next_action_on: "2027-06-10", appointment: [{ starts_at: "2027-06-10T12:00:00Z" }], team_member: { name: "Caleb Harrow" } }),
          }} />
        </section>

        <section className="border-t border-edge py-14 sm:py-20">
          <div className={`${wrap} grid items-center gap-10 lg:grid-cols-[1fr_1.1fr] lg:gap-16`}>
            <div>
              <h2 className={heading}>One customer, one card. Even if they ask twice.</h2>
              <p className="mt-4 max-w-[34rem] text-lg">Worried people send the form again. If the phone number matches an open job, the new words join its card, however the number was typed. Nobody calls the same customer twice.</p>
            </div>
            <div inert aria-hidden="true">
              <div className="grid gap-3 text-[0.9375rem] leading-snug sm:grid-cols-2 sm:items-end sm:gap-4">
                <div className="join-left sheet p-4"><p className="font-semibold">614-555-0157</p><p className="mt-1">Water is coming through the kitchen ceiling right now.</p></div>
                <div className="join-right sheet p-4"><p className="font-semibold">(614) 555 0157</p><p className="mt-1">Did you get my message? It&rsquo;s getting worse.</p></div>
              </div>
              <svg viewBox="0 0 400 44" className="hidden w-full sm:block" fill="none" stroke="#1b2024" strokeWidth="2.5"><path className="join-line" pathLength="1" d="M100 0v10q0 12 12 12h176q12 0 12-12V0M200 22v18m-8-8 8 8 8-8" /></svg>
              <svg viewBox="0 0 32 32" className="mx-auto block h-8 w-8 sm:hidden" fill="none" stroke="#1b2024" strokeWidth="2.5"><path d="M16 2v24m-7-7 7 7 7-7" /></svg>
              <div className="rack-card mx-auto max-w-80 rounded bg-slot p-3 pb-5">
                {show({ service: "Leak repair", urgency: "emergency", enquiries: 2, created_at: "2027-06-09T12:24:00Z", last_enquiry_at: "2027-06-09T13:06:00Z", next_action: "Call back", next_action_on: WEDNESDAY, customer: { name: "Dorothy Vance", phone: "", address: null }, team_member: { name: "Caleb Harrow" } })}
              </div>
            </div>
          </div>
        </section>

        <section id="reviews" aria-labelledby="h-reviews" className="scroll-mt-4 overflow-clip border-t border-edge">
          <div className={`${wrap} grid items-stretch gap-x-16 lg:grid-cols-[1fr_1.1fr]`}>
            <div className="self-center py-14 sm:py-20">
              <h2 id="h-reviews" className={heading}>The job is done. Now it asks for a review.</h2>
              <p className="mt-4 max-w-[34rem] text-lg">Two hours after the work, the customer gets a message with a link to your Google review form. If they don&rsquo;t open it, one reminder follows. For vans, invoices and front doors, there is a code to print.</p>
              <ul className="mt-7 grid max-w-[34rem] gap-5">
                {FAIR.map(([rule, why]) => <li key={rule}><p className="font-extrabold">{rule}</p><p>{why}</p></li>)}
              </ul>
            </div>
            <div className="front-door">
              <Hanger brush className="front-door-card">
                <p className="text-[1.7rem] leading-[1.05] font-extrabold">We worked on your house today.</p>
                <QrCode url={site} className="mx-auto my-3 w-full max-w-44" />
                <p className="text-[0.9375rem] leading-snug">Scan it to write an honest review on Google, or to tell only us what isn&rsquo;t right.</p>
              </Hanger>
              <p className="front-door-note">This sample code works. It opens this page on your phone.</p>
            </div>
          </div>
        </section>

        <section className="bg-slot py-14 sm:py-20">
          <div className={wrap}>
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
              <div>
                <h2 className={heading}>What you do in the demo</h2>
                <p className="mt-3 max-w-[36rem] text-lg">Nothing is really sent. The first four steps take about a minute.</p>
              </div>
              {demo()}
            </div>
            <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
              {DEMO_STEPS.map((step, i) => (
                <li key={step} className="flex items-baseline gap-3 border-t-4 border-edge pt-3 rail-step motion-reduce:border-ink">
                  <span className="text-2xl font-extrabold">{i + 1}</span>
                  <p className="text-base leading-snug font-semibold">{step}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="your-version" aria-labelledby="h-your-version" className={`${wrap} scroll-mt-4 py-14 sm:py-20`}>
          <h2 id="h-your-version" className={heading}>What changes in your version</h2>
          <p className="mt-4 max-w-[40rem] text-lg">The rules, the board and the booking page work today. The links to WhatsApp, email and Cal.com aren&rsquo;t built yet, because each one needs your own account.</p>
          <div className="mt-8">
            <div aria-hidden="true" className="hidden grid-cols-[9rem_1fr_1fr] gap-x-8 px-5 pb-2 font-semibold sm:grid"><span /><span>In this demo</span><span>In your version</span></div>
            <dl className="sheet divide-y divide-rule">
              {PARTS.map(([part, now, yours]) => (
                <div key={part} className="grid gap-x-8 gap-y-1 px-5 py-4 sm:grid-cols-[9rem_1fr_1fr]">
                  <dt className="font-extrabold">{part}</dt>
                  <dd className="text-base text-muted"><span className="font-semibold sm:sr-only">In this demo: </span>{now}</dd>
                  <dd className="text-base"><span className="font-semibold sm:sr-only">In your version: </span>{yours}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="mt-14 grid gap-x-16 gap-y-6 border-t border-edge pt-12 lg:grid-cols-[15rem_1fr]">
            <h2 className="text-2xl font-extrabold sm:text-3xl">Questions</h2>
            <dl className="grid gap-x-12 gap-y-7 sm:grid-cols-2">
              {QUESTIONS.map(([question, answer]) => <div key={question}><dt className="text-lg font-semibold">{question}</dt><dd className="mt-1 max-w-[34rem] text-base">{answer}</dd></div>)}
            </dl>
          </div>
        </section>

        <section className="relative overflow-clip bg-ink pt-20 pb-72 text-white sm:pt-32">
          <Street />
          <div className={`${wrap} relative`}>
            <h2 className="words-on-scroll max-w-[14ch] text-[2.9rem] leading-none font-extrabold sm:text-8xl"><Words>See it from your customer’s side.</Words></h2>
            <div className="mt-8 flex flex-wrap items-start gap-3">{demo(true)}{contact && <a href={contact} className="button quiet light text-lg">Ask for one like this</a>}</div>
          </div>
        </section>
      </main>
    </>
  );
}
