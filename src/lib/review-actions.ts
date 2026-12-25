"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { admin } from "./admin";
import { limit } from "./env";
import { formatPhone } from "./phone";
import { getReview } from "./reviews";
import { sendDue } from "./send-due";
import { myBusiness, session } from "./session";
import { clientKey } from "./visitor";

const FAILED = "That didn't save. Try again.";
const REFUSED: Record<string, string> = {
  visit_ahead: "The visit is still ahead. Move or cancel it first.",
  not_agreed: "The customer hasn't agreed to this job yet. Mark it as won first.",
};

/** The owner reports that the work is done. Choosing it twice changes nothing. */
export async function markJobDone(lead: string): Promise<string | undefined> {
  const { data, error } = await (await session()).rpc("finish_job", { p_lead: z.uuid().parse(lead) });
  if (error) return FAILED;
  revalidatePath("/", "layout");
  return REFUSED[data];
}

export async function jobNotDone(lead: string): Promise<string | undefined> {
  const { error } = await (await session()).rpc("reopen_job", { p_lead: z.uuid().parse(lead) });
  if (error) return FAILED;
  revalidatePath("/", "layout");
}

/** Demo only. Moves the clock to the end of the visit and finishes the job. */
export async function finishAfterVisit(lead: string): Promise<string | undefined> {
  const business = await myBusiness();
  const db = await session();
  const p_lead = z.uuid().parse(lead);
  if (!business) return FAILED;
  // News about the visit may still wait for opening time. It goes out on the way, not after the visit.
  await db.rpc("skip_ahead", { p_lead });
  await sendDue(business.id);
  const { error } = await db.rpc("skip_past_visit", { p_lead });
  if (error) return FAILED;
  const problem = await markJobDone(lead);
  await sendDue(business.id); // Other customers' messages may be due by now.
  revalidatePath("/", "layout");
  return problem;
}

/** The customer's page was really open in a browser, or Google's form was chosen there. */
export async function reviewOpened(token: string, what: "page" | "google") {
  await admin().rpc("record_review_open", { p_token: z.uuid().parse(token), p_what: z.enum(["page", "google"]).parse(what) }).throwOnError();
  revalidatePath("/", "layout");
}

/** The same for somebody who came through a printed code. */
export async function codeOpened(code: string, place: "door" | "invoice" | "van", google: boolean) {
  const { data: allowed } = await admin().rpc("allow_use", { p_client: `code ${await clientKey(await headers())}`, p_limit: limit("SCAN_LIMIT", 60) }).throwOnError();
  if (allowed) await admin().rpc("record_scan", { p_code: z.string().regex(/^[0-9a-f]{8}$/).parse(code), p_place: z.enum(["door", "invoice", "van"]).parse(place), p_google: z.boolean().parse(google) }).throwOnError();
}

/** Private words for the owner. Returns what went wrong, or nothing. */
export async function askForHelp(token: string, submission: string, text: string): Promise<string | undefined> {
  const words = z.string().parse(text).trim().slice(0, 2000);
  if (!words) return "Write what isn't right first.";
  const page = await getReview(z.uuid().parse(token));
  if (!page) return "This page is no longer in use.";
  const { data: allowed } = await admin().rpc("allow_use", { p_client: `help ${token}`, p_limit: limit("HELP_LIMIT", 10) }).throwOnError();
  if (!allowed) return `You've written many times in the last hour. Call ${formatPhone(page.business.phone)}.`;
  await admin().rpc("receive_help", { p_token: token, p_submission: z.uuid().parse(submission), p_body: words }).throwOnError();
  revalidatePath("/", "layout");
}
