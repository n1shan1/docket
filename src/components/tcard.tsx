import Link from "next/link";
import { hasFailed, type Card } from "@/lib/store";
import { ago, formatClock, formatDay, isOpen, STATUS, todayIn, URGENCY } from "@/lib/words";

export const TOP: Record<string, string> = { emergency: "bg-tomato", soon: "bg-marigold", flexible: "bg-sky" };

export function TCard({ lead: l, today, now, timeZone }: { lead: Card; today: string; now: Date; timeZone: string }) {
  const overdue = l.next_action_on && l.next_action_on < today;
  const visit = l.appointment.find((a) => l.next_action_on === todayIn(timeZone, new Date(a.starts_at)));
  return (
    <article className="relative">
      <div className={`tcard-top flex items-baseline justify-between gap-3 ${TOP[l.urgency]}`}>
        <h3 className="min-w-0 font-extrabold break-words">
          <Link href={`/leads/${l.id}`} className="underline-offset-4 after:absolute after:inset-0 hover:underline">{l.customer.name}</Link>
        </h3>
        <span className="shrink-0 text-sm">{URGENCY[l.urgency]}</span>
      </div>
      <div className="tcard-body text-[0.9375rem] leading-snug">
        <p className="font-semibold">{l.service}</p>
        <p className="mt-0.5 text-muted">
          {l.enquiries > 1 ? `Asked ${l.enquiries} times, last ${ago(l.last_enquiry_at, now)}` : `Asked ${ago(l.created_at, now)}`}
        </p>
        {l.needs_reply_since && <p className="mt-2 border-t border-rule pt-2 font-semibold text-alarm">Needs a reply, wrote {ago(l.needs_reply_since, now)}</p>}
        {isOpen(l.status) && hasFailed(l) && <p className="mt-2 border-t border-rule pt-2 font-semibold text-alarm">Message failed</p>}
        {isOpen(l.status) && (
          <p className={`mt-2 border-t border-rule pt-2 ${!l.next_action || overdue ? "font-semibold text-alarm" : ""}`}>
            {l.next_action ? `${l.next_action}, ${overdue ? "was due " : ""}${formatDay(l.next_action_on!, today)}${visit ? ` at ${formatClock(visit.starts_at, timeZone)}` : ""}` : "No next action"}
          </p>
        )}
        <p className="mt-0.5 text-muted">{l.team_member?.name ?? "Nobody assigned"}{isOpen(l.status) ? "" : `, ${STATUS[l.status].toLowerCase()}`}</p>
      </div>
    </article>
  );
}
