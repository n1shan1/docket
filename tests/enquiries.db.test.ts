import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { admin, cleanUp, everything, owner, send } from "./helpers";

// Step 1's "Done when": one enquiry creates one clear lead.
afterAll(cleanUp);
const counts = (all: Awaited<ReturnType<typeof everything>>) => [all.customers.length, all.leads.length, all.messages.length];

describe("one enquiry", () => {
  it("creates one customer, one lead, one message and one history entry", async () => {
    const { business } = await owner("empty");
    const result = await send(business.form_id, { p_note: "Drip in the attic", p_email: "ada@example.com" });
    const all = await everything(business.id);
    expect(result.outcome).toBe("created");
    expect(counts(all)).toEqual([1, 1, 1]);
    expect(all.leads[0]).toMatchObject({ id: result.lead_id, status: "new", service: "Leak repair", urgency: "soon", enquiries: 1, source: "website_form" });
    expect(all.messages[0]).toMatchObject({ lead_id: result.lead_id, body: "Drip in the attic", direction: "inbound" });
    expect(all.activity.map((a) => [a.action, a.actor])).toEqual([["created", "customer"]]);
  });
  it("is refused for a form that doesn't exist", async () => {
    expect((await send(randomUUID())).outcome).toBe("unknown_form");
  });
});

describe("repeated enquiries", () => {
  it("change nothing when the same form is sent again", async () => {
    const { business } = await owner("empty");
    const p_submission = randomUUID();
    const first = await send(business.form_id, { p_submission });
    const before = await everything(business.id);
    const second = await send(business.form_id, { p_submission });
    expect(second).toEqual({ outcome: "already_received", lead_id: first.lead_id });
    expect(await everything(business.id)).toEqual(before);
  });
  it("join the open lead when the phone number is the same", async () => {
    const { business } = await owner("empty");
    const first = await send(business.form_id);
    const second = await send(business.form_id, { p_note: "Any news?", p_service: "Roof inspection" });
    expect(second).toEqual({ outcome: "joined", lead_id: first.lead_id });
    const all = await everything(business.id);
    expect(counts(all)).toEqual([1, 1, 2]);
    expect(all.leads[0]).toMatchObject({ enquiries: 2, service: "Leak repair" });
    expect(all.messages[1].details).toMatchObject({ service: "Roof inspection" });
    expect(all.activity.map((a) => a.action)).toEqual(["created", "enquired_again"]);
  });
  it("join in every open status, and start a new lead once the last one is won or lost", async () => {
    const { business, db } = await owner("empty");
    const first = await send(business.form_id);
    for (const status of ["contacted", "booked", "quoted"]) {
      await db.from("lead").update({ status }).eq("id", first.lead_id).throwOnError();
      expect((await send(business.form_id)).outcome).toBe("joined");
    }
    for (const status of ["won", "lost"]) {
      const { data: open } = await admin.from("lead").select("id").eq("business_id", business.id).not("status", "in", "(won,lost)").single().throwOnError();
      await db.from("lead").update({ status }).eq("id", open.id).throwOnError();
      expect((await send(business.form_id)).outcome).toBe("created");
    }
    expect(counts(await everything(business.id))).toEqual([1, 3, 6]);
  });
  it("raise the urgency but never lower it", async () => {
    const { business } = await owner("empty");
    const seen = [];
    for (const p_urgency of ["flexible", "emergency", "soon"]) {
      await send(business.form_id, { p_urgency });
      seen.push((await everything(business.id)).leads[0].urgency);
    }
    expect(seen).toEqual(["flexible", "emergency", "emergency"]);
  });
  it("fill in blanks but never replace saved details", async () => {
    const { business } = await owner("empty");
    await send(business.form_id, { p_email: "ada@example.com" });
    await send(business.form_id, { p_name: "Someone Else", p_email: "stranger@example.com", p_address: "1 First St" });
    await send(business.form_id, { p_address: "2 Second St" });
    expect((await everything(business.id)).customers[0]).toMatchObject({ name: "Ada Quill", email: "ada@example.com", address: "1 First St" });
  });
  it("count agreement to email only for the address that's saved", async () => {
    const { business } = await owner("empty");
    const consent = async () => { const [c] = (await everything(business.id)).customers; return [c.email_consent, c.whatsapp_consent]; };
    await send(business.form_id, { p_email: "ada@example.com" });
    expect(await consent()).toEqual([false, false]);
    await send(business.form_id, { p_email: "stranger@example.com", p_email_consent: true });
    expect(await consent()).toEqual([false, false]);
    await send(business.form_id, { p_email: "ada@example.com", p_email_consent: true, p_whatsapp_consent: true });
    await send(business.form_id, {});
    expect(await consent()).toEqual([true, true]);
  });
  it("stay separate for different businesses and different phone numbers", async () => {
    const [a, b] = await Promise.all([owner("empty"), owner("empty")]);
    await send(a.business.form_id);
    expect((await send(b.business.form_id)).outcome).toBe("created");
    expect((await send(a.business.form_id, { p_phone: "+16145550182" })).outcome).toBe("created");
  });
});

describe("simultaneous enquiries", () => {
  const twenty = <T>(make: (n: number) => Promise<T>) => Promise.all(Array.from({ length: 20 }, (_, n) => make(n)));
  const tally = (results: { outcome: string }[]) => Object.fromEntries(Object.entries(Object.groupBy(results, (r) => r.outcome)).map(([k, v]) => [k, v!.length]));

  it("from one phone number create one lead with every message", async () => {
    const { business } = await owner("empty");
    expect(tally(await twenty((n) => send(business.form_id, { p_note: `Message ${n}` })))).toEqual({ created: 1, joined: 19 });
    const all = await everything(business.id);
    expect(counts(all)).toEqual([1, 1, 20]);
    expect(all.leads[0].enquiries).toBe(20);
  });
  it("of the very same form are saved once", async () => {
    const { business } = await owner("empty");
    const p_submission = randomUUID();
    expect(tally(await twenty(() => send(business.form_id, { p_submission })))).toEqual({ created: 1, already_received: 19 });
    expect(counts(await everything(business.id))).toEqual([1, 1, 1]);
  });
  it("from different phone numbers each get their own lead", async () => {
    const { business } = await owner("empty");
    expect(tally(await twenty((n) => send(business.form_id, { p_phone: `+161455501${10 + n}` })))).toEqual({ created: 20 });
  });
  it("never leave two open leads while the owner is closing one", async () => {
    const { business, db } = await owner("empty");
    for (let round = 0; round < 10; round++) {
      const { data: open } = await admin.from("lead").select("id").eq("business_id", business.id).eq("status", "new").maybeSingle().throwOnError();
      const id = open?.id ?? (await send(business.form_id)).lead_id;
      const [result] = await Promise.all([send(business.form_id), db.from("lead").update({ status: "lost" }).eq("id", id).throwOnError()]);
      expect(["created", "joined"]).toContain(result.outcome);
    }
    const { leads, messages } = await everything(business.id);
    expect(leads.filter((l) => l.status !== "lost").length).toBeLessThanOrEqual(1);
    expect(leads.reduce((sum, l) => sum + l.enquiries, 0)).toBe(messages.length);
  });
  it("can't slip past the daily limit together", async () => {
    const { business } = await owner("empty");
    expect(tally(await twenty((n) => send(business.form_id, { p_phone: `+161455501${10 + n}`, p_day_limit: 5 })))).toEqual({ created: 5, day_limit: 15 });
  });
});

it("the database refuses a second open lead, whoever writes it", async () => {
  const { business } = await owner("empty");
  await send(business.form_id);
  const { leads: [lead] } = await everything(business.id);
  const { error } = await admin.from("lead").insert({ business_id: business.id, customer_id: lead.customer_id, source: "website_form", service: "Leak repair", urgency: "soon" });
  expect(error?.code).toBe("23505");
});
