import { afterAll, describe, expect, it } from "vitest";
import { calendar } from "@/lib/calendar";
import { fakeClock, ny } from "./clock";
import { admin, cleanUp, everything, owner } from "./helpers";

// Step 3's "Done when": double booking is prevented.
afterAll(cleanUp);
const at = (text: string) => ny(text).toISOString();
const same = (time: string) => new Date(time).toISOString();

/** Monday June 7, 2027 at 7:00, with this many people to send. */
async function shop(people = 1, start = "2027-06-07 07:00") {
  const clock = await fakeClock(start);
  const { data: team } = await admin.from("team_member").insert(["Ann", "Ben", "Cal"].slice(0, people).map((name) => ({ business_id: clock.business.id, name }))).select().order("name").throwOnError();
  const lead = async (n = 81) => (await clock.enquire({ p_phone: `+161455501${n}`, p_name: `Customer ${n}` })).lead_id;
  const visits = async () => (await admin.from("appointment").select().eq("business_id", clock.business.id).order("starts_at").throwOnError()).data;
  const free = async () => (await calendar().freeTimes(clock.business.id)).map(same);
  return { ...clock, team, newLead: lead, visits, free, book: (l: string, text: string, from?: string) => calendar().book(l, at(text), "customer", from && at(from)), cancel: (l: string, text: string) => calendar().cancel(l, at(text), "customer") };
}

describe("double booking", () => {
  it.each([1, 2, 3])("with %i people, only that many of twelve simultaneous customers get the same time", async (people) => {
    const s = await shop(people);
    const leads = await Promise.all(Array.from({ length: 12 }, (_, i) => s.newLead(60 + i)));
    const outcomes = await Promise.all(leads.map((l) => s.book(l, "2027-06-08 09:30")));
    expect(outcomes.filter((o) => o === "booked")).toHaveLength(people);
    expect(outcomes.filter((o) => o === "taken")).toHaveLength(12 - people);
    const visits = await s.visits();
    expect(new Set(visits.map((v) => v.team_member_id)).size).toBe(people);
    expect(visits).toHaveLength(people);
  });
  it("is refused by the table itself, whichever program writes to it", async () => {
    const s = await shop();
    const add = (from: string, to: string) => admin.from("appointment").insert({ business_id: s.business.id, team_member_id: s.team[0].id, label: "Roof job", starts_at: at(from), ends_at: at(to) });
    expect((await add("2027-06-08 09:30", "2027-06-08 11:00")).error).toBeNull();
    expect((await add("2027-06-08 10:59", "2027-06-08 12:00")).error?.code).toBe("23P01");
    expect((await add("2027-06-08 11:00", "2027-06-08 12:00")).error).toBeNull();
  });
  it("can't happen by moving: two customers moving to one time get one winner, and the other keeps their visit", async () => {
    const s = await shop();
    const [a, b] = await Promise.all([s.newLead(61), s.newLead(62)]);
    await s.book(a, "2027-06-08 08:00");
    await s.book(b, "2027-06-08 09:30");
    const outcomes = await Promise.all([s.book(a, "2027-06-09 08:00", "2027-06-08 08:00"), s.book(b, "2027-06-09 08:00", "2027-06-08 09:30")]);
    expect(outcomes.toSorted()).toEqual(["moved", "taken"]);
    expect(await s.visits()).toHaveLength(2);
  });
  it("can't happen to one customer: ten clicks are one visit, and two open tabs can't book two", async () => {
    const s = await shop(3);
    const l = await s.newLead();
    expect(new Set(await Promise.all(Array.from({ length: 10 }, () => s.book(l, "2027-06-08 09:30"))))).toEqual(new Set(["booked"]));
    expect(await s.book(l, "2027-06-09 09:30")).toBe("already_booked");
    expect(await s.visits()).toHaveLength(1);
    expect((await everything(s.business.id)).activity.filter((x) => x.action === "visit_booked")).toHaveLength(1);
  });
});

describe("free times", () => {
  it("are in opening hours, with notice, and exclude other work", async () => {
    const s = await shop();
    await admin.from("appointment").insert({ business_id: s.business.id, team_member_id: s.team[0].id, label: "Roof job", starts_at: at("2027-06-08 10:00"), ends_at: at("2027-06-08 13:00") }).throwOnError();
    const free = await s.free();
    // It's 7:00, so 8:00 is too soon. The last visit ends when the business closes.
    expect(free.slice(0, 5)).toEqual(["09:30", "11:00", "12:30", "14:00", "15:30"].map((t) => at(`2027-06-07 ${t}`)));
    expect(free.slice(5, 8)).toEqual(["08:00", "14:00", "15:30"].map((t) => at(`2027-06-08 ${t}`)));
    expect(free.filter((t) => t >= at("2027-06-12 00:00") && t < at("2027-06-14 00:00"))).toEqual(["09:00", "10:30"].map((t) => at(`2027-06-12 ${t}`)));
    expect(new Set(free).size).toBe(free.length);
  });
  it("keep the clock time when the clocks change", async () => {
    const s = await shop(1, "2027-03-12 07:00");
    const free = await s.free();
    expect(free).toContain(at("2027-03-12 09:30"));
    expect(free).toContain(at("2027-03-15 08:00"));
    expect(new Date(at("2027-03-15 08:00")).getUTCHours()).toBe(12);
  });
  it("skip days off, and so do follow-ups", async () => {
    const s = await shop(1, "2027-12-24 15:45"); // A Friday. Christmas Day is the Saturday.
    const free = await s.free();
    expect(free[0]).toBe(at("2027-12-27 08:00"));
    expect(free.some((t) => t.startsWith("2028-01-01"))).toBe(false);
    await s.newLead();
    await s.run();
    await s.runUntil("2027-12-28 07:00");
    expect(await s.arrived()).toEqual(["instant Fri 24 15:45", "follow_up_1 Fri 24 16:45", "follow_up_2 Mon 27 08:00"]);
  });
  it("are the only times that can be booked", async () => {
    const s = await shop();
    const l = await s.newLead();
    for (const time of ["2027-06-07 08:00", "2027-06-08 09:00", "2027-06-08 18:30", "2027-06-13 09:00", "2027-06-01 09:30", "2027-08-02 09:30"]) expect(await s.book(l, time), time).toBe("taken");
    expect(await s.visits()).toEqual([]);
  });
  it("come back after a cancellation or a move", async () => {
    const s = await shop();
    const l = await s.newLead();
    await s.book(l, "2027-06-08 09:30");
    expect(await s.free()).not.toContain(at("2027-06-08 09:30"));
    await s.book(l, "2027-06-08 11:00", "2027-06-08 09:30");
    expect(await s.free()).toContain(at("2027-06-08 09:30"));
    await s.cancel(l, "2027-06-08 11:00");
    expect(await s.free()).toContain(at("2027-06-08 11:00"));
    expect(await s.book(await s.newLead(62), "2027-06-08 11:00")).toBe("booked");
  });
});

describe("a visit and its lead", () => {
  it("booking stops the follow-ups, plans the visit and tells the customer", async () => {
    const s = await shop(2, "2027-06-07 10:00");
    const l = await s.newLead();
    await s.run();
    await s.book(l, "2027-06-08 09:30");
    await s.runUntil("2027-06-30 12:00");
    expect(await s.arrived()).toEqual(["instant Mon 7 10:00", `visit Mon 7 10:00`]);
    expect(await s.lead()).toMatchObject({ status: "booked", next_action: "Visit", next_action_on: "2027-06-08", assigned_to: s.team[0].id, follow_ups_stopped: "booked" });
    const [first, news] = (await s.messages()).filter((m) => m.delivery_status === "sent");
    expect(first.body).toContain("The next free times are Mon, Jun 7 at 12:30 PM, 2:00 PM, and 3:30 PM. Choose a time for a visit: [booking link]");
    expect(news.body).toContain("is booked for Tue, Jun 8 at 9:30 AM. Ann will come.");
    expect((await everything(s.business.id)).activity.map((a) => [a.action, a.actor])).toEqual([["created", "customer"], ["status_changed", "customer"], ["follow_ups_stopped", "system"], ["visit_booked", "customer"]]);
  });
  it("canceling frees the lead for planning, and follow-ups don't start again", async () => {
    const s = await shop(1, "2027-06-07 10:00");
    const l = await s.newLead();
    await s.run();
    await s.book(l, "2027-06-08 09:30");
    expect([await s.cancel(l, "2027-06-08 09:30"), await s.cancel(l, "2027-06-08 09:30")]).toEqual(["canceled", "canceled"]);
    expect(await s.lead()).toMatchObject({ status: "contacted", next_action: null });
    await s.runUntil("2027-06-30 12:00");
    // Booked and canceled before anything was sent, so only the last news goes out.
    expect((await s.messages()).filter((m) => m.delivery_status === "sent").map((m) => m.step)).toEqual(["instant", "visit"]);
    expect((await s.messages()).findLast((m) => m.delivery_status === "sent")!.body).toContain("on Tue, Jun 8 at 9:30 AM is canceled");
    expect(await s.book(l, "2027-07-01 09:30")).toBe("booked");
  });
  it("news about a visit waits for opening time, and isn't sent once the visit has begun", async () => {
    const s = await shop(1, "2027-06-07 20:00");
    const [a, b] = [await s.newLead(61), await s.newLead(62)];
    await s.run();
    await s.book(a, "2027-06-08 08:00"); // Opening time is too late to say so.
    await s.book(b, "2027-06-08 11:00");
    await s.runUntil("2027-06-08 12:00");
    expect((await s.arrived()).filter((m) => m.startsWith("visit"))).toEqual(["visit Tue 8 08:00"]);
  });
  it("opting out stops the news too, but not the visit", async () => {
    const s = await shop(1, "2027-06-07 20:00");
    const l = await s.newLead();
    await s.run();
    await s.book(l, "2027-06-08 11:00");
    await s.reply("Great, thanks"); // A reply doesn't stop it.
    expect(await s.nextDue()).not.toBeNull();
    await s.reply("STOP");
    await s.runUntil("2027-06-09 12:00");
    expect(await s.arrived()).toHaveLength(1);
    expect((await s.visits())[0].status).toBe("booked");
  });
  it("an outdated page can't move or cancel the wrong visit", async () => {
    const s = await shop();
    const l = await s.newLead();
    await s.book(l, "2027-06-08 09:30");
    await s.book(l, "2027-06-08 11:00", "2027-06-08 09:30");
    expect(await s.book(l, "2027-06-08 14:00", "2027-06-08 09:30")).toBe("changed");
    expect(await s.cancel(l, "2027-06-08 09:30")).toBe("changed");
    await s.cancel(l, "2027-06-08 11:00");
    expect(await s.book(l, "2027-06-08 14:00", "2027-06-08 11:00")).toBe("changed");
  });
  it("a visit that has begun can't be moved or canceled, but another can be booked", async () => {
    const s = await shop();
    const l = await s.newLead();
    await s.book(l, "2027-06-08 09:30");
    await s.set(ny("2027-06-08 09:30"));
    expect(await s.cancel(l, "2027-06-08 09:30")).toBe("changed");
    expect(await s.book(l, "2027-06-09 09:30", "2027-06-08 09:30")).toBe("changed");
    expect(await s.book(l, "2027-06-09 09:30")).toBe("booked");
    expect((await s.visits()).map((v) => v.status)).toEqual(["done", "booked"]);
  });
  it("a closed lead can't book, and a lead with a visit ahead can't be marked as lost", async () => {
    const s = await shop();
    const l = await s.newLead();
    await s.book(l, "2027-06-08 09:30");
    const lose = () => s.db.from("lead").update({ status: "lost" }).eq("id", l);
    expect((await lose()).error?.message).toBe("visit_booked");
    await s.cancel(l, "2027-06-08 09:30");
    expect((await lose()).error).toBeNull();
    expect(await s.book(l, "2027-06-08 09:30")).toBe("closed");
  });
  it("sends the person who knows the customer, or whoever has the least that day", async () => {
    const s = await shop(3);
    const [a, b, c] = await Promise.all([s.newLead(61), s.newLead(62), s.newLead(63)]);
    await s.db.from("lead").update({ assigned_to: s.team[2].id }).eq("id", c).throwOnError();
    for (const [l, time] of [[a, "08:00"], [b, "09:30"], [c, "11:00"]]) await s.book(l, `2027-06-08 ${time}`);
    expect((await s.visits()).map((v) => s.team.find((t) => t.id === v.team_member_id)!.name)).toEqual(["Ann", "Ben", "Cal"]);
  });
});

it("the demo has three visits ahead, with free times left on most days", async () => {
  const { business } = await owner("demo");
  const { data } = await admin.from("appointment").select().eq("business_id", business.id).not("lead_id", "is", null).throwOnError();
  expect(data.filter((v) => v.status === "booked" && Date.parse(v.starts_at) > Date.now())).toHaveLength(3);
  expect(data.filter((v) => v.status === "done" && Date.parse(v.starts_at) < Date.now())).toHaveLength(3);
  const free = await calendar().freeTimes(business.id);
  expect(new Set(free.map((t) => t.slice(0, 10))).size).toBeGreaterThan(8);
});
