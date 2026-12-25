import type { Lead } from "@/lib/store";
import { CHANNEL, formatTime } from "@/lib/words";
import { CustomerReply } from "./lead-controls";
import { MessageText } from "./message-text";

/** What the simulated phone or mailbox really received, and what the customer wrote back. */
export function conversation(lead: Lead) {
  const items = [
    ...lead.deliveries.map((d) => ({ id: d.send_key, mine: false, channel: d.channel, body: d.body, time: d.received_at })),
    ...lead.messages.filter((m) => m.direction === "inbound" && m.channel in CHANNEL).map((m) => ({ id: m.id, mine: true, channel: m.channel, body: m.body, time: m.sent_at! })),
  ].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  return { items, channel: items.at(-1)?.channel === "email" ? "email" : "whatsapp" } as const;
}

export function Conversation({ lead, timeZone, bookingPage, reviewPage }: { lead: Lead; timeZone: string; bookingPage: string; reviewPage: string }) {
  const { items, channel } = conversation(lead);
  if (!items.length) return <p className="mt-3">Nothing has arrived.</p>;
  return (
    <>
      <ol className="mt-3 grid gap-2">
        {items.map((m) => (
          <li key={m.id} className={`max-w-[90%] rounded-xl px-3 py-2 text-[0.9375rem] leading-snug break-words ${m.mine ? "justify-self-end bg-ink text-white" : "bg-white"}`}>
            {m.mine && <span className="sr-only">Customer: </span>}{m.mine ? m.body : <MessageText body={m.body} booking={bookingPage} review={reviewPage} />}
            <span className={`mt-1 block text-sm ${m.mine ? "text-steel" : "text-muted"}`}>{CHANNEL[m.channel]}, {formatTime(m.time, timeZone)}</span>
          </li>
        ))}
      </ol>
      <CustomerReply lead={lead.id} channel={channel} />
    </>
  );
}

/** The customer's side of the conversation, on the lead page. */
export function Phone({ lead, timeZone }: { lead: Lead; timeZone: string }) {
  const { items, channel } = conversation(lead);
  return (
    <section aria-labelledby="phone" className="rounded-[1.75rem] border-[6px] border-ink bg-[#eef1f3] p-4">
      <h2 id="phone" className="text-xl font-extrabold">{channel === "email" && items.length ? "Customer’s mailbox" : "Customer’s phone"}</h2>
      <p className="text-sm text-muted">Simulated. Nothing is really sent.</p>
      <Conversation lead={lead} timeZone={timeZone} bookingPage={`/visit/${lead.booking_token}`} reviewPage={`/review/${lead.review?.token}`} />
    </section>
  );
}
