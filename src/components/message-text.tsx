import Link from "next/link";
import { Fragment } from "react";
import { BOOKING_LINK } from "@/lib/words";

/** A message with its booking link. A real WhatsApp message or email would show the full address or a button. */
export function MessageText({ body, link }: { body: string; link?: string }) {
  return body.replace("[free times]", "").split(BOOKING_LINK).map((part, i) => (
    <Fragment key={i}>{i > 0 && (link ? <Link href={link} className="link inline-block py-0.5 font-semibold">open booking page</Link> : "open booking page")}{i > 0 && "."}{part}</Fragment>
  ));
}
