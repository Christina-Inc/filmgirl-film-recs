import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { sealData, unsealData } from "iron-session";

const COOKIE = "fg_session";
const MAX_AGE = 60 * 60 * 24 * 30;

type Session = { login?: string };

function secret() {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be at least 32 characters");
  return "dev-only-session-secret-change-me-0123456789";
}

export function ownerLogin() {
  return (process.env.OWNER_GITHUB_LOGIN ?? "").toLowerCase();
}

export async function getSession(): Promise<Session> {
  // Session checks compare against the clock, so they always run at request time.
  await connection();
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return {};
  try {
    return await unsealData<Session>(raw, { password: secret(), ttl: MAX_AGE });
  } catch {
    return {};
  }
}

export async function isOwner(): Promise<boolean> {
  const { login } = await getSession();
  return !!login && !!ownerLogin() && login.toLowerCase() === ownerLogin();
}

export class NotOwnerError extends Error {
  constructor() {
    super("Owner login required");
  }
}

/** Throws unless the request comes from the owner. Call at the top of every owner-only server action. */
export async function requireOwner() {
  if (!(await isOwner())) throw new NotOwnerError();
}

export async function startSession(login: string) {
  const sealed = await sealData({ login } satisfies Session, { password: secret(), ttl: MAX_AGE });
  (await cookies()).set(COOKIE, sealed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}
