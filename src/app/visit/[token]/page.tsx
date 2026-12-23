import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { Visit } from "@/components/visit";
import { formatPhone } from "@/lib/phone";
import { getVisit } from "@/lib/visit";
import { isOpen } from "@/lib/words";

// The address of this page is private, so it's kept out of search engines and out of other sites' logs.
export const metadata: Metadata = { title: "Your visit", robots: { index: false }, referrer: "no-referrer" };

/** Anyone with the link can choose, change or cancel this one visit. */
export default async function VisitPage({ params, searchParams }: PageProps<"/visit/[token]">) {
  const { token } = await params;
  const page = await getVisit(token);
  if (!page) notFound();
  const { business: b, visit } = page;
  const asOwner = page.mine && (await searchParams).by === "owner";
  const open = isOpen(page.status);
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
      <Visit page={page} token={token} asOwner={asOwner} />
    </main>
  );
}
