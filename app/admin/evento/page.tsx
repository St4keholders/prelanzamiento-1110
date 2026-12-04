import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminShell } from "@/components/AdminShell";
import { EventoClient } from "@/components/admin/evento/EventoClient";
import { LiveError } from "@/lib/live/engine";
import { getLive } from "@/lib/live/server";
import type { LiveData } from "@/lib/live/types";
import { isAdmin } from "@/lib/session";

async function Content() {
  if (!(await isAdmin())) redirect("/admin/login");
  let data: LiveData | null = null;
  let error: string | null = null;
  try {
    data = await getLive();
  } catch (err) {
    error = err instanceof LiveError ? err.message : "No se pudo cargar el evento. Recarga la página.";
    if (!(err instanceof LiveError)) console.error(err);
  }
  return (
    <AdminShell>
      <EventoClient initial={data} initialError={error} />
    </AdminShell>
  );
}

export default function AdminEventoPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-muted">Cargando evento…</div>}>
      <Content />
    </Suspense>
  );
}
