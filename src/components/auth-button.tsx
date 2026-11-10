import Link from "next/link";
import { Button } from "@/components/ui/button";
import { GoogleSignInButton } from "@/components/google-signin-button";
import { getSession } from "@/lib/auth/session";

export default async function AuthButton() {
  const session = await getSession();

  if (session) {
    return (
      <Link href="/auth/logout">
        <Button variant="outline" size="sm" className="w-full">
          Cerrar sesión
        </Button>
      </Link>
    );
  }

  return <GoogleSignInButton />;
}
