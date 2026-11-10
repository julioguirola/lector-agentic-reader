import { NextResponse } from "next/server";
import { deleteSession } from "@/lib/auth/session";

export async function GET() {
  await deleteSession();
  const origin = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  return NextResponse.redirect(`${origin}/`);
}
