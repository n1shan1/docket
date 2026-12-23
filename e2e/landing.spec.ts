import { expect, test } from "@playwright/test";

for (const width of [360, 768, 1440]) {
  test(`the landing page shows which messages go out, at ${width} px`, async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(m.text()); });
    page.on("pageerror", (e) => problems.push(e.message));
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Try the demo" }).nth(1)).toBeInViewport({ ratio: 1 }); // The first one is in the header.
    for (const state of ["Message failed.", "Needs a reply.", "No next action."]) await expect(page.getByText(state, { exact: true })).toBeVisible();
    const rules = page.getByRole("region", { name: "It keeps asking" });
    await expect(rules.getByText(/^Not sent/)).toHaveCount(0);
    for (const [choice, reason] of [["She books", "Not sent. A visit is booked."], ["She replies", "Not sent. She replied."], ["She sends STOP", "Not sent. She asked for no messages."]]) {
      await rules.getByRole("button", { name: choice }).click();
      await expect(rules.getByText(reason)).toHaveCount(2);
    }
    await rules.getByRole("button", { name: "She doesn’t answer" }).click();
    await expect(rules.getByText(/^Not sent/)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Ask for one like this" })).toHaveCount(0); // No CONTACT_URL is set.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(problems).toEqual([]);
  });
}

test("the health check answers, and only the landing page is for search engines", async ({ request }) => {
  expect(await (await request.get("/api/health")).json()).toEqual({ ok: true });
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /pipeline");
  expect((await request.get("/opengraph-image")).headers()["content-type"]).toBe("image/png");
});
