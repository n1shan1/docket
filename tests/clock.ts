import { randomUUID } from "node:crypto";
import { sendDue } from "@/lib/send-due";
import { admin, owner, send } from "./helpers";

/** A date and time in New York, such as "2027-06-07 10:00", as a moment. June 7, 2027 is a Monday. */
export function ny(text: string): Date {
  const guess = new Date(`${text.replace(" ", "T")}:00Z`);
  const shown = new Date(`${new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York", dateStyle: "short", timeStyle: "medium" }).format(guess).replace(" ", "T")}Z`);
  return new Date(guess.getTime() + (guess.getTime() - shown.getTime()));
}
const show = (time: string) => {
  const parts = new Intl.DateTimeFormat("en-US", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/New_York" }).formatToParts(new Date(time));
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get("weekday")} ${get("day")} ${get("hour")}:${get("minute")}`;
};

export const WHATSAPP = { p_whatsapp_consent: true };
export const PHONE = "+16145550181";

/** One business whose clock the test controls. The app, the database and the triggers all read it. */
export async function fakeClock(start: string) {
  const { db, business } = await owner("empty");
  const id = business.id;
  const set = async (time: Date) => {
    // A second past the minute, so the milliseconds each query takes never matter.
    await admin.from("business").update({ clock_ahead: `${time.getTime() - Date.now() + 1000} milliseconds` }).eq("id", id).throwOnError();
  };
  await set(ny(start));
  const nextDue = async () => (await admin.from("message").select("due_at").eq("business_id", id).eq("delivery_status", "scheduled").order("due_at").limit(1).maybeSingle().throwOnError()).data?.due_at ?? null;
  return {
    db, business, set, nextDue,
    enquire: (enquiry = {}) => send(business.form_id, { p_phone: PHONE, ...WHATSAPP, ...enquiry }),
    run: () => sendDue(id),
    /** Moves to each due time in turn and sends, until the given time. */
    async runUntil(end: string) {
      for (let due = await nextDue(); due && new Date(due) <= ny(end); due = await nextDue()) {
        await set(new Date(due));
        await sendDue(id);
      }
      await set(ny(end));
      await sendDue(id);
    },
    reply: async (body: string, from = PHONE, channel = "whatsapp", external = randomUUID() as string) =>
      (await admin.rpc("receive_reply", { p_business: id, p_channel: channel, p_from: from, p_body: body, p_external_id: external }).throwOnError()).data,
    /** What really arrived on the customer's phone, such as "instant Mon 7 10:00". */
    async arrived() {
      const { data } = await admin.from("simulated_delivery").select("send_key, received_at").eq("business_id", id).order("received_at").throwOnError();
      return data.map((d) => `${d.send_key.split(":")[1]} ${show(d.received_at)}`);
    },
    messages: async () => (await admin.from("message").select().eq("business_id", id).not("step", "is", null).order("due_at").throwOnError()).data,
    lead: async () => (await admin.from("lead").select("*, customer(*)").eq("business_id", id).order("created_at", { ascending: false }).limit(1).single().throwOnError()).data,
  };
}
