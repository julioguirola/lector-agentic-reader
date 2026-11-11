import Link from "next/link";
import { UserRepository } from "@/db/users";
import { getSession } from "@/lib/auth/session";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export default async function SessionStatus() {
  const session = await getSession();

  if (!session) {
    return (
      <Link
        href="/auth/login"
        className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-border bg-background text-xs font-medium text-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
      >
        Iniciar sesión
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
            {user?.email ?? "Usuario"}
          </span>
        )}
        <Link
          href="/auth/logout"
          className="text-xs text-muted-foreground hover:text-destructive underline underline-offset-2"
        >
          Cerrar sesión
        </Link>
      </div>
      <Avatar className="size-8">
        {user?.picture ? (
          <AvatarImage src={user.picture} alt="Perfil" />
        ) : (
          <AvatarFallback>
            {(user?.name ?? user?.email ?? "U")
              .split(" ")
              .map((part) => part[0])
              .join("")
              .toUpperCase()
              .slice(0, 2)}
          </AvatarFallback>
        )}
      </Avatar>
    </div>
  );
}
