import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { qr, qrPath } from "@/lib/qr";

const print = (text: string) => createHash("sha256").update(qr(text).map((row) => row.map(Number).join("")).join("\n")).digest("hex").slice(0, 16);

// macOS's own reader (CIDetector) read each of these codes correctly on December 25, 2026. If one changes, read it with a phone again.
it("draws the codes that a real reader has read", () => {
  expect({
    door: print("https://docket.nishantdev.online/r/3f9c21ab/door"),
    local: print("http://localhost:3003/r/00000000/invoice"),
    words: print("Grüße, 東京 🏠"),
  }).toMatchInlineSnapshot(`
    {
      "door": "3f5ca63aae49df92",
      "local": "6d01527b6bca7496",
      "words": "7f1d8de012884538",
    }
  `);
});
it("takes the smallest size that fits, up to 151 bytes", () => {
  expect([1, 11, 12, 20, 21, 32, 33, 46, 47, 60, 61, 151].map((n) => (qr("x".repeat(n)).length - 17) / 4)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 10]);
  expect(() => qr("x".repeat(152))).toThrow("too long");
});
it("leaves the light border of four cells that readers need", () => {
  const { size, d } = qrPath("https://docket.nishantdev.online");
  expect(size).toBe(qr("https://docket.nishantdev.online").length + 8);
  expect(Math.min(...[...d.matchAll(/M(\d+) (\d+)/g)].flatMap((m) => [Number(m[1]), Number(m[2])]))).toBe(4);
});
