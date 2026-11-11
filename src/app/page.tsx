import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";

export default async function Home() {
  const session = await getSession();

  if (session) {
    redirect("/dashboard");
  }

  return (
    <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
        <div className="flex flex-col items-center gap-4">
          <h1 className="text-2xl font-bold text-foreground dark:text-white">
            Lector
          </h1>
          <p className="text-muted-foreground dark:text-muted-foreground">
            Log in to access your panel.
          </p>
        </div>
        <form action="/auth/login" method="GET">
          <Button type="submit" className="w-full">
            Log in with Google
          </Button>
        </form>
      </main>
    </div>
  );
}
