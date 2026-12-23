import { hasKey } from "@/lib/keys";
import { sendDue } from "@/lib/send-due";

/** For hosts that stop the server between requests. Have their scheduler call this every minute. */
export async function GET(request: Request) {
  if (!hasKey(request, process.env.CRON_KEY)) return Response.json({ error: "The key is wrong." }, { status: 401 });
  return Response.json(await sendDue(), { headers: { "Cache-Control": "no-store" } });
}
