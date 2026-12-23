import type { Page } from "@playwright/test";
import { admin, expect, test } from "./fixtures";

const phone = (page: Page) => page.getByRole("region", { name: /Customer’s (phone|mailbox)/ });
const times = (page: Page) => page.getByRole("region", { name: /Free times|Choose a new time/ });
const booked = (page: Page) => page.getByRole("region", { name: "Booked visit" });
/** Chooses the first time on a day, counted from 0, and returns it as "Thu, Dec 24 at 8:00 AM". */
async function choose(page: Page, day: number) {
  const row = times(page).getByRole("listitem").nth(day);
  const time = row.getByRole("button").first();
  const label = `${await row.getByRole("heading").innerText()} at ${await time.innerText()}`;
  await time.click();
  return label;
}

test("from enquiry to booked visit: the customer chooses a time, and the owner's board shows it", async ({ board: page }) => {
  await page.getByRole("link", { name: "Enquiry form" }).click();
  await page.getByRole("button", { name: "Fill in an example" }).click();
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await page.getByRole("link", { name: "See it on the lead board" }).click();
  await page.getByRole("link", { name: "Marguerite Dell" }).click();
  await expect(phone(page)).toContainText("The next free times are ");
  await phone(page).getByRole("link", { name: "open booking page" }).click();
  await expect(page.getByRole("heading", { name: "Choose a time for your visit" })).toBeVisible();
  const label = await choose(page, 1);
  await page.getByRole("button", { name: "Book this time" }).click();
  await expect(page.getByRole("heading", { name: "Your visit is booked" })).toBeVisible();
  await expect(booked(page)).toContainText(label);

  await page.getByRole("link", { name: "Back to the lead" }).click();
  await expect(page.getByRole("region", { name: "Visit" })).toContainText(label);
  await expect(page.getByRole("region", { name: "History" })).toContainText(`The customer booked a visit: ${label}`);
  await expect(page.getByRole("button", { name: "Booked" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Lead board" }).click();
  const card = page.getByRole("region", { name: /^Booked/ }).getByRole("article").filter({ hasText: "Marguerite Dell" });
  await expect(card).toContainText(/Visit, .+ at \d+:\d\d (AM|PM)/);
});

test("the owner books for a customer, moves the visit and cancels it", async ({ board: page }) => {
  await page.getByRole("link", { name: "Hector Ruiz" }).click();
  await page.getByRole("link", { name: "Book a visit for the customer" }).click();
  await expect(page.getByRole("heading", { name: "Visit for Hector Ruiz" })).toBeVisible();
  const first = await choose(page, 1);
  await page.getByRole("button", { name: "Book this time" }).click();
  await expect(booked(page)).toContainText(first);
  await expect(page.getByRole("status")).toHaveText("Done. The visit is booked.");

  await page.getByRole("button", { name: "Change the time" }).click();
  const second = await choose(page, 2);
  await page.getByRole("button", { name: "Move the visit" }).click();
  await expect(booked(page)).toContainText(second);
  await page.getByRole("link", { name: "Back to the lead" }).click();
  await expect(page.getByRole("region", { name: "History" })).toContainText(`You moved the visit to ${second}`);
  await page.getByRole("button", { name: "Lost" }).click();
  await expect(page.getByText("Cancel the visit first, so that the customer knows.")).toBeVisible();

  await page.getByRole("link", { name: "Change or cancel the visit" }).click();
  await page.getByRole("button", { name: "Cancel the visit" }).click();
  await page.getByRole("button", { name: "Keep it" }).click();
  await expect(booked(page)).toContainText(second);
  await page.getByRole("button", { name: "Cancel the visit" }).click();
  await page.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(page.getByRole("status")).toHaveText("The visit is canceled.");
  await expect(booked(page)).toHaveCount(0);
  await page.getByRole("link", { name: "Back to the lead" }).click();
  await expect(page.getByText("No next action. Add one so this lead isn’t forgotten.")).toBeVisible();
});

test("a time that was taken in the meantime is refused and leaves the list", async ({ board: page, form }) => {
  await page.getByRole("link", { name: "Hector Ruiz" }).click();
  await page.getByRole("link", { name: "Book a visit for the customer" }).click();
  await choose(page, 1);
  const { data: b } = await admin.from("business").select("id, team_member(id)").eq("form_id", form).single().throwOnError();
  const { data: free } = await admin.rpc("free_times", { p_business: b.id }).throwOnError();
  // Everyone gets a job at every free time of the first three days, just before the customer decides.
  const days = [...new Set((free as { starts_at: string }[]).map((f) => f.starts_at.slice(0, 10)))].slice(0, 3);
  const rows = (free as { starts_at: string; free: string[] }[]).filter((f) => days.includes(f.starts_at.slice(0, 10))).flatMap((f) => f.free.map((id) => ({ business_id: b.id, team_member_id: id, label: "Roof job", starts_at: f.starts_at, ends_at: new Date(Date.parse(f.starts_at) + 5_400_000).toISOString() })));
  await admin.from("appointment").insert(rows).throwOnError();
  await page.getByRole("button", { name: "Book this time" }).click();
  await expect(page.getByText("Someone just took that time. Choose another one.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Book this time" })).toHaveCount(0);
  await choose(page, 0);
  await page.getByRole("button", { name: "Book this time" }).click();
  await expect(booked(page)).toBeVisible();
});

test("a customer with the link sees only their own visit, and a wrong link shows nothing", async ({ board: page, browser }) => {
  await page.getByRole("link", { name: "Curtis Boyle" }).click();
  const link = (await page.getByRole("link", { name: "Change or cancel the visit" }).getAttribute("href"))!;
  const customer = await (await browser.newContext()).newPage();
  await customer.goto(link); // Even with "by=owner" in it.
  await expect(customer.getByRole("heading", { name: "Your visit is booked" })).toBeVisible();
  for (const secret of ["Curtis", "555-0166", "Larkhill", "Back to the lead"]) await expect(customer.getByText(secret)).toHaveCount(0);
  await customer.getByRole("button", { name: "Cancel the visit" }).click();
  await customer.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(customer.getByRole("heading", { name: "Choose a time for your visit" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("region", { name: "History" })).toContainText("The customer canceled the visit on");
  expect((await customer.goto("/visit/00000000-0000-4000-8000-000000000000"))!.status()).toBe(404);
});
