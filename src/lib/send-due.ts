import "server-only";
import { admin } from "./admin";
import { calendar } from "./calendar";
import { messenger } from "./messaging";
import { Refused, type Messenger } from "./messaging/types";
import { formatClock, formatDate } from "./words";

const TIMEOUT_MS = 20_000; // Much shorter than the two minutes the database waits before it calls a send lost.
const BATCH = 20;

/** Sends every message that is due, for one business or for all. Safe to run twice at once. */
export async function sendDue(business?: string, sender: Messenger = messenger()): Promise<{ sent: number; failed: number }> {
  const db = admin();
  const totals = { sent: 0, failed: 0 };
  for (;;) {
    const { data: claimed } = await db.rpc("claim_due_messages", { p_limit: BATCH, p_business: business }).throwOnError();
    await Promise.all(claimed.map(async (m) => {
      let result: { p_sent: boolean; p_external_id?: string; p_failure?: string; p_body?: string };
      try {
        const body = m.body.includes(FREE_TIMES) ? m.body.replace(FREE_TIMES, await nextTimes(m.business_id, m.time_zone)) : m.body;
        const id = await withTimeout(sender.send({ key: m.send_key, businessId: m.business_id, leadId: m.lead_id, channel: m.channel as "whatsapp" | "email", to: m.recipient, step: m.step, body, link: m.link, attempt: m.attempt, at: m.at }));
        result = { p_sent: true, p_external_id: id, p_body: body };
      } catch (error) {
        const refused = error instanceof Refused;
        if (!refused) console.error("Sending a message failed", error);
        result = { p_sent: false, p_failure: refused ? error.message : "We don't know if this arrived. The connection was lost while sending." };
      }
      await db.rpc("finish_message", { p_id: m.id, ...result }).throwOnError();
      totals[result.p_sent ? "sent" : "failed"]++;
    }));
    if (claimed.length < BATCH) return totals;
  }
}

const FREE_TIMES = "[free times]";
/** The next three free times as a sentence, or nothing. A message without times is better than no message. */
async function nextTimes(business: string, zone: string): Promise<string> {
  const times = await calendar().freeTimes(business).catch((error) => { console.error("Couldn't read the calendar", error); return []; });
  let day = "";
  const listed = times.slice(0, 3).map((t) => {
    const next = formatDate(t, zone);
    const label = next === day ? formatClock(t, zone) : `${next} at ${formatClock(t, zone)}`;
    day = next;
    return label;
  });
  return listed.length ? `The next free times are ${new Intl.ListFormat("en-US").format(listed)}. ` : "";
}

function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout;
  return Promise.race([work, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("The provider took too long.")), TIMEOUT_MS); })]).finally(() => clearTimeout(timer));
}

let running = false;
/** Checks for due messages twice a minute while the server runs. */
export function startTimer() {
  setInterval(async () => {
    if (running) return;
    running = true;
    await sendDue().catch((error) => console.error("Couldn't check for due messages", error));
    running = false;
  }, 30_000).unref();
}
