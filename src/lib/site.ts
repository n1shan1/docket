import "server-only";
import { headers } from "next/headers";

/** The address the visitor used, such as https://docket.nishantdev.online. For links that leave the screen, like a printed code. */
export async function siteAddress() {
  const host = (await headers()).get("host") ?? "localhost";
  return `${/^(localhost|127\.)/.test(host) ? "http" : "https"}://${host}`;
}
