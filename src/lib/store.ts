import "server-only";
import { session } from "./session";

const CARD = "id, status, service, urgency, source, next_action, next_action_on, created_at, last_enquiry_at, enquiries, customer(name, phone, address), team_member(name)";
const URGENT_FIRST = ["emergency", "soon", "flexible"];

/** Open leads. Those nobody has planned come first, then by urgency, then the longest wait. */
export async function openLeads() {
  const { data } = await (await session()).from("lead").select(CARD).not("status", "in", "(won,lost)").order("created_at").throwOnError();
  return data.sort((a, b) =>
    Number(!!a.next_action) - Number(!!b.next_action)
    || URGENT_FIRST.indexOf(a.urgency) - URGENT_FIRST.indexOf(b.urgency)
    || (a.next_action_on ?? "").localeCompare(b.next_action_on ?? ""));
}
export type Card = Awaited<ReturnType<typeof openLeads>>[number];

export const CLOSED_SHOWN = 100;
export async function closedLeads() {
  const { data, count } = await (await session()).from("lead").select(CARD, { count: "exact" }).in("status", ["won", "lost"]).order("created_at", { ascending: false }).limit(CLOSED_SHOWN).throwOnError();
  return { leads: data, count: count ?? data.length };
}
export async function countClosed() {
  const { count } = await (await session()).from("lead").select("id", { count: "exact", head: true }).in("status", ["won", "lost"]).throwOnError();
  return count ?? 0;
}

export async function getLead(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const db = await session();
  const { data: lead } = await db.from("lead").select("*, customer(*)").eq("id", id).maybeSingle().throwOnError();
  if (!lead) return null;
  const [{ data: messages }, { data: activity }, { data: team }, { data: others }] = await Promise.all([
    db.from("message").select("id, direction, channel, body, details, sent_at").eq("lead_id", id).order("sent_at").throwOnError(),
    db.from("activity").select("id, action, actor, detail, created_at").eq("record_type", "lead").eq("record_id", id).order("id").throwOnError(),
    db.from("team_member").select("id, name").order("name").throwOnError(),
    db.from("lead").select("id, service, status, created_at").eq("customer_id", lead.customer_id).neq("id", id).order("created_at", { ascending: false }).throwOnError(),
  ]);
  return { ...lead, messages, activity, team, others };
}
export type Lead = NonNullable<Awaited<ReturnType<typeof getLead>>>;
