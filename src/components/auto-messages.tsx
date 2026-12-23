import type { Lead } from "@/lib/store";
import { CHANNEL, formatTime, isFollowUp, isOpen, STEP, STOPPED } from "@/lib/words";
import { ActionButton } from "./lead-controls";
import { MessageText } from "./message-text";

/** What the app will send next, or why it won't. */
export function AutoMessages({ lead, timeZone }: { lead: Lead; timeZone: string }) {
  const c = lead.customer;
  const reachable = c.whatsapp_consent || (c.email_consent && c.email);
  const auto = lead.messages.filter((m) => m.step);
  const failed = auto.find((m) => m.delivery_status === "failed" && isOpen(lead.status) && (!isFollowUp(m.step) || !lead.follow_ups_stopped));
  const next = auto.find((m) => m.delivery_status === "scheduled" || m.delivery_status === "sending");
  const why = lead.follow_ups_stopped ? STOPPED[lead.follow_ups_stopped] : !reachable ? STOPPED.no_consent : "";
  return (
    <section aria-labelledby="auto" className="sheet p-4 sm:p-6">
      <h2 id="auto" className="mb-2 text-xl font-extrabold">Automatic messages</h2>
      {failed && (
        <div className="mb-3">
          <p className="font-semibold text-alarm">{STEP[failed.step!]} failed. {failed.failure}</p>
          <p className="mb-3">{!isFollowUp(failed.step) ? "Nothing is sent again by itself." : "Follow-ups wait until it has been sent."}</p>
          {reachable && <ActionButton action="retry" target={failed.id} label="Try again" busy="Sending…" main />}
        </div>
      )}
      {next ? (
        <>
          <p className="font-semibold">Next: {STEP[next.step!].toLowerCase()} by {CHANNEL[next.channel]}, {formatTime(next.due_at!, timeZone)}</p>
          <blockquote className="mt-1 max-w-[65ch] break-words">&ldquo;<MessageText body={next.body} />&rdquo;</blockquote>
          <div className="mt-3 flex flex-wrap gap-2">
            <ActionButton action="skip" target={lead.id} label="Skip ahead to then" busy="Moving the clock…" main />
            <ActionButton action="stop" target={lead.id} label="Stop automatic messages" busy="Stopping…" />
          </div>
        </>
      ) : !failed && <p>{why ? `None planned, because ${why}.` : "The first reply and all three follow-ups were sent."}</p>}
    </section>
  );
}
