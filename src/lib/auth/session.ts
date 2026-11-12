import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { logger } from "@/lib/logger";

const cookieName = "session";

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 7,
};

function getSecret() {
  const key = process.env.SECRET_KEY;

  if (!key) {
    throw new Error("SECRET_KEY environment variable is required");
  }

  return new TextEncoder().encode(key);
}

export async function createSessionToken(userId: string) {
  return new SignJWT({ userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecret());
}

export { cookieName as sessionCookieName };

export async function getSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(cookieName)?.value;

  if (!token) {
    return null;
  }

  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload as { userId: string };
  } catch (error) {
    logger.warn({ err: error }, "Failed to verify session token");
    return null;
  }
}
