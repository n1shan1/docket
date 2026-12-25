import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { fakeClock, ny, PHONE } from "./clock";
import { admin, cleanUp, client, owner } from "./helpers";

// Step 1's "Done when": completing a job twice creates one request.
afterAll(cleanUp);
type Clock = Awaited<ReturnType<typeof fakeClock>>;

/** A customer who said yes to a job, with the messages of the enquiry behind them. */
async function agreed(start: string, enquiry = {}) {
  const clock = await fakeClock(start);
  await clock.enquire(enquiry);
  const lead = await clock.lead();
  await clock.db.from("lead").update({ status: "won" }).eq("id", lead.id).throwOnError();
  const finish = async () => (await clock.db.rpc("finish_job", { p_lead: lead.id }).throwOnError()).data;
  const request = async () => (await admin.from("review_request").select("*").eq("lead_id", lead.id).maybeSingle().throwOnError()).data!;
  const opens = async (what = "page") => { await admin.rpc("record_review_open", { p_token: (await request()).token, p_what: what }).throwOnError(); };
  const status = (to: string) => clock.db.from("lead").update({ status: to }).eq("id", lead.id).throwOnError();
  return { ...clock, id: lead.id, customer: lead.customer_id, finish, request, opens, status };
}
const LATER = "2027-07-20 12:00";

describe("one request for each job", () => {
  it("even if the job is reported as done twice, or five times at once", async () => {
    const job = await agreed("2027-06-07 10:00");
    expect(await job.finish()).toBe("done");
    expect(await job.finish()).toBe("already_done");
    const other = await agreed("2027-06-07 10:00");
    expect((await Promise.all([1, 2, 3, 4, 5].map(() => other.finish()))).sort()).toEqual(["already_done", "already_done", "already_done", "already_done", "done"]);
    for (const j of [job, other]) {
      const { count } = await admin.from("review_request").select("id", { count: "exact", head: true }).eq("business_id", j.business.id).throwOnError();
      expect(count).toBe(1);
      await j.runUntil(LATER);
      expect(await j.arrived()).toEqual(["review Mon 7 12:00", "review_reminder Thu 10 12:00"]);
    }
  });
  it("and none for a job that nobody agreed to, or whose visit is still ahead", async () => {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire();
    const { id } = await clock.lead();
    const finish = async () => (await clock.db.rpc("finish_job", { p_lead: id }).throwOnError()).data;
    expect(await finish()).toBe("not_agreed");
    const { data: free } = await admin.rpc("free_times", { p_business: clock.business.id }).throwOnError();
    if (!free.length) await admin.from("team_member").insert({ business_id: clock.business.id, name: "Caleb" }).throwOnError();
    await admin.rpc("book_visit", { p_lead: id, p_start: ny("2027-06-08 09:30").toISOString(), p_actor: "customer" }).throwOnError();
    expect(await finish()).toBe("visit_ahead");
    await clock.set(ny("2027-06-08 11:00")); // The news about the visit hasn't gone out, because nothing was sent since yesterday.
    expect(await finish()).toBe("done");
    await clock.run();
    expect(await clock.arrived()).toEqual([]);
    expect(await clock.lead()).toMatchObject({ status: "won", next_action: null });
    await clock.db.from("lead").update({ status: "lost" }).eq("id", id).throwOnError();
    expect(await finish()).toBe("not_agreed");
  });
  it("and one for each customer in a year, because Google keeps one review per person", async () => {
    const job = await agreed("2027-06-07 10:00");
    await job.finish();
    await job.runUntil("2027-08-02 10:00");
    await job.enquire();
    const second = await job.lead();
    await job.db.from("lead").update({ status: "won" }).eq("id", second.id).throwOnError();
    await job.db.rpc("finish_job", { p_lead: second.id }).throwOnError();
    const { data } = await admin.from("review_request").select("skipped").eq("lead_id", second.id).single().throwOnError();
    expect(data.skipped).toBe("asked_before");
    await job.runUntil("2027-09-01 12:00");
    expect((await job.arrived()).filter((a) => a.startsWith("review "))).toHaveLength(1);
  });
});

describe("the schedule", () => {
  it.each([
    ["on a weekday", "2027-06-07 10:00", ["review Mon 7 12:00", "review_reminder Thu 10 12:00"]],
    ["late in the afternoon: the next morning", "2027-06-07 16:00", ["review Tue 8 08:00", "review_reminder Fri 11 08:00"]],
    ["on Friday afternoon: Saturday at nine, and the reminder on Tuesday", "2027-06-11 16:30", ["review Sat 12 09:00", "review_reminder Tue 15 09:00"]],
    ["on Saturday at noon: Monday, because Sunday is closed", "2027-06-12 12:00", ["review Mon 14 08:00", "review_reminder Thu 17 08:00"]],
    ["before Independence Day, which is a day off", "2027-07-02 16:30", ["review Sat 3 09:00", "review_reminder Tue 6 09:00"]],
  ])("for a job that is finished %s", async (_, start, expected) => {
    const job = await agreed(start);
    await job.finish();
    await job.runUntil(LATER);
    expect(await job.arrived()).toEqual(expected);
  });
});

describe("what stops it", () => {
  const moments = [["before the request", "2027-06-07 11:00", []], ["before the reminder", "2027-06-08 09:00", ["review Mon 7 12:00"]]] as const;
  const stops: [string, (job: Awaited<ReturnType<typeof agreed>>) => Promise<unknown>][] = [
    ["STOP from the customer", (job) => job.reply("STOP")],
    ["the owner, for a customer who asks on the phone", async (job) => job.db.rpc("opt_out_customer", { p_lead: job.id }).throwOnError()],
    ["a job that was canceled", (job) => job.status("lost") as unknown as Promise<unknown>],
    ["a job that isn't done after all", async (job) => job.db.rpc("reopen_job", { p_lead: job.id }).throwOnError()],
  ];
  it.each(stops.flatMap(([name, stop]) => moments.map(([when, at, arrived]) => ({ name, when, at, arrived, stop }))))("$name, $when", async ({ at, arrived, stop }) => {
    const job = await agreed("2027-06-07 10:00");
    await job.finish();
    await job.runUntil(at);
    await stop(job);
    expect((await job.messages()).filter((m) => m.delivery_status === "scheduled")).toEqual([]);
    await job.runUntil(LATER);
    expect(await job.arrived()).toEqual(arrived);
  });
  it("opening the page ends the reminder, whether through Google's form or not", async () => {
    for (const what of ["page", "google"]) {
      const job = await agreed("2027-06-07 10:00");
      await job.finish();
      await job.runUntil("2027-06-08 09:00");
      await job.opens(what);
      await job.opens(what);
      await job.runUntil(LATER);
      expect(await job.arrived()).toEqual(["review Mon 7 12:00"]);
      expect(await job.request()).toMatchObject({ opened_at: expect.any(String), google_at: what === "google" ? expect.any(String) : null });
      const { data } = await admin.from("activity").select("action").eq("record_id", job.id).like("action", "review_%").throwOnError();
      expect(data.map((a) => a.action)).toEqual(what === "google" ? ["review_opened", "review_google"] : ["review_opened"]);
    }
  });
  it("nobody who hasn't agreed to messages is asked, and the record says why", async () => {
    const job = await agreed("2027-06-07 10:00", { p_whatsapp_consent: false });
    await job.finish();
    expect((await job.request()).skipped).toBe("no_consent");
    const out = await agreed("2027-06-07 10:00");
    await out.reply("stop");
    await out.finish();
    expect((await out.request()).skipped).toBe("opted_out");
    for (const j of [job, out]) {
      await j.runUntil(LATER);
      expect(await j.arrived()).toEqual([]);
    }
  });
  it("a job that is finished again after a mistake is asked about once", async () => {
    for (const at of ["2027-06-07 11:00", "2027-06-08 09:00"]) {
      const job = await agreed("2027-06-07 10:00");
      await job.finish();
      await job.runUntil(at);
      await job.db.rpc("reopen_job", { p_lead: job.id }).throwOnError();
      expect(await job.finish()).toBe("done");
      await job.runUntil(LATER);
      const arrived = await job.arrived();
      expect(arrived.filter((a) => a.startsWith("review "))).toEqual([at.includes("11:00") ? "review Mon 7 13:00" : "review Mon 7 12:00"]);
    }
  });
});

describe("fairness", () => {
  it("a customer who complains is asked exactly like one who says nothing", async () => {
    const plan = async (job: Clock) => { await job.runUntil(LATER); return { arrived: await job.arrived(), texts: (await job.messages()).filter((m) => m.delivery_status === "sent").map((m) => m.body) }; };
    const silent = await agreed("2027-06-07 10:00");
    const unhappy = await agreed("2027-06-07 10:00");
    await Promise.all([silent.finish(), unhappy.finish()]);
    await unhappy.runUntil("2027-06-07 10:30");
    await unhappy.reply("You left nails all over my driveway!");
    await unhappy.runUntil("2027-06-08 09:00");
    await unhappy.reply("Still waiting for an answer.");
    expect(await plan(unhappy)).toEqual(await plan(silent));
    expect((await unhappy.lead()).needs_reply_since).not.toBeNull();
  });
  it("the owner can't leave a single customer out", async () => {
    const job = await agreed("2027-06-07 10:00");
    await job.finish();
    await job.db.rpc("stop_messages", { p_lead: job.id }).throwOnError();
    await job.runUntil(LATER);
    expect(await job.arrived()).toHaveLength(2);
  });
  it("the texts offer nothing, name no number of stars, and mention private help as an addition", async () => {
    const job = await agreed("2027-06-07 10:00");
    await job.finish();
    await job.runUntil(LATER);
    const [first, second] = (await job.messages()).filter((m) => m.delivery_status === "sent").map((m) => m.body);
    expect(first).toBe("Hi Ada, this is Test Roofing. Your leak repair is done. Would you write an honest review of our work? [review link] If something isn't right, you can tell us there too. Reply STOP for no more messages.");
    expect(second).toBe("Hi Ada, it's Test Roofing again. An honest review of your leak repair helps others choose: [review link] We won't ask again. Reply STOP for no more messages.");
    for (const text of [first, second]) expect(text).not.toMatch(/star|happy|satisf|discount|gift|free|\$/i);
  });
});

describe("private help", () => {
  it("reaches the owner once, and a person answers", async () => {
    const job = await agreed("2027-06-07 10:00");
    await job.finish();
    await job.runUntil("2027-06-07 13:00");
    const { token } = await job.request();
    const submission = randomUUID();
    const help = async (id: string) => (await admin.rpc("receive_help", { p_token: token, p_submission: id, p_body: "The downspout drips." }).throwOnError()).data;
    expect([await help(submission), await help(submission), await help(randomUUID())]).toEqual(["saved", "already_received", "saved"]);
    expect(await job.request()).toMatchObject({ help_at: expect.any(String), opened_at: expect.any(String), google_at: null });
    expect((await job.lead()).needs_reply_since).not.toBeNull();
    expect((await admin.rpc("receive_help", { p_token: randomUUID(), p_submission: randomUUID(), p_body: "x" }).throwOnError()).data).toBe("not_found");
  });
});

describe("failures", () => {
  it("wait for a person, who can send the request once more", async () => {
    const job = await agreed("2027-06-07 10:00", { p_phone: "+16145550199" });
    await job.finish();
    await job.runUntil(LATER);
    expect(await job.arrived()).toEqual([]);
    const failed = (await job.messages()).find((m) => m.step === "review")!;
    expect(failed).toMatchObject({ delivery_status: "failed", failure: "This number isn't on WhatsApp." });
    await admin.from("customer").update({ phone: PHONE }).eq("id", job.customer).throwOnError();
    expect((await job.db.rpc("retry_message", { p_message: failed.id }).throwOnError()).data).toBe(true);
    expect((await job.db.rpc("retry_message", { p_message: failed.id }).throwOnError()).data).toBe(false);
    await job.run();
    expect(await job.arrived()).toEqual(["review Tue 20 12:00"]);
  });
});

describe("the printed code", () => {
  it("counts visits, refuses unknown codes, and stops counting at 1,000 a day", async () => {
    const { business } = await owner("empty");
    const { data: b } = await admin.from("business").select("review_code").eq("id", business.id).single().throwOnError();
    expect(b.review_code).toMatch(/^[0-9a-f]{8}$/);
    const scan = async (code: string) => (await admin.rpc("record_scan", { p_code: code, p_place: "van", p_google: false }).throwOnError()).data;
    const count = async () => (await admin.from("review_scan").select("id", { count: "exact", head: true }).eq("business_id", business.id).throwOnError()).count;
    expect([await scan(b.review_code), await scan("00000000"), await count()]).toEqual([true, false, 1]);
    await admin.from("review_scan").insert(Array.from({ length: 999 }, () => ({ business_id: business.id, place: "door", google: false, created_at: new Date().toISOString() }))).throwOnError();
    expect([await scan(b.review_code), await count()]).toEqual([true, 1000]);
  });
});

describe("access", () => {
  it("one owner can't see or change another's requests, and visitors can't call the server's functions", async () => {
    const job = await agreed("2027-06-07 10:00");
    await job.finish();
    const { token } = await job.request();
    const stranger = await owner("empty");
    for (const table of ["review_request", "review_scan"] as const) {
      expect((await stranger.db.from(table).select("*")).data).toEqual([]);
      expect((await client("SUPABASE_PUBLISHABLE_KEY").from(table).select("*")).error).not.toBeNull();
      expect((await job.db.from(table).delete().eq("business_id", job.business.id)).error).not.toBeNull();
    }
    for (const call of ["finish_job", "reopen_job", "skip_past_visit"] as const) expect((await stranger.db.rpc(call, { p_lead: job.id })).error?.message).toBe("not_found");
    expect((await job.db.rpc("record_review_open", { p_token: token, p_what: "page" })).error).not.toBeNull();
    expect((await job.db.rpc("record_job_done", { p_lead: job.id, p_actor: "owner" })).error).not.toBeNull();
    expect((await job.db.from("lead").update({ job_done_at: new Date().toISOString() } as never).eq("id", job.id)).error).not.toBeNull();
    expect((await job.request()).opened_at).toBeNull();
  });
});

describe("the demo", () => {
  it("has finished jobs that follow the same rules", async () => {
    const { business } = await owner("demo");
    const [{ data: requests }, { data: messages }, { data: done }, { data: open }] = await Promise.all([
      admin.from("review_request").select("*").eq("business_id", business.id).throwOnError(),
      admin.from("message").select("*").eq("business_id", business.id).like("step", "review%").order("due_at").throwOnError(),
      admin.from("lead").select("id, job_done_at").eq("business_id", business.id).not("job_done_at", "is", null).throwOnError(),
      admin.from("lead").select("id").eq("business_id", business.id).eq("status", "won").is("job_done_at", null).throwOnError(),
    ]);
    expect(requests).toHaveLength(done.length);
    expect(open.length).toBeGreaterThan(0);
    const of = (lead: string, step: string) => messages.find((m) => m.lead_id === lead && m.step === step);
    for (const r of requests) {
      const first = of(r.lead_id, "review");
      expect(!!first).toBe(!r.skipped);
      if (!first) continue;
      const job = done.find((d) => d.id === r.lead_id)!;
      expect(Date.parse(first.due_at!) - Date.parse(job.job_done_at!)).toBeGreaterThanOrEqual(7_200_000);
      const reminder = of(r.lead_id, "review_reminder");
      if (reminder?.sent_at && r.opened_at) expect(Date.parse(r.opened_at)).toBeGreaterThan(Date.parse(reminder.sent_at));
      if (reminder) expect(Date.parse(reminder.due_at!) - Date.parse(first.sent_at!)).toBeGreaterThanOrEqual(3 * 86_400_000);
      if (r.opened_at) expect(Date.parse(r.opened_at)).toBeLessThan(Date.now());
    }
    const summary = { asked: requests.filter((r) => !r.skipped).length, opened: requests.filter((r) => r.opened_at).length, failed: messages.filter((m) => m.delivery_status === "failed").length, skipped: requests.filter((r) => r.skipped).map((r) => r.skipped).sort(), toFinish: open.length, planned: messages.filter((m) => m.delivery_status === "scheduled").length };
    expect(summary.failed).toBe(1);
    expect(new Set(summary.skipped)).toEqual(new Set(["no_consent", "opted_out"]));
    expect(requests.some((r) => r.help_at)).toBe(true);
  });
});
