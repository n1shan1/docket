import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/header";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { TCard, TOP } from "@/components/tcard";
import { businessNow, myBusiness } from "@/lib/session";
import { boardLeads, closedLeads, CLOSED_SHOWN, countClosed, hasFailed } from "@/lib/store";
import { formatTime, isOpen, OPEN, STATUS, todayIn, URGENCY } from "@/lib/words";

export const metadata: Metadata = { title: "Lead board", robots: { index: false } };

const EMPTY: Record<string, string> = {
  new: "New enquiries appear here.",
  contacted: "Move a lead here once you’ve replied.",
  booked: "Leads with a visit booked appear here.",
  quoted: "Leads waiting on a quote appear here.",
};

export default async function PipelinePage({ searchParams }: PageProps<"/pipeline">) {
  const business = await myBusiness();
  if (!business) redirect("/");
  const { show } = await searchParams;
  const now = businessNow(business);
  const today = todayIn(business.time_zone, now);
  const [leads, closedCount] = await Promise.all([boardLeads(), countClosed()]);
  const open = leads.filter((l) => isOpen(l.status));
  const waiting = leads.filter((l) => l.needs_reply_since);
  const failed = open.filter(hasFailed);
  const unplanned = open.filter((l) => !l.next_action);
  const overdue = open.filter((l) => l.next_action_on && l.next_action_on < today);
  const shown = show === "waiting" ? waiting : show === "failed" ? failed : show === "unplanned" ? unplanned : show === "overdue" ? overdue : open;
  const views = [
    ["", "All open", open.length],
    ["waiting", "Needs a reply", waiting.length],
    ["failed", "Message failed", failed.length],
    ["unplanned", "No next action", unplanned.length],
    ["overdue", "Overdue", overdue.length],
    ["closed", "Closed", closedCount],
  ] as const;
  const current = views.find(([key]) => key === show)?.[0] ?? "";
  return (
    <>
      <Header business={business} />
      <RefreshOnReturn every={15_000} />
      <main className="mx-auto w-full max-w-[90rem] flex-1 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
          <h1 className="text-3xl font-extrabold">Lead board</h1>
          <nav aria-label="Show" className="flex flex-wrap gap-2">
            {views.map(([key, label, count]) => (
              <Link key={key} href={key ? `/pipeline?show=${key}` : "/pipeline"} aria-current={current === key ? "page" : undefined}
                className={`button ${current === key ? "" : "quiet"} ${current !== key && count && key && key !== "closed" ? "text-alarm!" : ""}`}>
                {label} {count}
              </Link>
            ))}
          </nav>
        </div>
        {current === "closed" ? <Closed timeZone={business.time_zone} /> : (
          <>
            <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
              {Object.entries(URGENCY).map(([key, label]) => <span key={key} className="inline-flex items-center gap-2"><span className={`inline-block h-3 w-6 rounded-sm ${TOP[key]}`} />{label}</span>)}
            </p>
            <div className="mt-4 grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
              {OPEN.map((status) => {
                const leads = shown.filter((l) => l.status === status);
                return (
                  <section key={status} aria-labelledby={status} className="rounded bg-slot p-3 xl:min-h-[60svh]">
                    <h2 id={status} className="flex justify-between px-1 pt-1 text-lg font-extrabold">{STATUS[status]} <span className="font-semibold">{leads.length}</span></h2>
                    {leads.length ? <ul className="mt-3 grid gap-4">{leads.map((l) => <li key={l.id}><TCard lead={l} today={today} now={now} timeZone={business.time_zone} /></li>)}</ul>
                      : <p className="mt-3 rounded border-[1.5px] border-dashed border-edge p-3 text-[0.9375rem]">{current ? "None here." : EMPTY[status]}</p>}
                  </section>
                );
              })}
            </div>
            {shown.some((l) => !isOpen(l.status)) && (
              <section aria-labelledby="wrote-again" className="mt-4 rounded bg-slot p-3">
                <h2 id="wrote-again" className="px-1 pt-1 text-lg font-extrabold">Closed, but the customer wrote again</h2>
                <ul className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-4">{shown.filter((l) => !isOpen(l.status)).map((l) => <li key={l.id}><TCard lead={l} today={today} now={now} timeZone={business.time_zone} /></li>)}</ul>
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}

async function Closed({ timeZone }: { timeZone: string }) {
  const { leads, count } = await closedLeads();
  if (!leads.length) return <p className="sheet mt-5 p-5">No closed leads yet. Mark a lead won or lost and it moves here.</p>;
  return (
    <>
      {count > CLOSED_SHOWN && <p className="mt-4">Showing the latest {CLOSED_SHOWN} of {count}.</p>}
      <ul className="sheet mt-5 divide-y divide-rule">
        {leads.map((l) => (
          <li key={l.id} className="relative grid gap-x-6 px-4 py-3 hover:bg-[#f4f6f8] sm:grid-cols-[4rem_1.2fr_1.2fr_1.5fr] sm:items-baseline sm:px-6">
            <span className="font-semibold">{STATUS[l.status]}</span>
            <Link href={`/leads/${l.id}`} className="font-semibold underline-offset-4 after:absolute after:inset-0 hover:underline">{l.customer.name}</Link>
            <span>{l.service}</span>
            <span className="text-muted">Asked {formatTime(l.created_at, timeZone)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
