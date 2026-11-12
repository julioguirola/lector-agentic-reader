import { Button } from "@/components/ui/button";

export function GoogleSignInButton() {
  return (
    <a href="/auth/login" className="block w-full">
      <Button variant="outline" size="sm" className="w-full">
        Log in with Google
      </Button>
    </a>
  );
}
