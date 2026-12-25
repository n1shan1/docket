"use client";

import { useState, useTransition, type ReactNode } from "react";
import { acceptDetail, assign, changeStatus, finishNextAction, markAnswered, optOut, replyAsCustomer, retryMessage, setNextAction, skipAhead, stopMessages } from "@/lib/actions";
import { finishAfterVisit, jobNotDone, markJobDone } from "@/lib/review-actions";
import { STATUS, STATUSES } from "@/lib/words";

const FAILED = "That didn't save. Try again.";

/** Runs a change and keeps what went wrong, if anything did. */
function useChange() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = (change: () => Promise<string | undefined>) => start(async () => { setError(""); setError((await change().catch(() => FAILED)) ?? ""); });
  return { pending, run, problem: error && <p role="alert" className="mt-2 font-semibold text-alarm">{error}</p> };
}

export function StatusControl({ lead, status }: { lead: string; status: string }) {
  const { pending, run, problem } = useChange();
  return (
    <div>
      <div role="group" aria-label="Status" className="flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <button key={s} type="button" aria-pressed={s === status} aria-disabled={pending} className="button quiet" onClick={() => { if (!pending && s !== status) run(() => changeStatus(lead, s)); }}>{STATUS[s]}</button>
        ))}
      </div>
      {problem}
    </div>
  );
}

export function AssignControl({ lead, assigned, team }: { lead: string; assigned: string | null; team: { id: string; name: string }[] }) {
  const { pending, run, problem } = useChange();
  return (
    <div>
      <label htmlFor="assigned" className="font-semibold">Assigned to</label>
      <select id="assigned" className="field mt-1" value={assigned ?? ""} aria-busy={pending} onChange={(e) => { const member = e.target.value; run(() => assign(lead, member)); }}>
        <option value="">Nobody</option>
        {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      {problem}
    </div>
  );
}

export function NextAction({ lead, action, when, tomorrow }: { lead: string; action: string | null; when: string; tomorrow: string }) {
  const { pending, run, problem } = useChange();
  if (action) {
    return (
      <div>
        <p className="text-lg font-semibold break-words">{action}</p>
        <p>{when}</p>
        <button type="button" disabled={pending} className="button quiet mt-3" onClick={() => run(() => finishNextAction(lead))}>{pending ? "Saving…" : "Mark as done"}</button>
        {problem}
      </div>
    );
  }
  return (
    <form onSubmit={(e) => {
      e.preventDefault(); // An action prop would clear the fields even when saving fails.
      const form = new FormData(e.currentTarget);
      run(() => setNextAction(lead, String(form.get("action")), String(form.get("day"))));
    }}>
      <p className="font-semibold text-alarm">No next action. Add one so this lead isn&rsquo;t forgotten.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_11rem]">
        <div><label htmlFor="action" className="font-semibold">What happens next</label><input id="action" name="action" maxLength={120} required className="field mt-1" /></div>
        <div><label htmlFor="day" className="font-semibold">On</label><input id="day" name="day" type="date" required defaultValue={tomorrow} className="field mt-1" /></div>
      </div>
      <button disabled={pending} className="button mt-3">{pending ? "Saving…" : "Save next action"}</button>
      {problem}
    </form>
  );
}

export function UseDetail({ message, field, label }: { message: string; field: string; label: string }) {
  const { pending, run, problem } = useChange();
  return (
    <>
      <button type="button" disabled={pending} className="link inline-flex min-h-11 items-center font-semibold" onClick={() => run(() => acceptDetail(message, field))}>{pending ? "Saving…" : `Use this ${label.toLowerCase()}`}</button>
      {problem}
    </>
  );
}

const DO = { retry: retryMessage, skip: skipAhead, stop: stopMessages, optOut, answered: markAnswered, done: markJobDone, notDone: jobNotDone, finish: finishAfterVisit };
/** One button for one change, with its own waiting and error states. */
export function ActionButton({ action, target, label, busy, main }: { action: keyof typeof DO; target: string; label: ReactNode; busy: string; main?: boolean }) {
  const { pending, run, problem } = useChange();
  return (
    <div>
      <button type="button" disabled={pending} className={`button ${main ? "" : "quiet"}`} onClick={() => run(() => DO[action](target))}>{pending ? busy : label}</button>
      {problem}
    </div>
  );
}

export function CustomerReply({ lead, channel }: { lead: string; channel: "whatsapp" | "email" }) {
  const { pending, run, problem } = useChange();
  const [text, setText] = useState("");
  return (
    <form className="mt-4" onSubmit={(e) => { e.preventDefault(); run(async () => { const failed = await replyAsCustomer(lead, channel, text); if (!failed) setText(""); return failed; }); }}>
      <label htmlFor="reply" className="font-semibold">Reply as the customer</label>
      <p className="text-sm text-muted">Try &ldquo;Thursday works&rdquo; or STOP.</p>
      <div className="mt-1 flex gap-2">
        <input id="reply" className="field" value={text} maxLength={2000} autoComplete="off" onChange={(e) => setText(e.target.value)} />
        <button disabled={pending} className="button shrink-0">{pending ? "Sending…" : "Send"}</button>
      </div>
      {problem}
    </form>
  );
}
