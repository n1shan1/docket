import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EnquiryForm } from "@/components/enquiry-form";
import { admin } from "@/lib/admin";
import { formatPhone } from "@/lib/phone";
import { myBusiness } from "@/lib/session";

export const metadata: Metadata = { title: "Ask for a visit", robots: { index: false } };

/** Public. Anyone with the address can send an enquiry. */
export default async function EnquirePage({ params }: PageProps<"/enquire/[form]">) {
  const { form } = await params;
  if (!/^[0-9a-f-]{36}$/.test(form)) notFound();
  const [{ data: business }, mine] = await Promise.all([admin().from("business").select("name, phone, services").eq("form_id", form).maybeSingle().throwOnError(), myBusiness()]);
  if (!business) notFound();
  const demo = mine?.form_id === form;
  const phone = formatPhone(business.phone);
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:px-6">
      {demo && <Link href="/pipeline" className="link inline-flex min-h-11 items-center">Lead board</Link>}
      <p className="font-semibold">{business.name}</p>
      <h1 className="text-4xl font-extrabold">Tell us about your roof</h1>
      <p className="mt-2 mb-6 text-lg">Or call <a href={`tel:${business.phone}`} className="link font-semibold whitespace-nowrap">{phone}</a>.</p>
      <EnquiryForm form={form} services={business.services} phone={phone} demo={demo} />
    </main>
  );
}
