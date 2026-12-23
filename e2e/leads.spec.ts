import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const column = (page: Page, name: string) => page.getByRole("region", { name: new RegExp(`^${name}`) });
const card = (page: Page, name: string) => page.getByRole("article").filter({ hasText: name });
async function fill(page: Page, answers: { name: string; phone: string; service?: string; urgency?: string; note?: string; address?: string }) {
  await page.getByLabel("What do you need?").selectOption(answers.service ?? "Leak repair");
  await page.getByLabel(answers.urgency ?? "This week").check();
  if (answers.note) await page.getByLabel("What’s happening?").fill(answers.note);
  if (answers.address) await page.getByLabel("Address of the property").fill(answers.address);
  await page.getByLabel("Your name").fill(answers.name);
  await page.getByLabel("Phone").fill(answers.phone);
}
const submit = (page: Page) => page.getByRole("button", { name: "Send enquiry" }).click();
const thanks = (page: Page) => expect(page.getByRole("heading", { name: "Thanks, we have your enquiry" })).toBeVisible();

test("a customer who asks twice is one lead, with both enquiries in its history", async ({ board: page }) => {
  await page.getByRole("link", { name: "Enquiry form" }).click();
  await fill(page, { name: "Odette Frame", phone: "614-555-0191", note: "Drip in the hall", address: "8 Fennel Ct" });
  await submit(page);
  await thanks(page);
  await page.getByRole("button", { name: "Send another enquiry" }).click();
  await fill(page, { name: "Odette Frame", phone: "+1 (614) 555.0191", urgency: "It’s an emergency", note: "Now it's pouring in", address: "8 Fennel Court" });
  await submit(page);
  await thanks(page);
  await page.getByRole("link", { name: "See it on the lead board" }).click();

  await expect(card(page, "Odette Frame")).toHaveCount(1);
  await expect(column(page, "New").getByRole("article").filter({ hasText: "Odette Frame" })).toContainText(/Emergency[^]*Asked 2 times[^]*No next action/);
  await page.getByRole("link", { name: "Odette Frame" }).click();
  const history = page.getByRole("region", { name: "History" });
  await expect(history).toContainText("Drip in the hall");
  await expect(history).toContainText("Now it's pouring in");
  await expect(history).toContainText("Gave a different address: 8 Fennel Court");
  await history.getByRole("button", { name: "Use this address" }).click();
  await expect(page.getByRole("region", { name: "Customer", exact: true })).toContainText("8 Fennel Court");
});

test("the owner plans, moves and closes a lead, and a later enquiry starts a new one", async ({ board: page, form }) => {
  await page.getByRole("link", { name: "Hector Ruiz" }).click();
  await page.getByLabel("What happens next").fill("Call about the report");
  await page.getByRole("button", { name: "Save next action" }).click();
  await expect(page.getByText("Due tomorrow.")).toBeVisible();
  await page.getByLabel("Assigned to").selectOption("Inez Moreno");
  await page.getByRole("button", { name: "Contacted" }).click();
  await expect(page.getByRole("button", { name: "Contacted" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Lead board" }).click();
  await expect(column(page, "Contacted").getByRole("article").filter({ hasText: "Hector Ruiz" })).toContainText(/Call about the report, tomorrow[^]*Inez Moreno/);

  await page.getByRole("link", { name: "Hector Ruiz" }).click();
  await page.getByRole("button", { name: "Lost" }).click();
  await expect(page.getByText("Moved from Contacted to Lost")).toBeVisible();
  const closed = page.url();
  await page.goto(`/enquire/${form}`);
  await fill(page, { name: "Hector Ruiz", phone: "6145550158" });
  await submit(page);
  await thanks(page);
  await page.goto(closed);
  await expect(page.getByRole("region", { name: "Customer", exact: true })).toContainText("Leak repair, new");
  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(page.getByText("This customer already has another open lead. Close that one first.")).toBeVisible();
});

test("mistakes are named, and the answers stay", async ({ board: page, form }) => {
  await page.goto(`/enquire/${form}`);
  await page.getByLabel("Your name").fill("Odette Frame");
  await page.getByLabel("Phone").fill("555-0191");
  await page.getByLabel("Yes, by email").check();
  await submit(page);
  for (const text of ["Choose a service.", "Choose how soon you need us.", "Enter a 10-digit US phone number.", "Check the marked answers."]) await expect(page.getByText(text)).toBeVisible();
  await expect(page.getByLabel("What do you need?")).toBeFocused();
  await expect(page.getByLabel("Your name")).toHaveValue("Odette Frame");
});

test("a lost connection keeps the answers, and trying again doesn't create a second enquiry", async ({ board: page, form }) => {
  await page.goto(`/enquire/${form}`);
  await fill(page, { name: "Odette Frame", phone: "6145550191" });
  // The enquiry arrives, but the answer is lost on the way back.
  await page.route("**/api/enquiries", async (route) => { await route.fetch(); await route.abort(); }, { times: 1 });
  await submit(page);
  await expect(page.getByText("We couldn't reach the server. Your answers are still here.")).toBeVisible();
  await expect(page.getByLabel("Your name")).toHaveValue("Odette Frame");
  await submit(page);
  await thanks(page);
  await page.goto("/pipeline");
  await expect(card(page, "Odette Frame")).toContainText("Asked just now");
});

test("the board filters by what needs planning", async ({ board: page }) => {
  await page.getByRole("link", { name: "No next action 4" }).click();
  await expect(page.getByRole("article")).toHaveCount(4);
  await page.getByRole("link", { name: "Overdue 2" }).click();
  await expect(page.getByRole("article")).toHaveCount(2);
  await page.getByRole("link", { name: "Closed 56" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(56);
});

test("strangers can use the form but not see the leads", async ({ board: page, form, browser }) => {
  await page.getByRole("link", { name: "Hector Ruiz" }).click();
  await page.waitForURL("**/leads/*"); // The card on the board has the same heading, so a heading proves nothing.
  const stranger = await (await browser.newContext()).newPage();
  expect((await stranger.goto(page.url()))!.status()).toBe(404);
  await expect(stranger.getByText("Hector")).toHaveCount(0);
  await stranger.goto("/pipeline");
  await expect(stranger.getByRole("button", { name: "Try the demo" }).first()).toBeVisible();
  await stranger.goto(`/enquire/${form}`);
  await expect(stranger.getByRole("button", { name: "Fill in an example" })).toHaveCount(0);
  await expect(stranger.getByRole("button", { name: "Send enquiry" })).toBeVisible();
});

test.describe("the endpoint", () => {
  const enquiry = (form: string, change: object = {}) => ({ form, submission: randomUUID(), name: "Odette Frame", phone: "6145550191", service: "Leak repair", urgency: "soon", ...change });

  test("turns ten enquiries sent at once into one lead, and tells strangers nothing about it", async ({ board: page, form, request }) => {
    const replies = await Promise.all(Array.from({ length: 10 }, () => request.post("/api/enquiries", { data: enquiry(form) })));
    for (const r of replies) { expect(r.status()).toBe(200); expect(await r.json()).toEqual({ received: true }); }
    await page.reload();
    await expect(card(page, "Odette Frame")).toHaveCount(1);
    await expect(card(page, "Odette Frame")).toContainText("Asked 10 times");
  });
  test("takes leads from the AI receptionist only with its key", async ({ board: page, form, request }) => {
    const post = (key: string) => request.post("/api/enquiries", { data: enquiry(form), headers: { Authorization: `Bearer ${key}` } });
    expect((await post("wrong")).status()).toBe(401);
    const accepted = await post("test-receptionist-key-000000000000");
    const { outcome, lead } = await accepted.json();
    expect(outcome).toBe("created");
    await page.goto(`/leads/${lead}`);
    await expect(page.getByText("Enquiry from the AI receptionist: Leak repair, this week")).toBeVisible();
  });
  test("refuses what it can't use", async ({ form, request }) => {
    const status = async (data: unknown) => (await request.post("/api/enquiries", { data })).status();
    expect(await status(enquiry(randomUUID()))).toBe(404);
    expect(await status(enquiry(form, { service: "Free money" }))).toBe(400);
    expect(await status(enquiry(form, { leaveEmpty: "http://spam.example.com" }))).toBe(400);
    expect(await status(enquiry(form, { note: "x".repeat(30_000) }))).toBe(413);
    expect(await status("not json")).toBe(400);
  });
  test("can be used from the company's own website", async ({ request }) => {
    const r = await request.fetch("/api/enquiries", { method: "OPTIONS" });
    expect([r.status(), r.headers()["access-control-allow-origin"]]).toEqual([204, "*"]);
  });
});

for (const width of [360, 768, 1440]) {
  test(`every page fits a ${width}px screen`, async ({ board: page, form }) => {
    await page.setViewportSize({ width, height: 800 });
    const lead = await page.getByRole("link", { name: "Priscilla Yoon" }).getAttribute("href");
    await page.goto(lead!);
    const visit = await page.getByRole("link", { name: "Book a visit for the customer" }).getAttribute("href");
    for (const path of [visit!, "/", "/demo", "/pipeline", "/pipeline?show=closed", lead!, `/enquire/${form}`]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(width);
    }
  });
}
