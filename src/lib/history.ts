import type { Lead } from "./store";
import { CHANNEL, formatDay, SOURCE, STATUS, STEP, STOPPED, URGENCY } from "./words";

const FIELDS = { name: "Name", email: "Email", address: "Address", service: "Service" } as const;
export type Entry = { id: string; time: string; title: string; body?: string; /** Details that differ from what's saved. */ differs: { message: string; field: string; label: string; value: string }[] };

const text = (value: unknown) => (typeof value === "string" ? value : "");
const record = (value: unknown) => (value ?? {}) as Record<string, unknown>;

/** Everything that happened to a lead, newest first. */
export function history(lead: Lead, today: string): Entry[] {
  const saved: Record<string, string | null> = { name: lead.customer.name, email: lead.customer.email, address: lead.customer.address, service: lead.service };
  // Planned and stopped messages aren't history. The lead page shows them on their own.
  const happened = lead.messages.filter((m) => m.sent_at);
  const messages = happened.map((m): Entry => {
    if (m.direction === "outbound") return { id: m.id, time: m.sent_at!, title: `${STEP[m.step!]} sent by ${CHANNEL[m.channel]}`, body: m.body, differs: [] };
    if (m.channel in CHANNEL) return { id: m.id, time: m.sent_at!, title: `The customer wrote by ${CHANNEL[m.channel]}`, body: m.body, differs: [] };
    const details = record(m.details);
    const asked = [text(details.service), URGENCY[text(details.urgency)]?.toLowerCase()].filter(Boolean).join(", ");
    return {
      id: m.id, time: m.sent_at!, body: m.body || undefined,
      title: m === happened[0] ? `Enquiry from the ${SOURCE[m.channel]}: ${asked}` : `Asked again from the ${SOURCE[m.channel]}: ${asked}. Added here because this lead was open.`,
      differs: Object.entries(FIELDS).flatMap(([field, label]) => {
        const value = text(details[field]);
        return value && value.toLowerCase() !== saved[field]?.toLowerCase() ? [{ message: m.id, field, label, value }] : [];
      }),
    };
  });
  const changes = lead.activity.flatMap((a): Entry[] => {
    const title = describe(a.action, record(a.detail), today); // Nothing for the customer's own enquiries. They are already listed as messages.
    return title ? [{ id: `a${a.id}`, time: a.created_at, title, differs: [] }] : [];
  });
  return [...messages, ...changes].sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
}

function describe(action: string, d: Record<string, unknown>, today: string): string | undefined {
  switch (action) {
    case "status_changed": return `Moved from ${STATUS[text(d.from)]} to ${STATUS[text(d.to)]}`;
    case "assigned": return d.to ? `Assigned to ${text(d.to)}` : "Nobody is assigned now";
    case "next_action_set": return `Next action: ${text(d.action)}, ${formatDay(text(d.on), today)}`;
    case "next_action_done": return `Done: ${text(d.action)}`;
    case "message_failed": return `${STEP[text(d.step)]} failed. ${text(d.failure)}`;
    case "follow_ups_stopped": return `Automatic messages stopped: ${STOPPED[text(d.reason)]}`;
    case "opted_out": return "The customer asked for no messages";
    case "opted_in": return "The customer agreed to messages again";
    case "answered": return "Marked as answered";
    case "detail_changed": return `${FIELDS[text(d.field) as keyof typeof FIELDS]} changed to ${text(d.to)}`;
  }
}
