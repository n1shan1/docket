import Link from "next/link";
import { Fragment } from "react";
import { BOOKING_LINK, REVIEW_LINK } from "@/lib/words";

/** A message with its link. A real WhatsApp message or email would show the full address or a button. */
export function MessageText({ body, booking, review }: { body: string; booking?: string; review?: string }) {
  return body.replace("[free times]", "").split(/(\[(?:booking|review) link\])/).map((part, i) => {
    const [href, label] = part === BOOKING_LINK ? [booking, "open booking page"] : part === REVIEW_LINK ? [review, "open review page"] : [];
    return <Fragment key={i}>{label ? <>{href ? <Link href={href} className="link inline-block py-0.5 font-semibold">{label}</Link> : label}.</> : part}</Fragment>;
  });
}
