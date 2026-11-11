import Link from "next/link";
import { UserRepository } from "@/db/users";
import { getSession } from "@/lib/auth/session";
import { UserAvatar } from "@/components/dashboard/user-avatar";

export default async function SessionStatus() {
  const session = await getSession();

  if (!session) {
    return (
      <Link
        href="/auth/login"
        className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-border bg-background text-xs font-medium text-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
      >
        Log in
      </Link>
    );
  }

  const user = await UserRepository.findById(session.userId);

  return (
    <div className="flex items-center gap-3">
      <div className="hidden md:flex flex-col items-end gap-0.5">
        {user?.name ? (
          <span className="text-sm font-medium text-foreground">
            {user.name}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">
            {user?.email ?? "User"}
          </span>
        )}
        <Link
          href="/auth/logout"
          className="text-xs text-muted-foreground hover:text-destructive underline underline-offset-2"
        >
          Log out
        </Link>
      </div>
      <UserAvatar
        name={user?.name ?? null}
        email={user?.email ?? null}
        picture={user?.picture ?? null}
      />
    </div>
  );
}
