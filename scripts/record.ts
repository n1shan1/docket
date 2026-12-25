// Makes the portfolio screenshots and a 60-second recording of the running app.
// Run: npm run assets, or with another address: npm run assets -- https://example.com
import { copyFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "@playwright/test";

const site = process.argv[2] ?? "http://localhost:3003";
const docs = fileURLToPath(new URL("../docs/", import.meta.url));
const phone = (page: Page) => page.getByRole("region", { name: "Customer’s phone" });
const board = (page: Page) => page.getByRole("region", { name: "Owner’s board" });
const start = async (page: Page) => { await page.getByRole("button", { name: "Try the demo" }).first().click(); await page.waitForURL("**/demo"); };
const send = async (page: Page) => { await phone(page).getByRole("button", { name: "Send enquiry" }).click(); await phone(page).getByText("The next free times are").waitFor(); };
const chooseTime = async (page: Page) => { await phone(page).getByRole("listitem").nth(1).getByRole("button").first().click(); await phone(page).getByRole("button", { name: "Book this time" }).waitFor(); };
const book = async (page: Page) => { await phone(page).getByRole("button", { name: "Book this time" }).click(); await phone(page).getByText("Your visit is booked").waitFor(); };

async function pictures() {
  const browser = await chromium.launch();
  for (const [name, width, height] of [["desktop", 1440, 900], ["mobile", 390, 844]] as const) {
    const page = await browser.newPage({ locale: "en-US", viewport: { width, height }, deviceScaleFactor: name === "mobile" ? 2 : 1 });
    const shot = async (what: string) => { await page.waitForTimeout(600); await page.screenshot({ path: `${docs}images/${name}-${what}.png` }); };
    await page.goto(site, { waitUntil: "networkidle" });
    await page.waitForTimeout(1200);
    await shot("landing");
    await start(page);
    await phone(page).getByRole("button", { name: "Fill in an example" }).click();
    await send(page);
    await shot("reply");
    await phone(page).getByRole("link", { name: "open booking page" }).click();
    await chooseTime(page);
    await phone(page).evaluate((e) => e.scrollIntoView());
    await shot("choose-time");
    await book(page);
    await shot("booked");
    await page.getByRole("link", { name: "See it and try again" }).click();
    await page.waitForURL("**/leads/*");
    await page.waitForTimeout(500); // The new page first scrolls to its top.
    await page.getByRole("button", { name: "Try again" }).evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
    await shot("failed-message");
    await page.goto(`${site}/pipeline`);
    await shot("board");
    await page.goto(`${site}/demo`);
    await page.getByRole("button", { name: "Finish the job" }).click();
    await page.getByRole("button", { name: "Skip ahead to then" }).click();
    await phone(page).getByRole("link", { name: "open review page" }).click();
    await phone(page).getByRole("heading", { name: "Tell only us" }).waitFor();
    await page.evaluate(() => scrollTo(0, 0));
    if (name === "mobile") await phone(page).evaluate((e) => e.scrollIntoView());
    await shot("review-page");
    await page.goto(`${site}/reviews`);
    await shot("reviews");
    await page.goto(`${site}/reviews/print?for=door`);
    if (name === "mobile") await page.locator(".letter").evaluate((e) => e.scrollIntoView({ block: "center" }));
    await shot("print");
    await page.goto(`${site}/#reviews`);
    await page.waitForTimeout(3500); // The card on the door comes to rest.
    await shot("landing-reviews");
    await page.close();
  }
  await browser.close();
}

async function film() {
  const browser = await chromium.launch();
  const size = { width: 1280, height: 720 };
  const context = await browser.newContext({ locale: "en-US", viewport: size, recordVideo: { dir: `${docs}recording`, size } });
  const page = await context.newPage();
  /** A caption at the bottom of the recording. It is not part of the app. */
  const say = async (text: string, seconds: number) => {
    await page.evaluate((words) => {
      const bar = document.querySelector<HTMLElement>("#caption") ?? document.body.appendChild(Object.assign(document.createElement("div"), { id: "caption" }));
      bar.textContent = words;
      bar.style.cssText = "position:fixed;inset:auto 0 0;z-index:9;padding:16px 32px;background:#1b2024;color:#fff;font-size:24px;font-weight:600;text-align:center";
    }, text);
    await page.waitForTimeout(seconds * 1000);
  };
  await page.goto(site, { waitUntil: "networkidle" });
  await say("An enquiry comes in while you're on a roof, or asleep. Who answers it?", 5);
  await start(page);
  await say("On the left, the customer's phone. On the right, the owner's board.", 5);
  await phone(page).getByRole("button", { name: "Fill in an example" }).click();
  await say("A customer fills in the form.", 3);
  await send(page);
  await say("The reply arrives at once, with free times. A card appears under New.", 5);
  await board(page).getByRole("button", { name: "Skip ahead to then" }).click();
  await phone(page).getByText("Would you like us to come and look?").waitFor();
  await say("No answer? The first follow-up goes out by itself, in opening hours.", 5);
  await phone(page).getByRole("link", { name: "open booking page" }).last().click();
  await chooseTime(page);
  await say("The customer chooses a free time. No account needed.", 5);
  await book(page);
  await page.evaluate(() => window.scrollTo({ top: 0 }));
  await say("Booked. The card moves by itself, and the follow-ups stop.", 5);
  await page.getByRole("button", { name: "Finish the job" }).scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Finish the job" }).click();
  await page.getByRole("heading", { name: "Job and review" }).waitFor();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  await say("The visit is over and the job is done. A review request is planned, two hours later.", 5);
  await page.getByRole("button", { name: "Skip ahead to then" }).click();
  await phone(page).getByRole("link", { name: "open review page" }).click();
  await phone(page).getByRole("heading", { name: "Tell only us" }).waitFor();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  await say("Everyone gets the same page: a public review, or a private word. Nobody is asked first if they're happy.", 7);
  await page.goto(`${site}/reviews?show=failed`);
  await say("Each number opens its records. A failed request waits for a person.", 5);
  await say("Concept project with invented customers. Built with Next.js and Supabase.", 4);
  const video = page.video()!;
  await context.close();
  copyFileSync(await video.path(), `${docs}demo.webm`);
  rmSync(`${docs}recording`, { recursive: true });
  await browser.close();
}

await Promise.all([pictures(), film()]);
console.log("Saved docs/images and docs/demo.webm");
