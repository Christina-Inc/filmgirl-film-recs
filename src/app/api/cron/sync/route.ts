import { getDb } from "@/db";
import { isAuthorizedCron } from "@/lib/cron";
import { runScheduledSync } from "@/lib/sync";

export const maxDuration = 300;

export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) return new Response("Unauthorized", { status: 401 });
  const result = await runScheduledSync(await getDb());
  return Response.json(result);
}
