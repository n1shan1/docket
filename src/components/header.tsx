import Link from "next/link";

export function Header({ form }: { form: string }) {
  return (
    <header className="bg-ink text-white">
      <div className="mx-auto flex w-full max-w-[90rem] flex-wrap items-center justify-between gap-x-6 px-4 py-1.5 sm:px-6">
        <Link href="/pipeline" className="inline-flex min-h-11 items-center font-extrabold underline-offset-4 hover:underline">Harrow & Pike Roofing</Link>
        <Link href={`/enquire/${form}`} className="link inline-flex min-h-11 items-center">Enquiry form</Link>
      </div>
    </header>
  );
}
