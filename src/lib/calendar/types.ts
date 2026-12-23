export type By = "customer" | "owner";
/** "taken": someone else got that time. "already_booked": there is a visit at another time. "changed": the visit isn't where the page showed it. */
export type Outcome = "booked" | "moved" | "canceled" | "taken" | "already_booked" | "changed" | "closed";

/**
 * Knows when people are free, and keeps the visits. All times are ISO strings in UTC.
 * Every version must refuse a time that is already taken, even when two requests arrive at the same moment.
 * It must also accept the same request twice without booking twice.
 */
export interface Calendar {
  /** Start times in the next two weeks when at least one person is free. */
  freeTimes(business: string): Promise<string[]>;
  /** Books a visit. With "from", moves the visit that starts then. */
  book(lead: string, startsAt: string, by: By, from?: string): Promise<Outcome>;
  cancel(lead: string, startsAt: string, by: By): Promise<Outcome>;
}
