import { admin } from "../admin";
import type { Calendar, Outcome } from "./types";

/** Keeps the calendar in this app's own database. It's real for this app, but nobody's phone or outside calendar knows about it. */
export const simulator: Calendar = {
  async freeTimes(business) {
    const { data } = await admin().rpc("free_times", { p_business: business }).throwOnError();
    return data.map((t) => t.starts_at);
  },
  async book(lead, startsAt, by, from) {
    const { data } = await admin().rpc("book_visit", { p_lead: lead, p_start: startsAt, p_actor: by, p_from: from }).throwOnError();
    return data as Outcome;
  },
  async cancel(lead, startsAt, by) {
    const { data } = await admin().rpc("cancel_visit", { p_lead: lead, p_start: startsAt, p_actor: by }).throwOnError();
    return data as Outcome;
  },
};
