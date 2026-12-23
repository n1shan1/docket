import Link from "next/link";
import { StartDemo } from "@/components/start-demo";
import { TCard } from "@/components/tcard";
import { myBusiness } from "@/lib/session";
import type { Card } from "@/lib/store";

const EXAMPLE = { status: "new", service: "Leak repair", urgency: "emergency", source: "website_form", needs_reply_since: null, follow_ups_stopped: null, next_action: "Call back", next_action_on: "2026-01-01", enquiries: 2, customer: { name: "Dorothy Vance", phone: "", address: null }, team_member: { name: "Caleb Harrow" } } as const;

export default async function Home() {
  const business = await myBusiness();
  const now = new Date();
  const minutes = (n: number) => new Date(now.getTime() - n * 60_000).toISOString();
  const example = { ...EXAMPLE, message: [], appointment: [], id: "example", created_at: minutes(51), last_enquiry_at: minutes(9) } as Card;
  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 content-center gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-20">
      <div>
        <h1 className="text-4xl leading-[1.08] font-extrabold sm:text-6xl">One customer. One lead. Even if they ask twice.</h1>
        <p className="mt-5 max-w-[34rem] text-lg">A lead board for a roofing company. Enquiries from the website form land on one board, repeats join the lead that&rsquo;s already open, and each customer gets a reply at once and follow-ups until a visit is booked.</p>
        <div className="mt-7">
          {business ? <Link href="/demo" className="button text-lg">Open your demo</Link> : <StartDemo />}
        </div>
        <p className="mt-2 text-muted">No sign-up. Be the customer on a phone and watch the owner&rsquo;s board react. It takes about a minute.</p>
      </div>
      <div className="self-center" inert aria-hidden="true">
        <div className="grid grid-cols-2 gap-4 text-[0.9375rem] leading-snug">
          <div className="sheet p-4"><p className="font-semibold">614-555-0157</p><p className="mt-1">Water is coming through the kitchen ceiling right now.</p></div>
          <div className="sheet mt-8 p-4"><p className="font-semibold">(614) 555 0157</p><p className="mt-1">Did you get my message? It&rsquo;s getting worse.</p></div>
        </div>
        <svg viewBox="0 0 400 56" className="block w-full" fill="none" stroke="#1b2024" strokeWidth="2.5"><path d="M100 0v14q0 14 14 14h172q14 0 14-14V0M200 28v22m-8-8 8 8 8-8" /></svg>
        <div className="mx-auto max-w-80 rounded bg-slot p-3 pb-5"><TCard lead={example} today="2026-01-01" now={now} timeZone="UTC" /></div>
      </div>
    </main>
  );
}
