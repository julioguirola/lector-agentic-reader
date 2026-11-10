import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { oauth2Client } from "@/lib/auth/google";
import { google } from "googleapis";
import { UserRepository } from "@/db/users";
import { createSession } from "@/lib/auth/session";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const error = searchParams.get("error");

  if (error) {
    return NextResponse.redirect(`${origin}/?error=${error}`);
  }

  if (!code) {
    return NextResponse.redirect(`${origin}/?error=no_code`);
  }

  const { tokens } = await oauth2Client.getToken(code);
  oauth2Client.setCredentials(tokens);

  const oauth2 = google.oauth2({ auth: oauth2Client, version: "v2" });
  const { data } = await oauth2.userinfo.get();

  const email = data.email ?? "";
  const googleId = data.id ?? "";

  logger.info(`Datos de usuario de Google: ${JSON.stringify(data, null, 2)}`);

  const userRepo = new UserRepository();

  const existingUser = await userRepo.findByEmail(email);
  let userId: string;

  if (existingUser) {
    userId = existingUser.id;
  } else {
    const newUser = await userRepo.createUser({
      googleId,
      email,
      verifiedEmail: data.verified_email ?? false,
      name: data.name ?? null,
      givenName: data.given_name ?? null,
      familyName: data.family_name ?? null,
      picture: data.picture ?? null,
    });
    userId = newUser.id;
  }

  await userRepo.createSession({
    userId,
    ipAddress:
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      undefined,
    userAgent: request.headers.get("user-agent") ?? undefined,
  });

  await createSession(userId);

  return NextResponse.redirect(`${origin}/?user=${encodeURIComponent(email)}`);
}
