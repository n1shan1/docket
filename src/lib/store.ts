import "server-only";
import { session } from "./session";
import { isFollowUp } from "./words";

const CARD = "id, status, service, urgency, source, next_action, next_action_on, created_at, last_enquiry_at, enquiries, needs_reply_since, follow_ups_stopped, message(step), appointment(starts_at), customer(name, phone, address), team_member(name)";
const URGENT_FIRST = ["emergency", "soon", "flexible"];

/** A failed message that still matters. Once follow-ups have stopped, only an unsent answer does. */
export const hasFailed = (l: { follow_ups_stopped: string | null; message: { step: string | null }[] }) => l.message.some((m) => !isFollowUp(m.step) || !l.follow_ups_stopped);

/**
 * Open leads, and closed ones where the customer wrote again. Those who wait for an answer come first,
 * then failed messages, then leads nobody has planned, then by urgency, then the longest wait.
 */
export async function boardLeads() {
  const { data } = await (await session()).from("lead").select(CARD).eq("message.delivery_status", "failed").eq("appointment.status", "booked").or("status.not.in.(won,lost),needs_reply_since.not.is.null").order("created_at").throwOnError();
  return data.sort((a, b) =>
    Number(!a.needs_reply_since) - Number(!b.needs_reply_since)
    || Number(!hasFailed(a)) - Number(!hasFailed(b))
    || Number(!!a.next_action) - Number(!!b.next_action)
    || URGENT_FIRST.indexOf(a.urgency) - URGENT_FIRST.indexOf(b.urgency)
    || (a.next_action_on ?? "").localeCompare(b.next_action_on ?? ""));
}
export type Card = Awaited<ReturnType<typeof boardLeads>>[number];

export const CLOSED_SHOWN = 100;
export async function closedLeads() {
  const { data, count } = await (await session()).from("lead").select(CARD, { count: "exact" }).eq("message.delivery_status", "failed").eq("appointment.status", "booked").in("status", ["won", "lost"]).order("created_at", { ascending: false }).limit(CLOSED_SHOWN).throwOnError();
  return { leads: data, count: count ?? data.length };
}
export async function countClosed() {
  const { count } = await (await session()).from("lead").select("id", { count: "exact", head: true }).in("status", ["won", "lost"]).throwOnError();
  return count ?? 0;
}

/** The lead of the visitor's own latest enquiry. The invented ones all came in before the demo began. */
export async function storyLead(demoBegan: string) {
  const { data } = await (await session()).from("lead").select("id").gt("last_enquiry_at", demoBegan).order("last_enquiry_at", { ascending: false }).limit(1).maybeSingle().throwOnError();
  return data && getLead(data.id);
}

export async function getLead(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const db = await session();
  const { data: lead } = await db.from("lead").select("*, customer(*)").eq("id", id).maybeSingle().throwOnError();
  if (!lead) return null;
  const [{ data: messages }, { data: activity }, { data: team }, { data: others }, { data: deliveries }, { data: visits }, { data: review }] = await Promise.all([
    db.from("message").select("id, direction, channel, body, details, sent_at, due_at, step, delivery_status, failure").eq("lead_id", id).order("sent_at").throwOnError(),
    db.from("activity").select("id, action, actor, detail, created_at").eq("record_type", "lead").eq("record_id", id).order("id").throwOnError(),
    db.from("team_member").select("id, name").order("name").throwOnError(),
    db.from("lead").select("id, service, status, created_at").eq("customer_id", lead.customer_id).neq("id", id).order("created_at", { ascending: false }).throwOnError(),
    db.from("simulated_delivery").select("send_key, channel, body, received_at").eq("lead_id", id).throwOnError(),
    db.from("appointment").select("starts_at, status, team_member(name)").eq("lead_id", id).neq("status", "canceled").order("created_at", { ascending: false }).limit(1).throwOnError(),
    db.from("review_request").select("token, skipped, opened_at, google_at, help_at").eq("lead_id", id).maybeSingle().throwOnError(),
  ]);
  return { ...lead, messages, activity, team, others, deliveries, visit: visits.at(0), review };
}
export type Lead = NonNullable<Awaited<ReturnType<typeof getLead>>>;
