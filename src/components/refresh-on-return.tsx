"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Shows what's new when someone comes back to this tab and, with "every", at that interval in milliseconds while they look at it. */
export function RefreshOnReturn({ every }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    document.addEventListener("visibilitychange", refresh);
    const timer = every && setInterval(refresh, every);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      if (timer) clearInterval(timer);
    };
  }, [router, every]);
  return null;
}
