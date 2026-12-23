"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { admin } from "./admin";
import { calendar } from "./calendar";
import type { Outcome } from "./calendar/types";
import { limit } from "./env";
import { formatPhone } from "./phone";
import { sendDue } from "./send-due";
import { getVisit } from "./visit";

const request = z.object({ token: z.uuid(), startsAt: z.iso.datetime({ offset: true }), from: z.iso.datetime({ offset: true }).optional(), asOwner: z.boolean() });
type Change = z.infer<typeof request>;

/** Books, or moves the visit that starts at "from". Returns what went wrong, or nothing. */
export const bookVisit = async (change: Change) => run(change, (lead, by, c) => calendar().book(lead, c.startsAt, by, c.from));
export const cancelVisit = async (change: Change) => run(change, (lead, by, c) => calendar().cancel(lead, c.startsAt, by));

async function run(input: Change, act: (lead: string, by: "customer" | "owner", change: Change) => Promise<Outcome>): Promise<string | undefined> {
  const change = request.parse(input);
  const page = await getVisit(change.token);
  if (!page) return "This page is no longer in use.";
  const call = `Call ${formatPhone(page.business.phone)}.`;
  // Each change sends the customer a message.
  const { data: allowed } = await admin().rpc("allow_use", { p_client: `visit ${page.id}`, p_limit: limit("VISIT_CHANGES_LIMIT", 20) }).throwOnError();
  if (!allowed) return `This visit was changed many times in the last hour. ${call}`;

  const outcome = await act(page.id, change.asOwner && page.mine ? "owner" : "customer", change);
  revalidatePath("/", "layout"); // On a refusal too, so the page shows what's true now.
  if (outcome === "taken") return "Someone just took that time. Choose another one.";
  if (outcome === "already_booked" || outcome === "changed") return "This visit was changed somewhere else. The page now shows the latest.";
  if (outcome === "closed") return `This enquiry is closed. ${call}`;
  // The visit is saved. The message about it can finish later, but usually takes a moment.
  const sending = sendDue(page.business.id).then(() => {}, (error) => console.error("Couldn't send news about a visit", error));
  after(() => sending);
  await Promise.race([sending, new Promise((done) => setTimeout(done, 2000))]);
}
