import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AutoMessages } from "@/components/auto-messages";
import { EnquiryForm } from "@/components/enquiry-form";
import { Header } from "@/components/header";
import { JobBox } from "@/components/job-box";
import { ActionButton } from "@/components/lead-controls";
import { Conversation, conversation } from "@/components/phone";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { ReviewChoices } from "@/components/review-choices";
import { ScrollToEnd } from "@/components/scroll-to-end";
import { StartDemo } from "@/components/start-demo";
import { TCard, TOP } from "@/components/tcard";
import { Visit } from "@/components/visit";
import { history } from "@/lib/history";
import { formatPhone } from "@/lib/phone";
import { getReview } from "@/lib/reviews";
import { businessNow, myBusiness } from "@/lib/session";
import { boardLeads, hasFailed, storyLead } from "@/lib/store";
import { getVisit } from "@/lib/visit";
import { formatTime, formatVisit, isOpen, isReview, OPEN, STATUS, todayIn } from "@/lib/words";

export const metadata: Metadata = { title: "Demo", robots: { index: false } };

const STEPS = ["Send an enquiry", "Open the reply", "Book a visit", "Finish the job", "Open the review request"];
const OTHERS_SHOWN = 2;

/** The whole story on one screen: the customer's phone beside the owner's board. */
export default async function DemoPage({ searchParams }: PageProps<"/demo">) {
  const business = await myBusiness();
  if (!business) redirect("/");
  const now = businessNow(business);
  const today = todayIn(business.time_zone, now);
  const [lead, board, { phone }] = await Promise.all([storyLead(business.created_at), boardLeads(), searchParams]);
  const booking = lead && phone === "booking" && isOpen(lead.status) ? await getVisit(lead.booking_token) : null;
  const review = lead?.review && phone === "review" ? await getReview(lead.review.token) : null;

  const visit = lead?.visit && new Date(lead.visit.starts_at) > now ? lead.visit : null;
  const arrived = !!lead && conversation(lead).items.length > 0;
  const onItsWay = !!lead?.messages.some((m) => m.delivery_status === "sending" || (m.delivery_status === "scheduled" && new Date(m.due_at!) <= now));
  const asked = !!lead?.messages.some((m) => isReview(m.step) && m.sent_at);
  const step = lead?.review?.opened_at ? 5 : lead?.job_done_at ? 4 : visit || lead?.status === "won" ? 3 : booking ? 2 : lead ? 1 : 0;
  const failed = board.find((l) => isOpen(l.status) && hasFailed(l) && l.id !== lead?.id);
  const next = !lead ? "You’re the customer. Fill in the example on the phone and send it."
    : visit ? "Booked. The card moved to Booked, and the follow-ups stopped."
    : lead.review?.opened_at ? "The owner sees that the page was opened. Every customer gets both choices, happy or not."
    : asked ? "The request is on the phone. Open the review page in it."
    : lead.review?.skipped ? "The job is done. This customer isn’t asked for a review."
    : lead.job_done_at ? "The job is done. Two hours later, in opening hours, the customer is asked for a review."
    : lead.status === "won" ? "The customer said yes. Mark the job as done when it’s finished."
    : !isOpen(lead.status) ? "This lead is closed, so no more messages are sent."
    : booking ? "Choose a free time and book it."
    : arrived ? "The reply came at once, and the board has a new card. Open the booking page in the message."
    : onItsWay ? "The enquiry is on the board. The reply is on its way."
    : "The enquiry is on the board. This customer has no messages, so the owner calls them.";

  return (
    <>
      <Header business={business} />
      <RefreshOnReturn every={onItsWay ? 700 : 10_000} />
      <main className="mx-auto w-full max-w-[90rem] flex-1 px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
          <div>
            <h1 className="text-2xl font-extrabold sm:text-3xl">From enquiry to review</h1>
            <p role="status" className="mt-1 min-h-14 max-w-[44rem] text-lg sm:min-h-7">{next}</p>
          </div>
          <StartDemo again />
        </div>
        <ol className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
          {STEPS.map((label, i) => (
            <li key={label} aria-current={i === step ? "step" : undefined} className={`flex items-center gap-2 ${i === step ? "font-extrabold" : "text-muted"}`}>
              <span aria-hidden="true" className={`grid size-6 place-items-center rounded-sm text-sm font-bold ${i <= step ? "bg-ink text-white" : "border-[1.5px] border-field"}`}>{i < step ? "✓" : i + 1}</span>
              {label}{i < step && <span className="sr-only"> (done)</span>}
            </li>
          ))}
        </ol>

        <div className="mt-4 grid items-start gap-6 md:grid-cols-[20rem_minmax(0,1fr)] lg:grid-cols-[23.5rem_minmax(0,1fr)]">
          <section aria-labelledby="handset" className="flex h-[43rem] max-h-[85svh] flex-col overflow-hidden rounded-[2rem] border-[7px] border-ink bg-[#eef1f3] md:sticky md:top-4">
            <div className="border-b border-rule bg-white px-4 py-2.5">
              <h2 id="handset" className="text-lg leading-tight font-extrabold">Customer&rsquo;s phone</h2>
              <p className="text-sm text-muted">Simulated. Nothing is really sent.</p>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-1 pb-4">
              {!lead ? <div className="pt-2"><EnquiryForm form={business.form_id} services={business.services} phone={formatPhone(business.phone)} demo inPhone /></div>
                : booking ? (
                  <>
                    <Link href="/demo" scroll={false} className="link inline-flex min-h-11 items-center">Back to messages</Link>
                    <p className="mb-3 text-2xl leading-tight font-extrabold">{booking.visit ? "Your visit is booked" : "Choose a time for your visit"}</p>
                    <Visit page={booking} token={lead.booking_token} asOwner={false} daysShown={3} />
                  </>
                ) : review ? (
                  <>
                    <Link href="/demo" scroll={false} className="link inline-flex min-h-11 items-center">Back to messages</Link>
                    <p className="text-2xl leading-tight font-extrabold">Your {review.lead.service.toLowerCase()} is done</p>
                    <p className="mt-1 mb-4">Would you write an honest review? Good or bad, it helps others choose.</p>
                    <ReviewChoices from={{ token: lead.review!.token, helped: !!review.help_at }} business={business.name} phone={formatPhone(business.phone)} googleUrl={review.business.review_url} />
                  </>
                ) : <><Conversation lead={lead} timeZone={business.time_zone} bookingPage="/demo?phone=booking" reviewPage="/demo?phone=review" /><ScrollToEnd count={conversation(lead).items.length} /></>}
            </div>
          </section>

          <section aria-labelledby="owner" className="@container min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6">
              <h2 id="owner" className="text-xl font-extrabold">Owner&rsquo;s board</h2>
              <Link href="/pipeline" className="link inline-flex min-h-11 items-center">Open the full board</Link>
            </div>
            <div className="grid items-start gap-3 @xl:grid-cols-2 @4xl:grid-cols-4">
              {OPEN.map((status) => {
                const here = board.filter((l) => l.status === status);
                const story = here.find((l) => l.id === lead?.id);
                const others = here.filter((l) => l !== story);
                return (
                  <section key={status} aria-labelledby={status} className="rounded bg-slot p-2.5">
                    <h3 id={status} className="flex justify-between px-1 font-extrabold">{STATUS[status]} <span className="font-semibold">{here.length}</span></h3>
                    {story && <div className="hang mt-2 rounded ring-3 ring-ink ring-offset-2 ring-offset-slot"><TCard lead={story} today={today} now={now} timeZone={business.time_zone} /></div>}
                    {/* Where space is short, only the visitor's own card matters. */}
                    <ul className="mt-3 hidden gap-2.5 @xl:grid">
                      {others.slice(0, OTHERS_SHOWN).map((l) => (
                        <li key={l.id} className="relative">
                          <p className={`tcard-top py-1.5! ${TOP[l.urgency]}`}><Link href={`/leads/${l.id}`} className="font-bold underline-offset-4 after:absolute after:inset-0 hover:underline">{l.customer.name}</Link></p>
                          <p className="tcard-body py-1.5! text-sm">{l.service}</p>
                        </li>
                      ))}
                    </ul>
                    {others.length > OTHERS_SHOWN && <p className="mt-2 px-1 hidden text-sm @xl:block">And {others.length - OTHERS_SHOWN} more</p>}
                  </section>
                );
              })}
            </div>

            {lead ? (
              <div className="mt-4 grid items-start gap-4 @4xl:grid-cols-2">
                {lead.status === "won" ? <JobBox lead={lead} timeZone={business.time_zone} /> : <AutoMessages lead={lead} timeZone={business.time_zone} />}
                <section aria-labelledby="log" className="sheet p-4 sm:p-6">
                  <h2 id="log" className="text-xl font-extrabold">What happened</h2>
                  <ol className="mt-1 divide-y divide-rule">
                    {history(lead, today, business.time_zone).slice(0, 5).map((e) => (
                      <li key={e.id} className="py-2"><p className="font-semibold break-words">{e.title}</p><p className="text-sm text-muted">{formatTime(e.time, business.time_zone)}</p></li>
                    ))}
                  </ol>
                  <Link href={`/leads/${lead.id}`} className="link inline-flex min-h-11 items-center">Open the lead</Link>
                </section>
              </div>
            ) : <p className="sheet mt-4 p-4 sm:p-6">When the enquiry arrives, its card appears under New, with every message the app sends.</p>}
            {visit && (
              <div className="sheet mt-4 flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
                <p><span className="font-semibold">Next, finish the job.</span> The clock moves to the end of the visit on {formatVisit(visit.starts_at, business.time_zone)}.</p>
                <ActionButton action="finish" target={lead!.id} label="Finish the job" busy="Moving the clock…" main />
              </div>
            )}
            {lead?.job_done_at && <p className="sheet mt-4 flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6"><span>Every finished job has one request, and each number opens its records.</span><Link href="/reviews" className="button quiet">See all requests</Link></p>}
            {visit && failed && (
              <div className="sheet mt-4 flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
                <p><span className="font-semibold">Or see a failure.</span> A message to {failed.customer.name} didn&rsquo;t go out.</p>
                <Link href={`/leads/${failed.id}`} className="button quiet">See it and try again</Link>
              </div>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
