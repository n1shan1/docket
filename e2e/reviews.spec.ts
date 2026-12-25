import type { Page } from "@playwright/test";
import { admin, expect, test } from "./fixtures";

const phone = (page: Page) => page.getByRole("region", { name: "Customer’s phone" });
const show = (page: Page, view: string) => page.getByRole("navigation", { name: "Show" }).getByRole("link", { name: new RegExp(`^${view} \\d+$`) });
const count = async (page: Page, view: string) => Number((await show(page, view).innerText()).match(/\d+$/)![0]);
async function requests(form: string) {
  const { data } = await admin.from("review_request").select("token, skipped, opened_at, lead!inner(id, service, customer(name)), business!inner(form_id)").eq("business.form_id", form).throwOnError();
  return data as unknown as { token: string; skipped: string | null; opened_at: string | null; lead: { id: string; service: string; customer: { name: string } } }[];
}

for (const width of [360, 1440]) {
  test(`from a booked visit to an opened review request, on one ${width}px page`, async ({ board: page }) => {
    await page.setViewportSize({ width, height: 900 });
    const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.goto("/demo");
    await phone(page).getByRole("button", { name: "Fill in an example" }).click();
    await phone(page).getByRole("button", { name: "Send enquiry" }).click();
    await phone(page).getByRole("link", { name: "open booking page" }).click();
    await phone(page).getByRole("listitem").nth(1).getByRole("button").first().click();
    await phone(page).getByRole("button", { name: "Book this time" }).click();
    await page.getByRole("button", { name: "Finish the job" }).click();
    const job = page.getByRole("region", { name: "Job and review" });
    await expect(job).toContainText("Next: review request by WhatsApp");
    await expect(job.getByRole("button", { name: /stop/i })).toHaveCount(0); // Nobody is left out one by one.
    await phone(page).getByRole("link", { name: "Back to messages" }).click().catch(() => {});
    await expect(phone(page)).toContainText("is booked for"); // The news about the visit came before the visit.
    await job.getByRole("button", { name: "Skip ahead to then" }).click();
    await phone(page).getByRole("link", { name: "open review page" }).click();
    await expect(phone(page).getByRole("heading", { name: "Tell everyone" })).toBeVisible();
    await expect(phone(page).getByRole("heading", { name: "Tell only us" })).toBeVisible();
    await expect(job).toContainText("The customer opened the page");
    await phone(page).getByRole("button", { name: "Write a review on Google" }).click();
    await expect(phone(page).getByText("Google’s own form opens here.")).toBeVisible();
    await expect(job).toContainText("That doesn’t prove a review was written.");
    await fits();
    await page.getByRole("link", { name: "See all requests" }).click();
    await show(page, "Opened").click();
    await expect(page.getByRole("listitem").filter({ hasText: "Marguerite Dell" })).toContainText("then Google’s form");
    await fits();
  });
}

test("every customer sees the same page, and only a page that someone sees counts as opened", async ({ board: page, form, browser }) => {
  const all = (await requests(form)).filter((r) => !r.skipped);
  expect(all.length).toBeGreaterThan(20);
  const texts = await Promise.all(all.map(async ({ token, lead }) => {
    const html = await (await page.request.get(`/review/${token}`)).text();
    return html.slice(html.indexOf("<main"), html.indexOf("</main>")).replace(/<!--.*?-->/g, "").replace(lead.service.toLowerCase(), "job").replace(/We already have a message from you\. You can add to it\./, "").replace(/<p class="mb-2"><\/p>/, "");
  }));
  expect(new Set(texts).size).toBe(1);
  expect(texts[0]).toContain("Write a review on Google");
  expect(texts[0]).toContain("What isn’t right?");

  const before = await requests(form), quiet = before.find((r) => !r.skipped && !r.opened_at)!; // Fetching the pages above opened nothing.
  expect(before.filter((r) => r.opened_at).length).toBe(all.filter((r) => r.opened_at).length);
  const customer = await (await browser.newContext()).newPage();
  await customer.goto(`/review/${quiet.token}`);
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText(`Your ${quiet.lead.service.toLowerCase()} is done`);
  for (const secret of [quiet.lead.customer.name, "Lead board", "Reviews"]) await expect(customer.getByText(secret, { exact: true })).toHaveCount(0);
  await expect.poll(async () => (await requests(form)).find((r) => r.token === quiet.token)!.opened_at).not.toBeNull();
  const skipped = before.find((r) => r.skipped)!;
  for (const address of [skipped.token, "00000000-0000-4000-8000-000000000000", "x"]) expect((await customer.goto(`/review/${address}`))!.status()).toBe(404);
});

test("private words reach the owner's board once, and the public review stays on offer", async ({ board: page, form, browser }) => {
  const { token, lead } = (await requests(form)).find((r) => !r.skipped && !r.opened_at)!;
  const customer = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await customer.goto(`/review/${token}`);
  await customer.getByRole("button", { name: "Send it to us" }).click();
  await expect(customer.getByRole("alert").filter({ hasText: "Write what" })).toBeVisible();
  await customer.getByLabel("What isn’t right?").fill("The gutter still drips at the corner.");
  await customer.getByRole("button", { name: "Send it to us" }).dblclick();
  await expect(customer.getByText("We have your message, and someone will call you.")).toBeVisible();
  await expect(customer.getByRole("button", { name: "Write a review on Google" })).toBeEnabled();
  await page.goto("/pipeline?show=waiting");
  await page.getByRole("region", { name: "Closed, but the customer wrote again" }).getByRole("link", { name: lead.customer.name }).click();
  await expect(page.getByRole("region", { name: "History" }).getByText("The gutter still drips at the corner.")).toHaveCount(1);
  await page.getByRole("button", { name: "Mark as answered" }).click();
  await expect(page.getByText("is waiting for an answer")).toHaveCount(0);
});

test("each number opens its records", async ({ board: page }) => {
  await page.goto("/reviews");
  let sum = 0;
  for (const view of ["All done", "Waiting", "Not opened", "Opened", "Failed", "Not asked", "Jobs to finish"]) {
    const n = await count(page, view);
    await show(page, view).click();
    await expect(show(page, view)).toHaveAttribute("aria-current", "page");
    await expect(page.locator("ul.sheet > li")).toHaveCount(n);
    if (!["All done", "Jobs to finish"].includes(view)) sum += n;
  }
  expect(sum).toBe(await count(page, "All done"));
  const scanned = await count(page, "Code scanned");
  await show(page, "Code scanned").click();
  await expect(page.getByRole("listitem").filter({ hasText: "Opened the page" })).toHaveCount(scanned);
});

test("a failed request can be sent again, and a job can be finished from the list", async ({ board: page }) => {
  await page.goto("/reviews?show=failed");
  const name = await page.locator("ul.sheet > li").getByRole("link").innerText();
  await page.getByRole("link", { name }).click();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await page.goto("/reviews");
  expect(await count(page, "Failed")).toBe(0);
  const [done, open] = [await count(page, "All done"), await count(page, "Jobs to finish")];
  await show(page, "Jobs to finish").click();
  await page.getByRole("button", { name: /^Mark as done/ }).first().click();
  await expect(show(page, "Jobs to finish")).toHaveText(`Jobs to finish ${open - 1}`);
  await expect(show(page, "All done")).toHaveText(`All done ${done + 1}`);
});

test("the printed code fits one sheet, leads to the same choices, and is counted", async ({ board: page, browser }) => {
  await page.goto("/reviews");
  const before = await count(page, "Code scanned");
  await page.getByRole("link", { name: "Print the code" }).click();
  let address = "";
  for (const [name, copies] of [["Door hanger", 2], ["Invoice", 4], ["Van", 1]] as const) {
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page.locator(".piece")).toHaveCount(copies);
    address = await page.locator(".piece-address").first().innerText();
    expect(address).toMatch(/^localhost:\d+\/r\/[0-9a-f]{8}\/(door|invoice|van)$/);
    const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString("latin1");
    expect(pdf.match(/\/Type\s*\/Page\b(?!s)/g)).toHaveLength(1);
    for (const width of [360, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      // Nothing is cut off inside a piece, and no text runs over another.
      expect(await page.locator(".piece").first().evaluate((p) => [p.scrollWidth - p.clientWidth, p.scrollHeight - p.clientHeight].every((n) => n <= 1))).toBe(true);
    }
  }
  const customer = await (await browser.newContext()).newPage();
  await customer.goto(`http://${address}`);
  for (const choice of ["Tell everyone", "Tell only us"]) await expect(customer.getByRole("heading", { name: choice })).toBeVisible();
  await customer.getByRole("button", { name: "Write a review on Google" }).click();
  await expect(customer.getByText("Google’s own form opens here.")).toBeVisible();
  await expect.poll(async () => { await page.goto("/reviews"); return count(page, "Code scanned"); }).toBe(before + 1);
  await customer.getByRole("link", { name: "Write to us privately" }).click();
  await expect(customer.getByRole("button", { name: "Send enquiry" })).toBeVisible();
  for (const wrong of ["/r/00000000/van", "/r/" + address.split("/")[2] + "/roof"]) expect((await customer.goto(wrong))!.status()).toBe(404);
});
