"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** A card that hangs on a door knob. It swings like a pendulum when it comes into view, and with "brush" also when a pointer moves past. */
export function Hanger({ children, className = "", brush: brushed = false }: { children: ReactNode; className?: string; /** Not for a card with a form on it: that has to hold still. */ brush?: boolean }) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = card.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let angle = 0, speed = 0, then = 0, frame = 0, x = 0;
    const step = (now: number) => {
      const seconds = Math.min(0.03, (now - then) / 1000 || 0.016);
      then = now;
      speed += (-34 * angle - (brushed ? 2 : 4) * speed) * seconds; // Gravity, then the knob's friction.
      angle += speed * seconds;
      const still = Math.abs(angle) < 0.05 && Math.abs(speed) < 0.3;
      el.style.transform = still ? "" : `rotate(${angle.toFixed(3)}deg)`;
      frame = still ? 0 : requestAnimationFrame(step);
    };
    const push = (by: number) => { speed = Math.max(-60, Math.min(60, speed + by)); if (!frame) { then = 0; frame = requestAnimationFrame(step); } };
    const arrival = new IntersectionObserver(([e]) => { if (e.isIntersecting) { arrival.disconnect(); push(brushed ? 38 : 24); } }, { threshold: 0.35 });
    arrival.observe(el);
    const enter = (e: PointerEvent) => { x = e.clientX; };
    const brush = (e: PointerEvent) => { if (e.pointerType === "mouse") push((x - e.clientX) * 0.22); x = e.clientX; };
    if (brushed) { el.addEventListener("pointerenter", enter); el.addEventListener("pointermove", brush); }
    return () => { cancelAnimationFrame(frame); arrival.disconnect(); el.removeEventListener("pointerenter", enter); el.removeEventListener("pointermove", brush); };
  }, [brushed]);
  return (
    <div className={`hanger ${className}`}>
      <svg className="hanger-knob" viewBox="0 0 80 80" aria-hidden="true">
        <defs><radialGradient id="knob" cx="38%" cy="30%" r="75%"><stop offset="0" stopColor="#fff" /><stop offset=".35" stopColor="#c3ccd3" /><stop offset="1" stopColor="#56636d" /></radialGradient></defs>
        <circle cx="40" cy="40" r="39" fill="#8d99a2" /><circle cx="40" cy="40" r="36.5" fill="#aab4bc" /><circle cx="40" cy="41" r="28" fill="#4a565f" /><circle cx="40" cy="39" r="27" fill="url(#knob)" />
      </svg>
      <div ref={card} className="hanger-swing"><div className="hanger-card">{children}</div></div>
    </div>
  );
}
