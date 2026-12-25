import Link from "next/link";
import { businessNow, type Business } from "@/lib/session";
import { formatTime } from "@/lib/words";

export function Header({ business: b }: { business: Business }) {
  return (
    <header className="bg-ink text-white">
      <div className="mx-auto flex w-full max-w-[90rem] flex-wrap items-center justify-between gap-x-6 px-4 py-1.5 sm:px-6">
        <Link href="/pipeline" className="inline-flex min-h-11 items-center font-extrabold underline-offset-4 hover:underline">Harrow & Pike Roofing</Link>
        {!!b.clock_ahead_seconds && <p className="text-sm">Demo clock: {formatTime(businessNow(b).toISOString(), b.time_zone)}</p>}
        <nav aria-label="Demo" className="flex gap-4 sm:gap-5">
          <Link href="/reviews" className="link inline-flex min-h-11 items-center">Reviews</Link>
          <Link href="/demo" className="link inline-flex min-h-11 items-center">Split screen</Link>
          <Link href={`/enquire/${b.form_id}`} className="link inline-flex min-h-11 items-center">Enquiry form</Link>
        </nav>
      </div>
    </header>
  );
}
