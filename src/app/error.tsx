"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-16 sm:px-6">
      <h1 className="text-3xl font-extrabold">Something went wrong</h1>
      <p className="mt-3">Your leads are safe. Try loading the page again.</p>
      <button type="button" className="button mt-5" onClick={reset}>Try again</button>
    </main>
  );
}
