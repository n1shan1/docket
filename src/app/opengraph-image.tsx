import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Pegboard. Answer every enquiry while you're still on the roof.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const font = await readFile(join(process.cwd(), "src/fonts/Overpass_800ExtraBold.ttf"));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 70, padding: 80, background: "#d3d9de", color: "#1b2024", fontFamily: "Overpass" }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 28 }}>
          <div style={{ fontSize: 44 }}>Pegboard</div>
          <div style={{ fontSize: 76, lineHeight: 1.08 }}>Answer every enquiry while you&apos;re still on the roof.</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 380, height: 430, padding: 26, background: "#bcc5cc", borderRadius: 8 }}>
          <div style={{ display: "flex", width: 328, height: 84, alignItems: "center", paddingLeft: 24, background: "#f7bd3d", borderRadius: 8, fontSize: 34 }}>New enquiry</div>
          <div style={{ display: "flex", width: 280, height: 210, padding: 24, background: "#fff", borderRadius: "0 0 8px 8px", fontSize: 32, lineHeight: 1.3 }}>Replied at once with free times</div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Overpass", data: font, weight: 800 }] },
  );
}
