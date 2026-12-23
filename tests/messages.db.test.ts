import { afterAll, describe, expect, it } from "vitest";
import { sendDue } from "@/lib/send-due";
import { fakeClock, ny, PHONE } from "./clock";
import { admin, cleanUp } from "./helpers";

// Step 2's "Done when": tests with a fake clock cover every stop rule.
afterAll(cleanUp);
type Clock = Awaited<ReturnType<typeof fakeClock>>;

describe("the schedule", () => {
  it.each([
    ["on a weekday", "2027-06-07 10:00", ["instant Mon 7 10:00", "follow_up_1 Mon 7 11:00", "follow_up_2 Tue 8 10:00", "follow_up_3 Thu 10 10:00"]],
    ["in the middle of the night: only the first reply is sent then", "2027-06-08 02:30", ["instant Tue 8 02:30", "follow_up_1 Tue 8 08:00", "follow_up_2 Wed 9 08:00", "follow_up_3 Fri 11 08:00"]],
    ["on a Tuesday evening, as shown on the landing page", "2027-06-08 20:40", ["instant Tue 8 20:40", "follow_up_1 Wed 9 08:00", "follow_up_2 Thu 10 08:00", "follow_up_3 Sat 12 09:00"]],
    ["on Friday evening: Saturday opens at nine and Sunday is closed", "2027-06-11 18:00", ["instant Fri 11 18:00", "follow_up_1 Sat 12 09:00", "follow_up_2 Mon 14 08:00", "follow_up_3 Tue 15 08:00"]],
    ["on Saturday afternoon: never two follow-ups on one day", "2027-06-12 14:00", ["instant Sat 12 14:00", "follow_up_1 Mon 14 08:00", "follow_up_2 Tue 15 08:00", "follow_up_3 Wed 16 08:00"]],
    ["just before the clocks go forward", "2027-03-13 12:30", ["instant Sat 13 12:30", "follow_up_1 Mon 15 08:00", "follow_up_2 Tue 16 08:00", "follow_up_3 Wed 17 08:00"]],
  ])("for an enquiry %s", async (_, start, expected) => {
    const clock = await fakeClock(start);
    await clock.enquire();
    await clock.run();
    await clock.runUntil("2027-07-20 12:00");
    expect(await clock.arrived()).toEqual(expected);
  });
  it("sends nothing a minute early", async () => {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire();
    await clock.run();
    await clock.set(ny("2027-06-07 10:58"));
    await clock.run();
    expect(await clock.arrived()).toHaveLength(1);
  });
  it("waits for opening time if the sender was down when a follow-up was due", async () => {
    const clock = await fakeClock("2027-06-07 15:00");
    await clock.enquire();
    await clock.run();
    await clock.set(ny("2027-06-07 21:00"));
    await clock.run();
    expect(await clock.arrived()).toEqual(["instant Mon 7 15:00"]);
    await clock.runUntil("2027-06-08 12:00");
    expect(await clock.arrived()).toEqual(["instant Mon 7 15:00", "follow_up_1 Tue 8 08:00"]);
  });
});

describe("agreement", () => {
  it("is needed for any message", async () => {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire({ p_whatsapp_consent: false, p_email: "ada@example.com" });
    await clock.runUntil("2027-06-20 12:00");
    expect(await clock.messages()).toEqual([]);
  });
  it("decides the channel: WhatsApp first, then email", async () => {
    for (const [consent, channel] of [[{ p_whatsapp_consent: true, p_email_consent: true }, "whatsapp"], [{ p_whatsapp_consent: false, p_email_consent: true }, "email"]] as const) {
      const clock = await fakeClock("2027-06-07 10:00");
      await clock.enquire({ p_email: "ada@example.com", ...consent });
      await clock.run();
      expect((await clock.messages())[0]).toMatchObject({ channel, delivery_status: "sent" });
    }
  });
});

// Each rule: what happens, and the reason that's recorded. "extra" is an answer that the rule itself causes.
const setStatus = (status: string) => async (c: Clock) => { await c.db.from("lead").update({ status }).eq("id", (await c.lead()).id).throwOnError(); };
const rules: [string, (c: Clock) => Promise<unknown>, string][] = [
  ["the customer replies", (c) => c.reply("Thursday works for me"), "replied"],
  ["the customer sends the form again", (c) => c.enquire({ p_note: "Any news?" }), "asked_again"],
  ["a visit is booked", setStatus("booked"), "booked"],
  ["a quote is sent", setStatus("quoted"), "booked"],
  ["the lead is won", setStatus("won"), "closed"],
  ["the lead is lost", setStatus("lost"), "closed"],
  ["the customer sends STOP", (c) => c.reply(" Stop. "), "opted_out"],
  ["the customer asks for no messages by phone", async (c) => c.db.rpc("opt_out_customer", { p_lead: (await c.lead()).id }).throwOnError(), "opted_out"],
  ["the owner stops the messages", async (c) => c.db.rpc("stop_messages", { p_lead: (await c.lead()).id }).throwOnError(), "owner"],
];
describe.each(rules)("follow-ups stop when %s", (_, act, reason) => {
  it.each([
    ["before the first reply has gone out", null, 0],
    ["before the first follow-up", "2027-06-07 10:30", 1],
    ["before the second", "2027-06-07 15:00", 2],
    ["before the third", "2027-06-09 12:00", 3],
  ])("%s", async (_, until, sentBefore) => {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire();
    if (until) { await clock.run(); await clock.runUntil(until); }
    expect(await clock.arrived()).toHaveLength(sentBefore);
    await act(clock);
    await clock.runUntil("2027-06-20 12:00");
    const after = (await clock.arrived()).slice(sentBefore).map((a) => a.split(" ")[0]);
    // The one answer to a second enquiry is not a follow-up. It's held back if another message went out that day.
    expect(after).toEqual(reason === "asked_again" && [0, 3].includes(sentBefore) ? ["ack"] : []);
    expect((await clock.lead()).follow_ups_stopped).toBe(reason);
    expect((await clock.messages()).filter((m) => m.step !== "ack").at(-1)).toMatchObject({ delivery_status: "stopped", stop_reason: reason });
  });
});

describe("other stop rules", () => {
  it("moving a lead to Contacted doesn't stop follow-ups, because no visit is booked yet", async () => {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire();
    await clock.run();
    await setStatus("contacted")(clock);
    await clock.runUntil("2027-06-20 12:00");
    expect(await clock.arrived()).toHaveLength(4);
  });
  it("checks agreement again at the moment of sending", async () => {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire();
    await clock.run();
    await admin.from("customer").update({ whatsapp_consent: false }).eq("business_id", clock.business.id).throwOnError();
    await clock.runUntil("2027-06-20 12:00");
    expect(await clock.arrived()).toHaveLength(1);
    expect((await clock.messages()).at(-1)).toMatchObject({ delivery_status: "stopped", stop_reason: "no_consent" });
  });
  it("a reply at the moment of sending still stops everything after it", async () => {
    const outcomes = new Set<number>();
    for (let round = 0; round < 12; round++) {
      const clock = await fakeClock("2027-06-07 10:00");
      await clock.enquire();
      await clock.run();
      await clock.set(ny("2027-06-07 11:01"));
      // Give each side a head start in turn, so that both orders happen.
      const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
      await Promise.all([wait(round % 3 === 1 ? 5 : 0).then(clock.run), wait(round % 3 === 2 ? 5 : 0).then(() => clock.reply("Call me tomorrow"))]);
      const sent = (await clock.arrived()).length;
      outcomes.add(sent);
      await clock.runUntil("2027-06-20 12:00");
      expect(await clock.arrived()).toHaveLength(sent);
    }
    expect(outcomes).toEqual(new Set([1, 2])); // Sometimes the reply won, and sometimes the message.
  });
});

describe("opting out", () => {
  it("understands the usual words, and treats a sentence as a reply", async () => {
    for (const [body, outcome] of [["STOP", "opted_out"], ["unsubscribe", "opted_out"], ["Stop all!", "opted_out"], ["Stop by on Tuesday", "saved"], ["Can we cancel Friday?", "saved"]]) {
      const clock = await fakeClock("2027-06-07 10:00");
      await clock.enquire();
      expect(await clock.reply(body), body).toBe(outcome);
    }
  });
  it("can't be undone by a form, only by a message from the customer", async () => {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire();
    await clock.run();
    await clock.reply("STOP");
    await setStatus("lost")(clock);
    await clock.enquire({ p_email: "ada@example.com", p_email_consent: true });
    await clock.runUntil("2027-06-20 12:00");
    expect(await clock.arrived()).toHaveLength(1);
    expect((await clock.lead()).customer).toMatchObject({ whatsapp_consent: false, email_consent: false });
    expect(await clock.reply("START")).toBe("opted_in");
    expect((await clock.lead()).customer).toMatchObject({ whatsapp_consent: true, email_consent: false, opted_out_at: null });
  });
});

describe("replies", () => {
  it("are saved once, and tell the owner to answer", async () => {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire();
    expect([await clock.reply("Hello?", PHONE, "whatsapp", "wamid.1"), await clock.reply("Hello?", PHONE, "whatsapp", "wamid.1")]).toEqual(["saved", "already_received"]);
    const lead = await clock.lead();
    expect(lead.needs_reply_since).not.toBeNull();
    await clock.db.rpc("mark_answered", { p_lead: lead.id }).throwOnError();
    expect((await clock.lead()).needs_reply_since).toBeNull();
  });
  it("to a closed lead aren't lost, and strangers are ignored", async () => {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire();
    await setStatus("lost")(clock);
    expect(await clock.reply("I changed my mind")).toBe("saved");
    expect((await clock.lead()).needs_reply_since).not.toBeNull();
    expect(await clock.reply("Hi", "+16145550188")).toBe("unknown_sender");
  });
});

describe("sending once", () => {
  it("holds when ten senders run at the same moment", async () => {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire();
    await Promise.all(Array.from({ length: 10 }, clock.run));
    await clock.set(ny("2027-06-07 11:01"));
    await Promise.all(Array.from({ length: 10 }, clock.run));
    expect(await clock.arrived()).toEqual(["instant Mon 7 10:00", "follow_up_1 Mon 7 11:01"]);
    expect((await clock.messages()).map((m) => m.attempts)).toEqual([1, 1, 0]);
  });
  it("holds when the connection is lost after sending: nothing is sent again by itself", async () => {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire();
    let calls = 0;
    const lost = { send: async () => { calls++; throw new Error("socket hang up"); } };
    await sendDue(clock.business.id, lost);
    for (let i = 0; i < 3; i++) await sendDue(clock.business.id, lost);
    expect(calls).toBe(1);
    expect((await clock.messages())[0]).toMatchObject({ delivery_status: "failed", failure: expect.stringContaining("We don't know if this arrived") });
  });
  it("holds when the server stops in the middle of sending", async () => {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire();
    const claim = () => admin.rpc("claim_due_messages", { p_business: clock.business.id }).throwOnError();
    const { data: [claimed] } = await claim(); // And then nothing: the server is gone.
    expect((await claim()).data).toEqual([]);
    await admin.from("message").update({ claimed_until: new Date(Date.now() - 1000).toISOString() }).eq("id", claimed.id).throwOnError();
    expect((await claim()).data).toEqual([]);
    expect((await clock.messages())[0].delivery_status).toBe("failed");
    // It turns out that it did arrive.
    await admin.rpc("finish_message", { p_id: claimed.id, p_sent: true, p_external_id: "late" }).throwOnError();
    expect((await clock.messages()).map((m) => m.delivery_status)).toEqual(["sent", "scheduled"]);
  });
  it("allows one automatic answer a day, however often the form is sent", async () => {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire();
    await clock.run();
    for (let i = 0; i < 5; i++) await clock.enquire({ p_note: `Again ${i}` });
    await clock.run();
    expect(await clock.arrived()).toHaveLength(1);
    await clock.set(ny("2027-06-08 22:00"));
    for (let i = 0; i < 5; i++) await clock.enquire({ p_note: `Next day ${i}` });
    await clock.runUntil("2027-06-20 12:00");
    expect(await clock.arrived()).toEqual(["instant Mon 7 10:00", "ack Wed 9 08:00"]);
  });
});

describe("failed messages", () => {
  const retry = async (clock: Clock) => (await clock.db.rpc("retry_message", { p_message: (await clock.messages()).find((m) => m.delivery_status === "failed")!.id }).throwOnError()).data;

  it("are recorded, pause the follow-ups, and continue after one retry", async () => {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire({ p_phone: "+16145550198" }); // The simulator fails this number once.
    await clock.run();
    await clock.runUntil("2027-06-08 12:00");
    expect(await clock.arrived()).toEqual([]);
    expect(await clock.messages()).toMatchObject([{ delivery_status: "failed", failure: "WhatsApp didn't answer.", attempts: 1 }]);
    const [id] = (await clock.messages()).map((m) => m.id);
    const tries = await Promise.all([1, 2, 3].map(() => clock.db.rpc("retry_message", { p_message: id }).throwOnError()));
    expect(tries.filter((t) => t.data)).toHaveLength(1);
    await clock.run();
    await clock.runUntil("2027-06-30 12:00");
    expect(await clock.arrived()).toEqual(["instant Tue 8 12:00", "follow_up_1 Tue 8 13:00", "follow_up_2 Wed 9 08:00", "follow_up_3 Thu 10 10:00"]);
  });
  it("that did arrive aren't delivered twice by a retry, if the provider recognizes the key", async () => {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire();
    const { simulator } = await import("@/lib/messaging/simulator");
    await sendDue(clock.business.id, { send: async (m) => { await simulator.send(m); throw new Error("The answer was lost"); } });
    expect(await retry(clock)).toBe(true);
    await clock.run();
    expect(await clock.arrived()).toEqual(["instant Mon 7 10:00"]);
    expect((await clock.messages())[0].delivery_status).toBe("sent");
  });
  it("can't be retried once the reason to send has gone, or by another owner", async () => {
    const [clock, other] = await Promise.all([fakeClock("2027-06-07 10:00"), fakeClock("2027-06-07 10:00")]);
    await clock.enquire({ p_phone: "+16145550199" });
    await clock.run();
    const [message] = await clock.messages();
    expect((await other.db.rpc("retry_message", { p_message: message.id })).error?.message).toBe("not_found");
    await clock.reply("I'm here", "+16145550199");
    expect(await retry(clock)).toBe(false);
  });
});

it("never puts a link or anything odd from a name into a message", async () => {
  for (const [name, greeting] of [["Zoë Quill", "Hi Zoë, "], ["O’Neil", "Hi O’Neil, "], ["evil.example.com", "Hello, "], ["http://x.co free", "Hello, "], ["FREE-MONEY-CLICK-NOW-OR-LOSE-YOUR-ROOF", "Hello, "]]) {
    const clock = await fakeClock("2027-06-07 10:00");
    await clock.enquire({ p_name: name });
    expect((await clock.messages())[0].body.startsWith(greeting), name).toBe(true);
  }
});

describe("the demo clock", () => {
  it("moves to the next message, for the visitor's own demo only", async () => {
    const [clock, other] = await Promise.all([fakeClock("2027-06-07 10:00"), fakeClock("2027-06-07 10:00")]);
    await admin.from("business").update({ clock_ahead: "0" }).in("id", [clock.business.id, other.business.id]).throwOnError();
    await clock.enquire();
    await clock.run();
    const { id } = await clock.lead();
    expect((await other.db.rpc("skip_ahead", { p_lead: id })).error?.message).toBe("not_found");
    expect((await clock.db.rpc("skip_ahead", { p_lead: id }).throwOnError()).data).toBe(true);
    await clock.run();
    expect((await clock.arrived()).map((a) => a.split(" ")[0])).toEqual(["instant", "follow_up_1"]);
    expect((await clock.db.from("business").update({ clock_ahead: "1 day" }).eq("id", clock.business.id)).error?.code).toBe("42501");
  });
});
