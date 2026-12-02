import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";

export async function GET(req: Request) {
  const clientId = process.env.AUTH_GITHUB_ID;
  if (!clientId) return new Response("GitHub login is not configured (AUTH_GITHUB_ID).", { status: 500 });
  const state = randomBytes(16).toString("hex");
  (await cookies()).set("fg_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  const origin = new URL(req.url).origin;
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", `${origin}/api/auth/callback`);
  url.searchParams.set("scope", "read:user");
  url.searchParams.set("state", state);
  url.searchParams.set("allow_signup", "false");
  return Response.redirect(url, 302);
}
