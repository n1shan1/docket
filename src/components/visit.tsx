import { calendar } from "@/lib/calendar";
import { formatPhone } from "@/lib/phone";
import type { VisitPage } from "@/lib/visit";
import { formatClock, formatDate, formatVisit, isOpen, todayIn } from "@/lib/words";
import { VisitPicker } from "./visit-picker";

/** One visit: choose, change or cancel it. Nothing if the lead is closed. */
export async function Visit({ page, token, asOwner, daysShown }: { page: VisitPage; token: string; asOwner: boolean; daysShown?: number }) {
  const { business: b, visit, past, now } = page;
  const open = isOpen(page.status);
  const days = Map.groupBy(open ? await calendar().freeTimes(b.id) : [], (t) => todayIn(b.time_zone, new Date(t)));
  const zone = new Intl.DateTimeFormat("en-US", { timeZone: b.time_zone, timeZoneName: "longGeneric" }).formatToParts(now).find((p) => p.type === "timeZoneName")!.value;
  return (
    <>
      {past && <p className="sheet mb-6 p-4">The last visit was on {formatVisit(past.starts_at, b.time_zone)}.</p>}
      {open && (
        <VisitPicker token={token} asOwner={asOwner} zone={zone} daysShown={daysShown}
          current={visit && { startsAt: visit.starts_at, label: formatVisit(visit.starts_at, b.time_zone), who: visit.team_member.name }}
          days={[...days].map(([day, starts]) => ({ day, label: formatDate(starts[0], b.time_zone), times: starts.map((t) => ({ startsAt: t, label: formatClock(t, b.time_zone) })) }))}
          none={`No times are free in the next two weeks. Call ${formatPhone(b.phone)}.`} />
      )}
    </>
  );
}
