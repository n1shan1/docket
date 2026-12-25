import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoMessages } from "@/components/auto-messages";
import { Header } from "@/components/header";
import { JobBox } from "@/components/job-box";
import { ActionButton, AssignControl, NextAction, StatusControl, UseDetail } from "@/components/lead-controls";
import { Phone } from "@/components/phone";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { TOP } from "@/components/tcard";
import { history } from "@/lib/history";
import { formatPhone } from "@/lib/phone";
import { businessNow, myBusiness } from "@/lib/session";
import { getLead } from "@/lib/store";
import { ago, formatDay, formatTime, formatVisit, isOpen, STATUS, todayIn, URGENCY } from "@/lib/words";

export const metadata: Metadata = { title: "Lead", robots: { index: false } };

// There is no loading.tsx here. It would send "200 OK" before the lead is looked up, even when there is none.
export default async function LeadPage({ params }: PageProps<"/leads/[id]">) {
  const business = await myBusiness();
  const lead = business && (await getLead((await params).id));
  if (!lead) notFound();
  const c = lead.customer;
  const now = businessNow(business);
  const today = todayIn(business.time_zone, now);
  const tomorrow = new Date(Date.parse(today) + 86_400_000).toISOString().slice(0, 10);
  const visit = lead.visit;
  const ahead = visit && new Date(visit.starts_at) > now;
  const overdue = lead.next_action_on && lead.next_action_on < today;
  const channels = [c.whatsapp_consent && "WhatsApp", c.email_consent && "email"].filter(Boolean).join(" and ");
  return (
    <>
      <Header business={business} />
      <RefreshOnReturn />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <Link href="/pipeline" className="link inline-flex min-h-11 items-center">Lead board</Link>
        <div className={`tcard-top mt-1 flex flex-wrap items-baseline justify-between gap-x-6 px-5! py-3! ${TOP[lead.urgency]}`}>
          <h1 className="min-w-0 text-3xl font-extrabold break-words">{c.name}</h1>
          <p className="text-lg">{lead.service}, {URGENCY[lead.urgency].toLowerCase()}</p>
        </div>
        <div className="tcard-body p-4! sm:p-6!"><StatusControl lead={lead.id} status={lead.status} /></div>

        {lead.needs_reply_since && (
          <div className="sheet mt-6 flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
            <p className="font-semibold text-alarm">The customer wrote {ago(lead.needs_reply_since, now)} and is waiting for an answer.</p>
            <ActionButton action="answered" target={lead.id} label="Mark as answered" busy="Saving…" main />
          </div>
        )}

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="grid gap-6">
            {isOpen(lead.status) && (
              <section aria-labelledby="next" className="sheet p-4 sm:p-6">
                <h2 id="next" className="mb-2 text-xl font-extrabold">Next action</h2>
                <NextAction lead={lead.id} action={lead.next_action} tomorrow={tomorrow}
                  when={lead.next_action_on ? `${overdue ? "Overdue. Was due" : "Due"} ${formatDay(lead.next_action_on, today)}.` : ""} />
              </section>
            )}
            {(isOpen(lead.status) || visit) && (
              <section aria-labelledby="visit" className="sheet p-4 sm:p-6">
                <h2 id="visit" className="mb-2 text-xl font-extrabold">Visit</h2>
                {visit ? <><p className="text-lg font-semibold">{formatVisit(visit.starts_at, business.time_zone)}</p><p>{visit.team_member.name} {ahead ? "is going." : "went."}</p></> : <p>No time is booked.</p>}
                {isOpen(lead.status) && <Link href={`/visit/${lead.booking_token}?by=owner`} className="button quiet mt-3">{ahead ? "Change or cancel the visit" : visit ? "Book another visit" : "Book a visit for the customer"}</Link>}
              </section>
            )}
            {lead.status === "won" ? <JobBox lead={lead} timeZone={business.time_zone} /> : <AutoMessages lead={lead} timeZone={business.time_zone} />}
            <section aria-labelledby="history" className="sheet p-4 sm:p-6">
              <h2 id="history" className="text-xl font-extrabold">History</h2>
              <ol className="mt-2 divide-y divide-rule">
                {history(lead, today, business.time_zone).map((e) => (
                  <li key={e.id} className="py-3">
                    <p className="font-semibold break-words">{e.title}</p>
                    {e.body && <blockquote className="mt-1 max-w-[65ch] break-words whitespace-pre-line">&ldquo;{e.body}&rdquo;</blockquote>}
                    {e.differs.map((d) => (
                      <p key={d.field} className="mt-1 flex flex-wrap items-center gap-x-4 break-words">Gave a different {d.label.toLowerCase()}: {d.value} <UseDetail message={d.message} field={d.field} label={d.label} /></p>
                    ))}
                    <p className="text-sm text-muted">{formatTime(e.time, business.time_zone)}</p>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <div className="grid gap-6">
          <section aria-labelledby="customer" className="sheet grid gap-5 p-4 sm:p-6">
            <div>
              <h2 id="customer" className="text-xl font-extrabold">Customer</h2>
              <p><a href={`tel:${c.phone}`} className="link inline-flex min-h-11 items-center text-lg font-semibold">{formatPhone(c.phone)}</a></p>
              {c.email && <p className="break-words">{c.email}</p>}
              <p className="break-words">{c.address ?? "No address given"}</p>
              <p className="mt-3 text-muted">{c.opted_out_at ? "Asked for no messages. Call instead." : channels ? `Agreed to messages by ${channels}.` : "Hasn’t agreed to messages. Call instead."}</p>
              {channels && <div className="mt-3"><ActionButton action="optOut" target={lead.id} label="Customer wants no messages" busy="Saving…" /></div>}
            </div>
            <AssignControl lead={lead.id} assigned={lead.assigned_to} team={lead.team} />
            {lead.others.length > 0 && (
              <div>
                <h3 className="font-semibold">Other leads from this customer</h3>
                <ul>{lead.others.map((o) => <li key={o.id}><Link href={`/leads/${o.id}`} className="link inline-flex min-h-11 items-center">{o.service}, {STATUS[o.status].toLowerCase()}, {formatTime(o.created_at, business.time_zone)}</Link></li>)}</ul>
              </div>
            )}
          </section>
          <Phone lead={lead} timeZone={business.time_zone} />
          </div>
        </div>
      </main>
    </>
  );
}
