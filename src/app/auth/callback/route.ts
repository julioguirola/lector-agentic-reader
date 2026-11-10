import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { oauth2Client } from "@/lib/auth/google";
import { google } from "googleapis";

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

  logger.info(`Datos de usuario de Google: ${JSON.stringify(data, null, 2)}`);

  return NextResponse.redirect(
    `${origin}/?user=${encodeURIComponent(data.email ?? "")}`,
  );
}
