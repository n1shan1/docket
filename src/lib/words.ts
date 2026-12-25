export const OPEN = ["new", "contacted", "booked", "quoted"] as const;
export const STATUSES = [...OPEN, "won", "lost"] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS: Record<string, string> = { new: "New", contacted: "Contacted", booked: "Booked", quoted: "Quoted", won: "Won", lost: "Lost" };
export const isOpen = (status: string) => status !== "won" && status !== "lost";

export const URGENCY: Record<string, string> = { emergency: "Emergency", soon: "This week", flexible: "Flexible" };
export const SOURCE: Record<string, string> = { website_form: "website form", ai_receptionist: "AI receptionist" };

export const CHANNEL: Record<string, string> = { whatsapp: "WhatsApp", email: "email" };
export const STEP: Record<string, string> = { instant: "First reply", follow_up_1: "First follow-up", follow_up_2: "Second follow-up", follow_up_3: "Last follow-up", ack: "Answer to the new enquiry", visit: "News about the visit", review: "Review request", review_reminder: "Reminder about the review" };
/** Stands in a message for the address of the customer's booking page. */
export const BOOKING_LINK = "[booking link]";
/** The same for the customer's review page. */
export const REVIEW_LINK = "[review link]";
export const isReview = (step: string | null) => step === "review" || step === "review_reminder";
/** Automatic messages that aren't follow-ups. They still matter after follow-ups have stopped. */
export const isFollowUp = (step: string | null) => step !== "ack" && step !== "visit" && !isReview(step);
export const STOPPED: Record<string, string> = {
  replied: "the customer replied", asked_again: "the customer asked again", booked: "a visit is booked", closed: "the lead is closed",
  opted_out: "the customer asked for no messages", owner: "you stopped them", no_consent: "the customer hasn’t agreed to messages",
  not_done: "the job isn’t done yet", asked_before: "they were asked after another job in the last year",
};

export function ago(time: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(time)) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h ago`;
  return `${Math.floor(minutes / 1440)} days ago`;
}

export const formatTime = (time: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone }).format(new Date(time));

const part = (options: Intl.DateTimeFormatOptions) => (time: string, timeZone: string) => new Intl.DateTimeFormat("en-US", { ...options, timeZone }).format(new Date(time));
/** Thu, Dec 24 */
export const formatDate = part({ weekday: "short", month: "short", day: "numeric" });
/** 9:30 AM */
export const formatClock = part({ hour: "numeric", minute: "2-digit" });
export const formatVisit = (time: string, timeZone: string) => `${formatDate(time, timeZone)} at ${formatClock(time, timeZone)}`;

/** Today's date where the business is, as 2026-12-23. */
export const todayIn = (timeZone: string, now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone, dateStyle: "short" }).format(now);

/** For a date without a time. */
export function formatDay(day: string, today: string): string {
  const days = Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(day));
}
