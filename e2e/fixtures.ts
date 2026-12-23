import { createClient } from "@supabase/supabase-js";
import { expect, test as base, type Page } from "@playwright/test";

process.loadEnvFile(".env.local"); // Lets the tests delete the demos they start.
export const admin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

/** A fresh demo board. Fails on any browser error, and deletes the demo afterwards. */
export const test = base.extend<{ board: Page; form: string }>({
  board: async ({ page }, run) => {
    const problems: string[] = [];
    page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/status of 4\d\d|ERR_FAILED/.test(m.text())) problems.push(m.text()); });
    page.on("pageerror", (e) => problems.push(e.message));
    await page.goto("/");
    await page.getByRole("button", { name: "Try the demo" }).first().click();
    await page.waitForURL("**/demo");
    await page.goto("/pipeline");
    await expect(page.getByRole("heading", { name: "Lead board" })).toBeVisible();
    await run(page);
    const cookies = (await page.context().cookies()).filter((c) => c.name.includes("auth-token")).sort((a, b) => a.name.localeCompare(b.name));
    const session = JSON.parse(Buffer.from(cookies.map((c) => c.value).join("").replace("base64-", ""), "base64url").toString());
    await admin.auth.admin.deleteUser(session.user.id);
    expect(problems).toEqual([]);
  },
  form: async ({ board }, run) => run((await board.getByRole("link", { name: "Enquiry form" }).getAttribute("href"))!.split("/").at(-1)!),
});
export { expect };
