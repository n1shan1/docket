export const OPEN = ["new", "contacted", "booked", "quoted"] as const;
export const STATUSES = [...OPEN, "won", "lost"] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS: Record<string, string> = { new: "New", contacted: "Contacted", booked: "Booked", quoted: "Quoted", won: "Won", lost: "Lost" };
export const isOpen = (status: string) => status !== "won" && status !== "lost";

export const URGENCY: Record<string, string> = { emergency: "Emergency", soon: "This week", flexible: "Flexible" };
export const SOURCE: Record<string, string> = { website_form: "website form", ai_receptionist: "AI receptionist" };

export function ago(time: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(time)) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h ago`;
  return `${Math.floor(minutes / 1440)} days ago`;
}

export const formatTime = (time: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone }).format(new Date(time));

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
