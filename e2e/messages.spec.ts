import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const phone = (page: Page) => page.getByRole("region", { name: /Customer’s (phone|mailbox)/ });
const auto = (page: Page) => page.getByRole("region", { name: "Automatic messages" });

test("a new customer gets a reply at once, then follow-ups until they answer", async ({ board: page }) => {
  await page.getByRole("link", { name: "Enquiry form" }).click();
  await page.getByRole("button", { name: "Fill in an example" }).click();
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await page.getByRole("link", { name: "See it on the lead board" }).click();
  await page.getByRole("link", { name: "Marguerite Dell" }).click();
  await expect(phone(page)).toContainText("Hi Marguerite, this is Harrow & Pike Roofing. We have your enquiry about storm damage repair");
  await expect(auto(page)).toContainText("Next: first follow-up by WhatsApp");

  await auto(page).getByRole("button", { name: "Skip ahead to then" }).click();
  await expect(phone(page)).toContainText("Would you like us to come and look?");
  await expect(page.getByText("Demo clock:")).toBeVisible();
  await expect(auto(page)).toContainText("Next: second follow-up by WhatsApp");

  await phone(page).getByLabel("Reply as the customer").fill("Thursday morning works");
  await phone(page).getByRole("button", { name: "Send" }).click();
  await expect(auto(page)).toContainText("None planned, because the customer replied.");
  await expect(page.getByText("is waiting for an answer.")).toBeVisible();
  await expect(phone(page).getByLabel("Reply as the customer")).toHaveValue("");
  await page.getByRole("link", { name: "Lead board" }).click();
  await page.getByRole("link", { name: "Needs a reply 2" }).click();
  await expect(page.getByRole("article")).toHaveCount(2);
  await page.getByRole("link", { name: "Marguerite Dell" }).click();
  await page.getByRole("button", { name: "Mark as answered" }).click();
  await expect(page.getByText("is waiting for an answer.")).toHaveCount(0);
});

test("STOP ends all messages", async ({ board: page }) => {
  await page.getByRole("link", { name: "Dorothy Vance" }).click();
  await phone(page).getByLabel("Reply as the customer").fill("STOP");
  await phone(page).getByRole("button", { name: "Send" }).click();
  await expect(auto(page)).toContainText("None planned, because the customer asked for no messages.");
  await expect(page.getByRole("region", { name: "Customer", exact: true })).toContainText("Asked for no messages. Call instead.");
});

test("a failed message is shown, and trying again sends it", async ({ board: page }) => {
  await page.getByRole("link", { name: "Message failed 1" }).click();
  await page.getByRole("link", { name: "Andre Whitlock" }).click();
  await expect(auto(page)).toContainText("First reply failed. The email server didn't answer.");
  await auto(page).getByRole("button", { name: "Try again" }).click();
  await expect(phone(page)).toContainText("Hi Andre, this is Harrow & Pike Roofing.");
  await expect(auto(page)).toContainText("Next: first follow-up by email");
  await expect(page.getByRole("region", { name: "History" })).toContainText("First reply failed. The email server didn't answer.");
});

test("booking a visit stops the follow-ups", async ({ board: page }) => {
  await page.getByRole("link", { name: "Hector Ruiz" }).click();
  await expect(auto(page)).toContainText("Next:");
  await page.getByRole("button", { name: "Booked" }).click();
  await expect(auto(page)).toContainText("None planned, because a visit is booked.");
});

test("a closed lead comes back to the board when the customer writes again", async ({ board: page }) => {
  await page.getByRole("link", { name: "Hector Ruiz" }).click();
  await page.getByRole("button", { name: "Lost" }).click();
  await expect(auto(page)).toContainText("because the lead is closed");
  await phone(page).getByLabel("Reply as the customer").fill("I changed my mind");
  await phone(page).getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("is waiting for an answer.")).toBeVisible();
  await page.goto("/pipeline?show=waiting");
  await expect(page.getByRole("region", { name: "Closed, but the customer wrote again" })).toContainText("Hector Ruiz");
});

test("a customer who agreed to nothing gets nothing", async ({ board: page, form, request }) => {
  await request.post("/api/enquiries", { data: { form, submission: randomUUID(), name: "Odette Frame", phone: "6145550191", service: "Leak repair", urgency: "soon" } });
  await page.reload();
  await page.getByRole("link", { name: "Odette Frame" }).click();
  await expect(auto(page)).toContainText("None planned, because the customer hasn’t agreed to messages.");
  await expect(phone(page)).toContainText("Nothing has arrived.");
});

test("the scheduler's address needs its key", async ({ request }) => {
  expect((await request.get("/api/messages/run")).status()).toBe(401);
  const run = await request.get("/api/messages/run", { headers: { Authorization: "Bearer test-cron-key-00000000000000000000" } });
  expect(run.status()).toBe(200);
  expect(await run.json()).toEqual({ sent: expect.any(Number), failed: expect.any(Number) });
});
