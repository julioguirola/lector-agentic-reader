import { NextResponse } from "next/server";
import { oauth2Client } from "@/lib/auth/google";

export async function GET() {
  const authUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: ["openid", "email", "profile"],
    prompt: "consent",
  });
  return NextResponse.redirect(authUrl);
}
