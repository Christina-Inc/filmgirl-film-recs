import { connection } from "next/server";
import { ownerLogin, startSession } from "@/lib/auth";

// Local development only: signs in as the owner without GitHub.
export async function GET(req: Request) {
  await connection();
  const dev = process.env.DEV_OWNER_LOGIN;
  if (process.env.NODE_ENV === "production" || !dev || dev.toLowerCase() !== ownerLogin()) {
    return new Response("Not found", { status: 404 });
  }
  await startSession(dev);
  return Response.redirect(new URL("/admin", req.url), 302);
}
