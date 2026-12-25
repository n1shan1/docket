import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Hanger } from "@/components/hanger";
import { ReviewChoices } from "@/components/review-choices";
import { formatPhone } from "@/lib/phone";
import { getByCode, isPlace } from "@/lib/reviews";

export const metadata: Metadata = { title: "Your review", robots: { index: false } };

/** Where a printed code leads. It offers the same two choices as the page in the message. */
export default async function CodePage({ params }: PageProps<"/r/[code]/[place]">) {
  const { code, place } = await params;
  const b = isPlace(place) ? await getByCode(code) : null;
  if (!b || !isPlace(place)) notFound();
  return (
    <main className="w-full flex-1 overflow-x-clip px-4 pt-8 sm:px-6">
      <Hanger className="mx-auto max-w-[42rem]">
        <p className="font-semibold">{b.name}</p>
        <h1 className="text-4xl leading-tight font-extrabold sm:text-5xl">Did we work on your house?</h1>
        <p className="mt-2 mb-7 max-w-[34rem] text-lg">Would you write an honest review? Good or bad, it helps others choose. You can use both sides, one or neither.</p>
        <ReviewChoices from={{ code, place, form: b.form_id }} business={b.name} phone={formatPhone(b.phone)} googleUrl={b.review_url} />
      </Hanger>
    </main>
  );
}
