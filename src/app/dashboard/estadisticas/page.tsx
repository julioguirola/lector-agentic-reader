import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { EstadisticasClient } from "./client-stats";

export default async function EstadisticasPage() {
  const session = await getSession();
  if (!session) {
    redirect("/auth/login");
  }

  return <EstadisticasClient />;
}
