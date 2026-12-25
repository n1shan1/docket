import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Hanger } from "@/components/hanger";
import { ReviewChoices } from "@/components/review-choices";
import { formatPhone } from "@/lib/phone";
import { getReview } from "@/lib/reviews";

// The address of this page is private, so it's kept out of search engines and out of other sites' logs.
export const metadata: Metadata = { title: "Your review", robots: { index: false }, referrer: "no-referrer" };

/** The same page for every customer. */
export default async function ReviewPage({ params }: PageProps<"/review/[token]">) {
  const { token } = await params;
  const page = await getReview(token);
  if (!page) notFound();
  const { business: b, lead } = page;
  return (
    <main className="w-full flex-1 overflow-x-clip px-4 pt-8 sm:px-6">
      <Hanger className="mx-auto max-w-[42rem]">
        <p className="font-semibold">{b.name}</p>
        <h1 className="text-4xl leading-tight font-extrabold break-words sm:text-5xl">Your {lead.service.toLowerCase()} is done</h1>
        <p className="mt-2 mb-7 max-w-[34rem] text-lg">Would you write an honest review? Good or bad, it helps others choose. You can use both sides, one or neither.</p>
        <ReviewChoices from={{ token, helped: !!page.help_at }} business={b.name} phone={formatPhone(b.phone)} googleUrl={b.review_url} />
      </Hanger>
    </main>
  );
}
