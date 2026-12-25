import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/header";
import { ActionButton } from "@/components/lead-controls";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { jobsToFinish, PLACES, reviewJobs, scans, type Job, type Place, type State } from "@/lib/reviews";
import { myBusiness } from "@/lib/session";
import { CHANNEL, formatDate, formatTime, STOPPED } from "@/lib/words";

export const metadata: Metadata = { title: "Reviews", robots: { index: false } };

const LABEL: Record<State, string> = { waiting: "Waiting", unopened: "Not opened", opened: "Opened", failed: "Failed", skipped: "Not asked" };
const EMPTY: Record<string, string> = {
  "": "No job is done yet. Finish one, and its request appears here.", waiting: "No request is waiting.", unopened: "Everyone who was asked has opened the page.",
  opened: "Nobody has opened the page yet.", failed: "No request has failed.", skipped: "Everyone with a finished job was asked.", finish: "Every job is done.", code: "Nobody has scanned a printed code yet.",
};
const RULES = [
  ["Everyone is asked.", "Also a customer who complained. Only someone who wants no messages is left out."],
  ["The page is the same for all.", "Google’s form and private help stand side by side. Nobody is asked first whether they’re happy."],
  ["Nothing is offered for it.", "No discount, no gift, and no words to copy."],
  ["One request, one reminder.", "Two hours after the job, in opening hours. The reminder comes three days later, if the page wasn’t opened."],
];
const people = (n: number) => (n === 1 ? "1 customer" : `${n} customers`);

export default async function ReviewsPage({ searchParams }: PageProps<"/reviews">) {
  const business = await myBusiness();
  if (!business) redirect("/");
  const [{ show }, jobs, unfinished, visits] = await Promise.all([searchParams, reviewJobs(), jobsToFinish(), scans()]);
  const zone = business.time_zone;
  const count = (state: State) => jobs.filter((j) => j.state === state).length;
  const opened = visits.filter((v) => !v.google);
  const views = [
    ["", "All done", jobs.length], ["waiting", "Waiting", count("waiting")], ["unopened", "Not opened", count("unopened")], ["opened", "Opened", count("opened")],
    ["failed", "Failed", count("failed")], ["skipped", "Not asked", count("skipped")], ["finish", "Jobs to finish", unfinished.length], ["code", "Code scanned", opened.length],
  ] as const;
  const current = views.find(([key]) => key === show)?.[0] ?? "";
  const shown = current ? jobs.filter((j) => j.state === current) : jobs;
  const asked = jobs.filter((j) => j.request?.sent_at);
  const empty = current === "finish" ? !unfinished.length : current === "code" ? !visits.length : !shown.length;
  return (
    <>
      <Header business={business} />
      <RefreshOnReturn every={15_000} />
      <main className="mx-auto w-full max-w-[90rem] flex-1 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
          <div>
            <h1 className="text-3xl font-extrabold">Reviews</h1>
            <p className="mt-1 text-lg">{people(asked.length)} {asked.length === 1 ? "was" : "were"} asked after a job. {jobs.filter((j) => j.opened_at).length} opened the page, and {jobs.filter((j) => j.google_at).length} went on to Google&rsquo;s form.</p>
          </div>
          <Link href="/reviews/print" className="button">Print the code</Link>
        </div>
        <nav aria-label="Show" className="mt-4 flex flex-wrap gap-2">
          {views.map(([key, label, n]) => (
            <Link key={key} href={key ? `/reviews?show=${key}` : "/reviews"} scroll={false} aria-current={current === key ? "page" : undefined}
              className={`button ${current === key ? "" : "quiet"} ${key === "failed" && n && current !== key ? "text-alarm!" : ""}`}>{label} {n}</Link>
          ))}
        </nav>

        {empty ? <p className="sheet mt-5 p-5">{EMPTY[current]}</p> : current === "finish" ? (
          <ul className="sheet mt-5 divide-y divide-rule">
            {unfinished.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
                <p className="flex flex-wrap items-center gap-x-4"><Link href={`/leads/${l.id}`} className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">{l.customer.name}</Link><span>{l.service}</span><span className="text-muted">{l.team_member?.name ?? "Nobody assigned"}</span></p>
                <ActionButton action="done" target={l.id} label={<>Mark as done<span className="sr-only">: {l.customer.name}</span></>} busy="Saving…" />
              </li>
            ))}
          </ul>
        ) : current === "code" ? (
          <>
            <p className="mt-4">{Object.entries(PLACES).map(([place, label]) => `${label} ${opened.filter((v) => v.place === place).length}`).join(", ")}. A code doesn&rsquo;t say who scanned it.</p>
            <ul className="sheet mt-3 divide-y divide-rule">
              {visits.map((v) => <li key={v.id} className="grid gap-x-6 px-4 py-2.5 sm:grid-cols-[10rem_16rem_1fr] sm:px-6"><span className="font-semibold">{PLACES[v.place as Place]}</span><span>{formatTime(v.created_at, zone)}</span><span>{v.google ? "Went on to Google’s form" : "Opened the page"}</span></li>)}
            </ul>
          </>
        ) : (
          <ul className="sheet mt-5 divide-y divide-rule">
            {shown.map((j) => (
              <li key={j.id} className="relative grid gap-x-6 px-4 py-3 hover:bg-[#f4f6f8] sm:px-6 lg:grid-cols-[6.5rem_1fr_1fr_2.6fr] lg:items-baseline">
                <span className={`font-semibold ${j.state === "failed" ? "text-alarm" : ""}`}>{LABEL[j.state]}</span>
                <Link href={`/leads/${j.lead.id}`} className="font-semibold underline-offset-4 after:absolute after:inset-0 hover:underline">{j.lead.customer.name}</Link>
                <span>{j.lead.service}</span>
                <span className="text-muted">{story(j, zone)}</span>
              </li>
            ))}
          </ul>
        )}

        <section aria-labelledby="rules" className="mt-10">
          <h2 id="rules" className="text-xl font-extrabold">How customers are asked</h2>
          <ul className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">{RULES.map(([title, text]) => <li key={title}><p className="font-semibold">{title}</p><p>{text}</p></li>)}</ul>
          <p className="mt-4 max-w-[70ch]"><a href="https://support.google.com/contributionpolicy/answer/7400114" className="link inline-block py-1">Google&rsquo;s rules</a> forbid paying for reviews and asking only happy customers.</p>
        </section>
      </main>
    </>
  );
}

/** What happened after the job, in one or two sentences. */
function story(j: Job, zone: string): string {
  const time = (t: string) => formatTime(t, zone);
  const done = `Done ${formatDate(j.lead.job_done_at!, zone)}.`;
  if (j.skipped) return `${done} Not asked, because ${STOPPED[j.skipped]}.`;
  if (j.state === "failed") return `${done} ${j.failed!.step === "review" ? "" : "The request arrived, but the reminder didn’t. "}${j.failed!.failure} Open the lead to try again.`;
  if (j.state === "waiting") return `${done} Goes out ${time(j.request!.due_at!)} by ${CHANNEL[j.request!.channel]}.`;
  if (j.state === "skipped") return `${done} Not asked, because the customer asked for no messages.`;
  const sent = `${done} Asked ${time(j.request!.sent_at!)}${j.reminder?.sent_at ? `, reminded ${time(j.reminder.sent_at)}` : ""}.`;
  if (!j.opened_at) return j.reminder?.delivery_status === "scheduled" ? `${sent} Reminder ${time(j.reminder.due_at!)}.` : sent;
  return `${sent} Opened ${time(j.opened_at)}${j.google_at ? ", then Google’s form" : ""}.${j.help_at ? " Wrote to you privately." : ""}`;
}
