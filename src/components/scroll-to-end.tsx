"use client";

import { useEffect, useRef } from "react";

/** Keeps the newest message in view, by scrolling the box it sits in and never the page. */
export function ScrollToEnd({ count }: { count: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const box = ref.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [count]);
  return <span ref={ref} />;
}
