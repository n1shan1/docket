import "server-only";
import { admin } from "./admin";
import { messenger } from "./messaging";
import { Refused, type Messenger } from "./messaging/types";

const TIMEOUT_MS = 20_000; // Much shorter than the two minutes the database waits before it calls a send lost.
const BATCH = 20;

/** Sends every message that is due, for one business or for all. Safe to run twice at once. */
export async function sendDue(business?: string, sender: Messenger = messenger()): Promise<{ sent: number; failed: number }> {
  const db = admin();
  const totals = { sent: 0, failed: 0 };
  for (;;) {
    const { data: claimed } = await db.rpc("claim_due_messages", { p_limit: BATCH, p_business: business }).throwOnError();
    await Promise.all(claimed.map(async (m) => {
      let result: { p_sent: boolean; p_external_id?: string; p_failure?: string };
      try {
        const id = await withTimeout(sender.send({ key: m.send_key, businessId: m.business_id, leadId: m.lead_id, channel: m.channel as "whatsapp" | "email", to: m.recipient, step: m.step, body: m.body, attempt: m.attempt, at: m.at }));
        result = { p_sent: true, p_external_id: id };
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
