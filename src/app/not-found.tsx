import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-16 sm:px-6">
      <h1 className="text-3xl font-extrabold">This page isn&rsquo;t here</h1>
      <p className="mt-3">The address may be wrong, or it belonged to a demo that has been deleted.</p>
      <Link href="/" className="button mt-5">Go to the start</Link>
    </main>
  );
}
