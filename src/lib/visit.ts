import "server-only";
import { admin } from "./admin";
import { businessNow, myBusiness } from "./session";

export type VisitPage = NonNullable<Awaited<ReturnType<typeof getVisit>>>;
/** What the booking page may know. Whoever has the link can open it, so there is no phone number or address of the customer. */
export async function getVisit(token: string) {
  if (!/^[0-9a-f-]{36}$/.test(token)) return null;
  const [{ data }, mine] = await Promise.all([
    admin().from("lead").select("id, status, service, customer(name), business(id, name, phone, time_zone, clock_ahead_seconds), appointment(starts_at, status, team_member(name))")
      .eq("booking_token", token).order("created_at", { referencedTable: "appointment", ascending: false }).limit(1, { referencedTable: "appointment" }).maybeSingle().throwOnError(),
    myBusiness(),
  ]);
  if (!data) return null;
  const now = businessNow(data.business);
  const [last] = data.appointment;
  return { ...data, now, mine: mine?.id === data.business.id, visit: last?.status === "booked" && new Date(last.starts_at) > now ? last : null, past: last && last.status !== "canceled" && new Date(last.starts_at) <= now ? last : null };
}
