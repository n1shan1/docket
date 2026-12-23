import { admin } from "../admin";
import { Refused, type Messenger } from "./types";

/**
 * Puts messages on a simulated phone or mailbox. Nothing leaves this app.
 * To show failures: a phone number ending in 0198 fails once, and one ending in 0199 always fails.
 */
export const simulator: Messenger = {
  async send(m) {
    if (m.to.endsWith("0198") && m.step === "instant" && m.attempt === 1) throw new Refused("WhatsApp didn't answer.");
    if (m.to.endsWith("0199")) throw new Refused("This number isn't on WhatsApp.");
    const { error } = await admin().from("simulated_delivery").insert({ send_key: m.key, business_id: m.businessId, lead_id: m.leadId, channel: m.channel, recipient: m.to, body: m.body, received_at: m.at });
    if (error && error.code !== "23505") throw error; // 23505: it already arrived, so this repeat is ignored.
    return `simulated:${m.key}`;
  },
};
