import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { VisitPicker } from "@/components/visit-picker";
import { calendar } from "@/lib/calendar";
import { formatPhone } from "@/lib/phone";
import { getVisit } from "@/lib/visit";
import { formatClock, formatDate, formatVisit, isOpen, todayIn } from "@/lib/words";

// The address of this page is private, so it's kept out of search engines and out of other sites' logs.
export const metadata: Metadata = { title: "Your visit", robots: { index: false }, referrer: "no-referrer" };

/** Anyone with the link can choose, change or cancel this one visit. */
export default async function VisitPage({ params, searchParams }: PageProps<"/visit/[token]">) {
  const page = await getVisit((await params).token);
  if (!page) notFound();
  const { business: b, visit, past } = page;
  const asOwner = page.mine && (await searchParams).by === "owner";
  const open = isOpen(page.status);
  const times = open ? await calendar().freeTimes(b.id) : [];
  const days = Map.groupBy(times, (t) => todayIn(b.time_zone, new Date(t)));
  const zone = new Intl.DateTimeFormat("en-US", { timeZone: b.time_zone, timeZoneName: "longGeneric" }).formatToParts(page.now).find((p) => p.type === "timeZoneName")!.value;
  const phone = <a href={`tel:${b.phone}`} className="link font-semibold whitespace-nowrap">{formatPhone(b.phone)}</a>;
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:px-6">
      <RefreshOnReturn />
      {page.mine && <Link href={`/leads/${page.id}`} className="link inline-flex min-h-11 items-center">Back to the lead</Link>}
      <p className="font-semibold">{b.name}</p>
      <h1 className="text-4xl font-extrabold break-words">{asOwner ? `Visit for ${page.customer.name}` : visit ? "Your visit is booked" : open ? "Choose a time for your visit" : "This enquiry is closed"}</h1>
      <p className="mt-2 mb-6 text-lg">
        {!open ? <>If you need us again, call {phone}.</> : <>{page.service}. {!asOwner && <>The visit takes about an hour. Questions? Call {phone}.</>}</>}
      </p>
      {past && <p className="sheet mb-6 p-4">The last visit was on {formatVisit(past.starts_at, b.time_zone)}.</p>}
      {open && (
        <VisitPicker token={(await params).token} asOwner={asOwner} zone={zone}
          current={visit && { startsAt: visit.starts_at, label: formatVisit(visit.starts_at, b.time_zone), who: visit.team_member.name }}
          days={[...days].map(([day, starts]) => ({ day, label: formatDate(starts[0], b.time_zone), times: starts.map((t) => ({ startsAt: t, label: formatClock(t, b.time_zone) })) }))}
          none={`No times are free in the next two weeks. Call ${formatPhone(b.phone)}.`} />
      )}
    </main>
  );
}
