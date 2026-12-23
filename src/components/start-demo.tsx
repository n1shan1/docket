"use client";

import { useState, useTransition } from "react";
import { startDemo } from "@/lib/actions";

export function StartDemo() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div>
      <button type="button" disabled={pending} className="button text-lg" onClick={() => start(async () => { setError(""); setError((await startDemo().catch((e) => { if (e?.digest?.startsWith("NEXT_REDIRECT")) throw e; return "That didn't work. Try again."; })) ?? ""); })}>
        {pending ? "Setting up your board…" : "Try the demo"}
      </button>
      <p role="alert" className="mt-2 font-semibold text-alarm">{error}</p>
    </div>
  );
}
