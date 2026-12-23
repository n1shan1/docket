"use client";

import { useState, useTransition } from "react";
import { startDemo, startOver } from "@/lib/actions";

export function StartDemo({ again }: { again?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div>
      <button type="button" disabled={pending} className={`button ${again ? "quiet" : "text-lg"}`} onClick={() => start(async () => { setError(""); setError((await (again ? startOver : startDemo)().catch((e) => { if (e?.digest?.startsWith("NEXT_REDIRECT")) throw e; return "That didn't work. Try again."; })) ?? ""); })}>
        {pending ? "Setting up your board…" : again ? "Start over" : "Try the demo"}
      </button>
      <p role="alert" className="font-semibold text-alarm">{error}</p>
    </div>
  );
}
