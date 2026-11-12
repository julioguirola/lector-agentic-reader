import { Button } from "@/components/ui/button";
import { GoogleSignInButton } from "@/components/google-signin-button";
import { getSession } from "@/lib/auth/session";

export default async function AuthButton() {
  const session = await getSession();

  if (session) {
    return (
      <a href="/auth/logout" className="block w-full">
        <Button variant="outline" size="sm" className="w-full">
          Log out
        </Button>
      </a>
    );
  }

  return <GoogleSignInButton />;
}
