"use client";

import { useState, useTransition } from "react";
import { startDemo, startOver } from "@/lib/actions";

export function StartDemo({ again, small, light }: { again?: boolean; small?: boolean; light?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const size = small ? "px-3.5 py-2 text-[0.9375rem]" : again ? "" : "text-lg";
  const tone = again ? (light ? "quiet light" : "quiet") : light ? "light" : "";
  return (
    <div>
      <button type="button" disabled={pending} className={`button ${tone} ${size}`.trim()} onClick={() => start(async () => { setError(""); setError((await (again ? startOver : startDemo)().catch((e) => { if (e?.digest?.startsWith("NEXT_REDIRECT")) throw e; return "That didn’t work. Try again."; })) ?? ""); })}>
        {pending ? "Setting up your board…" : again ? "Start over" : "Try the demo"}
      </button>
      <p role="alert" className={`font-semibold ${light ? "text-white" : "text-alarm"}`}>{error}</p>
    </div>
  );
}
