import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const phone = (page: Page) => page.getByRole("region", { name: "Customer’s phone" });
const board = (page: Page) => page.getByRole("region", { name: "Owner’s board" });
const slot = (page: Page, name: string) => board(page).getByRole("region", { name: new RegExp(`^${name} \\d`) });
const card = (page: Page, name: string) => slot(page, name).getByRole("article").filter({ hasText: "Marguerite Dell" });

async function enquire(page: Page) {
  await page.goto("/demo");
  await phone(page).getByRole("button", { name: "Fill in an example" }).click();
  await expect(phone(page).getByRole("button", { name: "Send enquiry" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(phone(page)).toContainText("The next free times are ");
}

for (const width of [360, 1440]) {
  test(`the whole story happens on one ${width}px page, without reloading`, async ({ board: page }) => {
    await page.setViewportSize({ width, height: 900 });
    await enquire(page);
    await expect(card(page, "New")).toBeVisible();
    await page.evaluate(() => { (window as unknown as { kept: boolean }).kept = true; });
    await phone(page).getByRole("link", { name: "open booking page" }).click();
    await phone(page).getByRole("listitem").first().getByRole("button").first().click();
    await phone(page).getByRole("button", { name: "Book this time" }).click();
    await expect(phone(page).getByText("Your visit is booked")).toBeVisible();
    await expect(card(page, "Booked")).toContainText(/Visit, .+ at/);
    await expect(card(page, "New")).toHaveCount(0);
    await expect(board(page).getByRole("region", { name: "What happened" })).toContainText("The customer booked a visit");
    await phone(page).getByRole("link", { name: "Back to messages" }).click();
    const news = phone(page).getByText("your visit from Harrow & Pike Roofing is booked for");
    if (!(await news.waitFor({ timeout: 5000 }).then(() => true, () => false))) { // Closed in Ohio: news about a visit waits for opening hours.
      await expect(board(page)).toContainText(/news about the visit/i);
      await board(page).getByRole("button", { name: "Skip ahead to then" }).click();
    }
    await expect(news).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("skipping ahead brings the follow-up to the phone, and a reply stops the rest", async ({ board: page }) => {
  await enquire(page);
  await board(page).getByRole("button", { name: "Skip ahead to then" }).click();
  await expect(phone(page)).toContainText("Would you like us to come and look?");
  await phone(page).getByLabel("Reply as the customer").fill("Friday please");
  await phone(page).getByRole("button", { name: "Send" }).click();
  await expect(board(page)).toContainText("None planned, because the customer replied.");
  await expect(card(page, "New")).toContainText("Needs a reply");
});

test("the board shows a new enquiry by itself", async ({ board: page, form, request }) => {
  test.slow();
  await page.goto("/demo");
  await request.post("/api/enquiries", { data: { form, submission: crypto.randomUUID(), name: "Marguerite Dell", phone: "6145550190", service: "Leak repair", urgency: "soon", whatsappConsent: true } });
  await expect(card(page, "New")).toBeVisible({ timeout: 15_000 });
});

test("starting over gives a fresh board at the real time", async ({ board: page }) => {
  await enquire(page);
  await board(page).getByRole("button", { name: "Skip ahead to then" }).click();
  await expect(page.getByText("Demo clock:")).toBeVisible();
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(phone(page).getByRole("button", { name: "Fill in an example" })).toBeVisible();
  await expect(page.getByText("Demo clock:")).toHaveCount(0);
  await expect(board(page).getByText("Marguerite Dell")).toHaveCount(0);
  await expect(board(page).getByRole("link", { name: "Dorothy Vance" })).toBeVisible();
});
