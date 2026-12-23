"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { myBusiness, session } from "./session";
import { admin } from "./admin";
import { sendDue } from "./send-due";
import { startVisitor } from "./visitor";
import { STATUSES, type Status } from "./words";

const FAILED = "That didn't save. Try again.";
const id = z.uuid();

/** Returns what went wrong. If nothing did, it opens the demo. */
export async function startDemo(): Promise<string | undefined> {
  const db = await session();
  if (!(await db.auth.getUser()).data.user) {
    const problem = await startVisitor(db, await headers());
    if (problem) return problem;
  }
  await db.rpc("start_demo").throwOnError();
  redirect("/demo");
}

/** Demo only. Deletes the visitor's board and sets up a fresh one, with the clock back at the real time. */
export async function startOver(): Promise<string | undefined> {
  const db = await session();
  const [{ data: visitor }, business] = await Promise.all([db.auth.getUser(), myBusiness()]);
  if (!visitor.user?.is_anonymous) return FAILED;
  const { data: allowed } = await admin().rpc("allow_use", { p_client: `start over ${visitor.user.id}`, p_limit: 20 }).throwOnError();
  if (!allowed) return "You've started over many times in the last hour. Try again later.";
  if (business) await admin().from("business").delete().eq("id", business.id).eq("owner_id", visitor.user.id).throwOnError();
  await db.rpc("start_demo").throwOnError();
  redirect("/demo");
}

async function change(lead: string, values: { status?: Status; assigned_to?: string | null; next_action?: string | null; next_action_on?: string | null }) {
  const { data, error } = await (await session()).from("lead").update(values).eq("id", id.parse(lead)).select("id");
  if (error?.code === "23505") return "This customer already has another open lead. Close that one first.";
  if (error?.code === "23514") return "This lead is closed. Reopen it first.";
  if (error?.message === "visit_booked") return "Cancel the visit first, so that the customer knows.";
  if (error || !data.length) {
    if (error) console.error("Couldn't change a lead", error);
    return FAILED;
  }
  revalidatePath("/", "layout");
}

export async function changeStatus(lead: string, status: Status) {
  return change(lead, { status: z.enum(STATUSES).parse(status) });
}
export async function assign(lead: string, member: string) {
  return change(lead, { assigned_to: member ? id.parse(member) : null });
}
export async function setNextAction(lead: string, action: string, day: string) {
  const text = action.trim();
  if (!text) return "Say what happens next.";
  if (text.length > 120) return "Use 120 characters or fewer.";
  if (!z.iso.date().safeParse(day).success) return "Choose a date.";
  return change(lead, { next_action: text, next_action_on: day });
}
export async function finishNextAction(lead: string) {
  return change(lead, { next_action: null, next_action_on: null });
}

export async function acceptDetail(message: string, field: string) {
  const { error } = await (await session()).rpc("use_detail", { p_message: id.parse(message), p_field: field });
  if (error) return FAILED;
  revalidatePath("/", "layout");
}

/** Runs one of the owner's message functions. The database checks that the lead is theirs. */
async function manage(call: "stop_messages" | "opt_out_customer" | "mark_answered", lead: string) {
  const { error } = await (await session()).rpc(call, { p_lead: id.parse(lead) });
  if (error) return FAILED;
  revalidatePath("/", "layout");
}
export async function stopMessages(lead: string) { return manage("stop_messages", lead); }
export async function optOut(lead: string) { return manage("opt_out_customer", lead); }
export async function markAnswered(lead: string) { return manage("mark_answered", lead); }

export async function retryMessage(message: string) {
  const business = await myBusiness();
  const { error } = await (await session()).rpc("retry_message", { p_message: id.parse(message) });
  if (error || !business) return FAILED;
  await sendDue(business.id);
  revalidatePath("/", "layout");
}

/** Demo only. Moves the clock to this lead's next message and sends what is due by then. */
export async function skipAhead(lead: string) {
  const business = await myBusiness();
  const { error } = await (await session()).rpc("skip_ahead", { p_lead: id.parse(lead) });
  if (error || !business) return FAILED;
  await sendDue(business.id);
  revalidatePath("/", "layout");
}

/** Demo only. Answers as the customer, the way a provider would report it. */
export async function replyAsCustomer(lead: string, channel: "whatsapp" | "email", body: string) {
  const text = body.trim();
  if (!text) return "Write a message first.";
  const db = await session();
  const { data } = await db.auth.getUser();
  if (!data.user?.is_anonymous) return FAILED;
  const { data: own } = await db.from("lead").select("business_id, customer(phone, email)").eq("id", id.parse(lead)).maybeSingle().throwOnError();
  const from = channel === "whatsapp" ? own?.customer.phone : own?.customer.email;
  if (!own || !from) return FAILED;
  await admin().rpc("receive_reply", { p_business: own.business_id, p_channel: channel === "whatsapp" ? "whatsapp" : "email", p_from: from, p_body: text, p_external_id: `simulated:${crypto.randomUUID()}` }).throwOnError();
  revalidatePath("/", "layout");
}
