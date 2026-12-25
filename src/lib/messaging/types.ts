export interface Outgoing {
  /** The same for every attempt to send one message, so a provider that supports it can ignore a repeat. */
  key: string;
  businessId: string;
  leadId: string;
  channel: "whatsapp" | "email";
  /** A phone number like +16145550190, or an email address. */
  to: string;
  /** Which fixed text this is. WhatsApp sends approved templates by name. */
  step: string;
  /** Holds BOOKING_LINK or REVIEW_LINK where the link belongs. A real sender puts the site's address and "link" there, or uses a button. */
  body: string;
  /** The path of the customer's booking page or review page. */
  link: string;
  /** 1 for the first try. */
  attempt: number;
  /** The business's time, which a demo can move forward. */
  at: string;
}

/** The provider said no, so the message did not arrive. Any other error means we can't be sure. */
export class Refused extends Error {}

export interface Messenger {
  /** Returns the provider's ID for the message. */
  send(message: Outgoing): Promise<string>;
}
