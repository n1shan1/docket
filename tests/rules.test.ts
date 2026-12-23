import { describe, expect, it } from "vitest";
import { enquirySchema, fieldErrors } from "@/lib/enquiry";
import { checkSettings } from "@/lib/settings";
import { ago, formatDay, todayIn } from "@/lib/words";

const good = { form: "7b1f3c1e-2f64-4a0a-9a34-0d6f6f2f7a11", submission: "0f6d2a52-93d2-4a4c-8c4b-0a3cf2f6a9d1", name: " Ada Quill ", phone: "(614) 555-0181", service: "Leak repair", urgency: "soon" };

describe("the enquiry", () => {
  it("reads every common way to write a US phone number as the same number", () => {
    for (const phone of ["6145550181", "614-555-0181", "(614) 555 0181", "+1 614.555.0181", "1-614-555-0181"]) expect(enquirySchema.parse({ ...good, phone }).phone).toBe("+16145550181");
  });
  it("treats empty optional answers as missing, and tidies the rest", () => {
    expect(enquirySchema.parse({ ...good, email: " ", address: "", note: "" })).toMatchObject({ name: "Ada Quill", email: undefined, address: undefined, note: undefined, emailConsent: false });
    expect(enquirySchema.parse({ ...good, email: " Ada@Example.com " }).email).toBe("ada@example.com");
  });
  it("names each answer that needs fixing", () => {
    const errors = (change: object) => fieldErrors(enquirySchema.safeParse({ ...good, ...change }).error!);
    expect(Object.keys(errors({ name: " ", phone: "555-0181", service: undefined, urgency: undefined, email: "ada@" }))).toEqual(["name", "phone", "email", "service", "urgency"]);
    expect(errors({ emailConsent: true })).toEqual({ email: "Enter your email so we can reply there." });
    expect(errors({ note: "x".repeat(2001) })).toHaveProperty("note");
  });
});

it("works out days where the business is, not where the server is", () => {
  const lateEvening = new Date("2026-12-24T03:30:00Z"); // Still Dec 23 in New York.
  expect(todayIn("America/New_York", lateEvening)).toBe("2026-12-23");
  expect(["2026-12-22", "2026-12-23", "2026-12-24", "2027-01-02"].map((d) => formatDay(d, "2026-12-23"))).toEqual(["yesterday", "today", "tomorrow", "Jan 2"]);
  expect([0, 24, 60 * 5, 60 * 72].map((m) => ago(new Date(0).toISOString(), new Date(m * 60_000)))).toEqual(["just now", "24 min ago", "5 h ago", "3 days ago"]);
});

it("refuses to start with missing or unsafe settings", () => {
  const env = { SUPABASE_URL: "x", SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", CLIENT_IP_HEADER: "x-real-ip" };
  expect(checkSettings(env)).toEqual({ problems: [], warnings: [] });
  expect(checkSettings({}).problems).toHaveLength(3);
  for (const bad of [{ SUPABASE_PUBLISHABLE_KEY: "sb_secret_y" }, { RECEPTIONIST_KEY: "short" }, { ENQUIRY_LIMIT: "ten" }, { MESSAGE_TIMER: "off" }, { VERCEL: "1" }, { CONTACT_URL: "me@example.com" }]) expect(checkSettings({ ...env, ...bad }).problems).toHaveLength(1);
  expect(checkSettings({ ...env, VERCEL: "1", CRON_KEY: "x".repeat(24), CLIENT_IP_HEADER: "", CONTACT_URL: "https://example.com", NODE_ENV: "production" })).toEqual({ problems: [], warnings: [] });
});
