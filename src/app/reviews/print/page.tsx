import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/header";
import { PrintButton } from "@/components/print-button";
import { QrCode } from "@/components/qr-code";
import { formatPhone } from "@/lib/phone";
import { isPlace, PLACES } from "@/lib/reviews";
import { myBusiness } from "@/lib/session";
import { siteAddress } from "@/lib/site";
import "./print.css";

export const metadata: Metadata = { title: "Print the code", robots: { index: false } };

const HOW = { door: "Print on card, cut along the lines and hang one on the door when you leave.", invoice: "Cut into four strips and add one to each invoice.", van: "One large code for the side or the back door of a van." };
const COPIES = { door: 2, invoice: 4, van: 1 };

export default async function PrintPage({ searchParams }: PageProps<"/reviews/print">) {
  const [business, { for: chosen }, site] = await Promise.all([myBusiness(), searchParams, siteAddress()]);
  if (!business) redirect("/");
  const place = isPlace(chosen) ? chosen : "door";
  const url = `${site}/r/${business.review_code}/${place}`;
  const phone = formatPhone(business.phone);
  const code = <QrCode url={url} className="piece-code" />;
  const address = <p className="piece-address">{url.replace(/^https?:\/\//, "")}</p>;
  const concept = <p className="piece-concept">Concept project. This company is invented.</p>;
  return (
    <>
      <Header business={business} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <div className="no-print">
          <Link href="/reviews" className="link inline-flex min-h-11 items-center">Reviews</Link>
          <h1 className="text-3xl font-extrabold">Print the code</h1>
          <p className="mt-1 max-w-[44rem] text-lg">Whoever scans it sees the same page as in the message. You see how often it was opened from each place.</p>
          <nav aria-label="For" className="mt-4 flex flex-wrap gap-2">
            {Object.entries(PLACES).map(([key, label]) => <Link key={key} href={`/reviews/print?for=${key}`} scroll={false} aria-current={place === key ? "page" : undefined} className={`button ${place === key ? "" : "quiet"}`}>{label}</Link>)}
          </nav>
          <div className="mt-4 mb-6 flex flex-wrap items-center gap-x-6 gap-y-3"><PrintButton /><p>{HOW[place]} Letter paper.</p></div>
          <p className="mb-6 max-w-[44rem] text-muted">This code belongs to your demo. It stops working when the demo is deleted, within 25 hours.</p>
        </div>
        <div className={`letter ${place}`}>
          {Array.from({ length: COPIES[place] }, (_, i) => (
            <article key={i} aria-hidden={i > 0} className="piece">
              {place === "door" ? <>
                <div className="piece-hole" />
                <h2>We worked on your house today.</h2>
                {code}
                <p className="piece-ask">Scan it to write an honest review on Google, or to tell only us what isn&rsquo;t right.</p>
                {address}
                <p className="piece-name">{business.name}<br />{phone}</p>
                {concept}
              </> : <>
                {code}
                <div>
                  <h2>{place === "van" ? "Did we work on your house?" : "How was our work?"}</h2>
                  <p className="piece-ask">Scan it to write an honest review on Google, or to tell only us what isn&rsquo;t right.</p>
                  {address}
                  <p className="piece-name">{business.name}{place === "van" ? <br /> : ", "}{phone}</p>
                  {concept}
                </div>
              </>}
            </article>
          ))}
        </div>
      </main>
    </>
  );
}
