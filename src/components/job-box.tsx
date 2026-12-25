import type { Lead } from "@/lib/store";
import { CHANNEL, formatTime, isReview, STEP, STOPPED } from "@/lib/words";
import { ActionButton } from "./lead-controls";
import { MessageText } from "./message-text";

/** A job that the customer agreed to: whether it's done, and what became of the review request. */
export function JobBox({ lead, timeZone }: { lead: Lead; timeZone: string }) {
  const r = lead.review;
  const time = (t: string) => formatTime(t, timeZone);
  const messages = lead.messages.filter((m) => isReview(m.step));
  const failed = messages.find((m) => m.delivery_status === "failed");
  const next = messages.find((m) => m.delivery_status === "scheduled" || m.delivery_status === "sending");
  const reachable = lead.customer.whatsapp_consent || (lead.customer.email_consent && lead.customer.email);
  if (!lead.job_done_at) {
    return (
      <section aria-labelledby="job" className="sheet p-4 sm:p-6">
        <h2 id="job" className="mb-2 text-xl font-extrabold">Job</h2>
        <p className="mb-3 max-w-[60ch]">When it&rsquo;s done, say so here. Two hours later, the customer is asked for an honest review.</p>
        <ActionButton action="done" target={lead.id} label="Mark the job as done" busy="Saving…" main />
      </section>
    );
  }
  return (
    <section aria-labelledby="job" className="sheet p-4 sm:p-6">
      <h2 id="job" className="mb-2 text-xl font-extrabold">Job and review</h2>
      <p>The job was done on {time(lead.job_done_at)}.</p>
      {r?.skipped && <p className="mt-2">The customer wasn&rsquo;t asked for a review, because {STOPPED[r.skipped]}.</p>}
      {failed && (
        <div className="mt-3">
          <p className="font-semibold text-alarm">{STEP[failed.step!]} failed. {failed.failure}</p>
          <p className="mb-3">Nothing is sent again by itself.</p>
          {reachable && <ActionButton action="retry" target={failed.id} label="Try again" busy="Sending…" main />}
        </div>
      )}
      {messages.filter((m) => m.sent_at).map((m) => <p key={m.id} className="mt-2">{STEP[m.step!]} sent by {CHANNEL[m.channel]}, {time(m.sent_at!)}.</p>)}
      {r?.opened_at && <p className="mt-2 font-semibold">The customer opened the page, {time(r.opened_at)}.</p>}
      {r?.google_at && <p>They went on to Google&rsquo;s form. That doesn&rsquo;t prove a review was written.</p>}
      {next && (
        <div className="mt-3">
          <p className="font-semibold">Next: {STEP[next.step!].toLowerCase()} by {CHANNEL[next.channel]}, {time(next.due_at!)}</p>
          <blockquote className="mt-1 max-w-[65ch] break-words">&ldquo;<MessageText body={next.body} />&rdquo;</blockquote>
          <div className="mt-3 flex flex-wrap items-start gap-2"><ActionButton action="skip" target={lead.id} label="Skip ahead to then" busy="Moving the clock…" main /></div>
          <p className="mt-3 max-w-[60ch] text-sm text-muted">Everyone is asked the same way, so a single request can&rsquo;t be stopped. A customer who wants no messages can.</p>
        </div>
      )}
      {!messages.some((m) => m.sent_at) && <div className="mt-3"><ActionButton action="notDone" target={lead.id} label="The job isn’t done yet" busy="Saving…" /></div>}
    </section>
  );
}
