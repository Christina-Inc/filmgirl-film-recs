import { cookies } from "next/headers";
import { ownerLogin, startSession } from "@/lib/auth";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const expected = jar.get("fg_oauth_state")?.value;
  jar.delete("fg_oauth_state");
  if (!code || !state || state !== expected) return new Response("Invalid login state. Try again.", { status: 400 });

  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.AUTH_GITHUB_ID,
      client_secret: process.env.AUTH_GITHUB_SECRET,
      code,
      redirect_uri: `${url.origin}/api/auth/callback`,
    }),
  });
  const token = (await tokenRes.json()) as { access_token?: string };
  if (!token.access_token) return new Response("GitHub login failed.", { status: 400 });

  const userRes = await fetch("https://api.github.com/user", {
    headers: { authorization: `Bearer ${token.access_token}`, accept: "application/vnd.github+json" },
  });
  const user = (await userRes.json()) as { login?: string };
  if (!user.login || user.login.toLowerCase() !== ownerLogin()) {
    return new Response("This site only has one admin, and it isn't this account.", { status: 403 });
  }
  await startSession(user.login);
  return Response.redirect(new URL("/admin", url.origin), 302);
}
