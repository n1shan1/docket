import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { admin, cleanUp, client, everything, owner, send } from "./helpers";

afterAll(cleanUp);
const TABLES = ["business", "team_member", "customer", "lead", "message", "activity", "simulated_delivery", "appointment"] as const;

describe("access", () => {
  it("shows an owner their own business and nobody else's", async () => {
    const [mine, theirs] = await Promise.all([owner("demo"), owner("demo")]);
    for (const table of TABLES) {
      const column = table === "business" ? "id" : "business_id";
      const { data } = await mine.db.from(table).select("*").limit(1000).throwOnError();
      expect(data.length).toBeGreaterThan(0);
      expect(new Set(data.map((row) => (row as Record<string, unknown>)[column]))).toEqual(new Set([mine.business.id]));
    }
    const { data: lead } = await theirs.db.from("lead").select("id, business_id, status").limit(1).single().throwOnError();
    expect((await mine.db.from("lead").update({ status: "lost" }).eq("id", lead.id).select()).data).toEqual([]);
    expect((await theirs.db.from("lead").select("status").eq("id", lead.id).single().throwOnError()).data.status).toBe(lead.status);
    const { data: message } = await theirs.db.from("message").select("id").limit(1).single().throwOnError();
    expect((await mine.db.rpc("use_detail", { p_message: message.id, p_field: "address" })).error?.message).toBe("not_found");
    const { data: member } = await theirs.db.from("team_member").select("id").limit(1).single().throwOnError();
    const { data: own } = await mine.db.from("lead").select("id").limit(1).single().throwOnError();
    expect((await mine.db.from("lead").update({ assigned_to: member.id }).eq("id", own.id)).error?.code).toBe("23503");
  });
  it("gives signed-out visitors nothing", async () => {
    const anyone = client("SUPABASE_PUBLISHABLE_KEY");
    for (const table of [...TABLES, "recent_use"] as const) expect((await anyone.from(table).select("*")).error?.code).toBe("42501");
    expect((await anyone.rpc("start_demo")).error?.code).toBe("42501");
  });
  it("lets owners change only the four planning fields, and never add enquiries themselves", async () => {
    const { db, business } = await owner("empty");
    await send(business.form_id);
    const { leads: [lead], customers: [customer] } = await everything(business.id);
    expect((await db.from("lead").update({ created_at: "2020-01-01" }).eq("id", lead.id)).error?.code).toBe("42501");
    expect((await db.from("customer").update({ phone: "+16145550199" }).eq("id", customer.id)).error?.code).toBe("42501");
    expect((await db.from("activity").insert({ business_id: business.id, record_type: "lead", record_id: lead.id, action: "x", actor: "owner", created_at: new Date().toISOString() })).error?.code).toBe("42501");
    expect((await db.from("lead").update({ needs_reply_since: null }).eq("id", lead.id)).error?.code).toBe("42501");
    for (const call of [db.rpc("book_visit", { p_lead: lead.id, p_start: "2027-06-08T12:00:00Z", p_actor: "owner" }), db.rpc("cancel_visit", { p_lead: lead.id, p_start: "2027-06-08T12:00:00Z", p_actor: "owner" }), db.rpc("free_times", { p_business: business.id })]) expect((await call).error?.code).toBe("42501");
    expect((await db.rpc("claim_due_messages")).error?.code).toBe("42501");
    expect((await db.rpc("receive_reply", { p_business: business.id, p_channel: "whatsapp", p_from: "+16145550181", p_body: "x", p_external_id: "x" })).error?.code).toBe("42501");
    expect((await db.rpc("receive_enquiry", { p_form: business.form_id, p_submission: randomUUID(), p_source: "website_form", p_name: "x", p_phone: "+16145550199", p_service: "x", p_urgency: "soon" })).error?.code).toBe("42501");
  });
});

describe("changes to a lead", () => {
  it("are written to its history", async () => {
    const { db, business } = await owner("empty");
    const { lead_id } = await send(business.form_id);
    const { data: member } = await admin.from("team_member").insert({ business_id: business.id, name: "Test Person" }).select().single().throwOnError();
    const update = (values: object) => db.from("lead").update(values).eq("id", lead_id).throwOnError();
    await update({ next_action: "Call back", next_action_on: "2027-01-04" });
    await update({ assigned_to: member.id });
    await update({ status: "contacted" });
    await update({ status: "contacted" }); // No change, so no entry.
    await update({ status: "won" });
    const { leads: [lead], activity } = await everything(business.id);
    expect(activity.map((a) => [a.action, a.detail])).toEqual([
      ["created", {}],
      ["next_action_set", { action: "Call back", on: "2027-01-04" }],
      ["assigned", { to: "Test Person" }],
      ["status_changed", { from: "new", to: "contacted" }],
      ["status_changed", { from: "contacted", to: "won" }],
    ]);
    expect(lead.first_reply_at).not.toBeNull();
    expect(lead.next_action).toBeNull();
    expect((await db.from("lead").update({ next_action: "x", next_action_on: "2027-01-04" }).eq("id", lead_id)).error?.code).toBe("23514");
  });
  it("can't reopen an old lead while the customer has another open one", async () => {
    const { db, business } = await owner("empty");
    const old = await send(business.form_id);
    await db.from("lead").update({ status: "lost" }).eq("id", old.lead_id).throwOnError();
    await send(business.form_id);
    expect((await db.from("lead").update({ status: "new" }).eq("id", old.lead_id)).error?.code).toBe("23505");
  });
  it("can accept a detail from a later enquiry, without carrying email agreement over", async () => {
    const { db, business } = await owner("empty");
    await send(business.form_id, { p_email: "old@example.com", p_email_consent: true });
    await send(business.form_id, { p_email: "new@example.com", p_address: "9 New St", p_service: "Roof inspection" });
    const { messages } = await everything(business.id);
    for (const p_field of ["email", "service"]) await db.rpc("use_detail", { p_message: messages[1].id, p_field }).throwOnError();
    expect((await db.rpc("use_detail", { p_message: messages[1].id, p_field: "phone" })).error).not.toBeNull();
    const { customers: [customer], leads: [lead] } = await everything(business.id);
    expect(customer).toMatchObject({ email: "new@example.com", email_consent: false, phone: "+16145550181" });
    expect(lead.service).toBe("Roof inspection");
  });
});

describe("the demo", () => {
  it("is the same for everyone, covers 90 days and follows the rules", async () => {
    const [a, b] = await Promise.all([owner("demo"), owner("demo")]);
    const [one, two] = await Promise.all([everything(a.business.id), everything(b.business.id)]);
    const story = (all: typeof one) => all.leads.map((l) => { const c = all.customers.find((x) => x.id === l.customer_id)!; return [c.name, c.phone, c.address, l.service, l.status, l.urgency, l.next_action]; });
    expect(story(one)).toEqual(story(two));
    expect(one.leads).toHaveLength(70);
    expect(new Set(one.customers.map((c) => c.name)).size).toBe(70);
    expect(new Set(one.leads.map((l) => l.status))).toEqual(new Set(["new", "contacted", "booked", "quoted", "won", "lost"]));
    const days = (Date.now() - Date.parse(one.leads[0].created_at)) / 86_400_000;
    expect(days).toBeGreaterThan(88);
    expect(days).toBeLessThan(91);
    for (const c of one.customers) { expect(c.phone).toMatch(/^\+161455501\d\d$/); expect(c.email).toMatch(/@example\.com$/); }
    expect(one.activity.every((x) => Date.parse(x.created_at) <= Date.now() + 1000)).toBe(true);
    await a.db.rpc("start_demo").throwOnError();
    expect((await everything(a.business.id)).leads).toHaveLength(70);
  });
  it("goes when the visitor does", async () => {
    const { userId, business } = await owner("demo");
    await admin.auth.admin.deleteUser(userId);
    expect(Object.values(await everything(business.id)).flat()).toEqual([]);
  });
});
