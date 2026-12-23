"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { session } from "./session";
import { startVisitor } from "./visitor";
import { STATUSES, type Status } from "./words";

const FAILED = "That didn't save. Try again.";
const id = z.uuid();

/** Returns what went wrong. If nothing did, it opens the pipeline. */
export async function startDemo(): Promise<string | undefined> {
  const db = await session();
  if (!(await db.auth.getUser()).data.user) {
    const problem = await startVisitor(db, await headers());
    if (problem) return problem;
  }
  await db.rpc("start_demo").throwOnError();
  redirect("/pipeline");
}

async function change(lead: string, values: { status?: Status; assigned_to?: string | null; next_action?: string | null; next_action_on?: string | null }) {
  const { data, error } = await (await session()).from("lead").update(values).eq("id", id.parse(lead)).select("id");
  if (error?.code === "23505") return "This customer already has another open lead. Close that one first.";
  if (error?.code === "23514") return "This lead is closed. Reopen it first.";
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
