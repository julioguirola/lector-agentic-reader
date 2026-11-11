import Link from "next/link";
import { Button } from "@/components/ui/button";

export function GoogleSignInButton() {
  return (
    <Link href="/auth/login">
      <Button variant="outline" size="sm" className="w-full">
        Log in with Google
      </Button>
    </Link>
  );
}
