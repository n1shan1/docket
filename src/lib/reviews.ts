import "server-only";
import { admin } from "./admin";
import { session } from "./session";
import { isReview } from "./words";

export const PLACES = { door: "Door hanger", invoice: "Invoice", van: "Van" } as const;
export type Place = keyof typeof PLACES;
export const isPlace = (text: unknown): text is Place => typeof text === "string" && text in PLACES;

/** What the customer's page may know. Whoever has the link can open it, so it names the job but not the customer. */
export async function getReview(token: string) {
  if (!/^[0-9a-f-]{36}$/.test(token)) return null;
  const { data } = await admin().from("review_request").select("help_at, lead(service, job_done_at), business(name, phone, review_url)").eq("token", token).is("skipped", null).maybeSingle().throwOnError();
  return data?.lead.job_done_at ? data : null;
}

export async function getByCode(code: string) {
  if (!/^[0-9a-f]{8}$/.test(code)) return null;
  const { data } = await admin().from("business").select("name, phone, form_id, review_url").eq("review_code", code).maybeSingle().throwOnError();
  return data;
}

export const STATES = ["waiting", "unopened", "opened", "failed", "skipped"] as const;
export type State = (typeof STATES)[number];
export type Job = Awaited<ReturnType<typeof reviewJobs>>[number];

/** Every finished job with its request. Each is in exactly one state, so the numbers add up. */
export async function reviewJobs() {
  const { data } = await (await session()).from("review_request")
    .select("id, skipped, opened_at, google_at, help_at, lead!inner(id, service, job_done_at, customer(name), message(id, step, channel, delivery_status, sent_at, due_at, failure))")
    .not("lead.job_done_at", "is", null).order("created_at", { ascending: false }).limit(500).throwOnError();
  return data.map((r) => {
    const messages = r.lead.message.filter((m) => isReview(m.step));
    const request = messages.find((m) => m.step === "review"), reminder = messages.find((m) => m.step === "review_reminder"), failed = messages.find((m) => m.delivery_status === "failed");
    const state: State = r.skipped ? "skipped" : r.opened_at ? "opened" : failed ? "failed" : request?.sent_at ? "unopened" : request?.delivery_status === "stopped" ? "skipped" : "waiting";
    return { ...r, request, reminder, failed, state };
  });
}

/** Jobs that a customer agreed to and nobody has finished yet, oldest first. */
export async function jobsToFinish() {
  const { data } = await (await session()).from("lead").select("id, service, created_at, customer(name), team_member(name)").eq("status", "won").is("job_done_at", null).order("created_at").limit(100).throwOnError();
  return data;
}

export async function scans() {
  const { data } = await (await session()).from("review_scan").select("id, place, google, created_at").order("created_at", { ascending: false }).limit(1000).throwOnError();
  return data;
}
