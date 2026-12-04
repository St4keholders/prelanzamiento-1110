import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BadgesClient, type Badge } from "@/components/admin/escarapelas/BadgesClient";
import { badgeName } from "@/lib/badge-name";
import { isAdmin } from "@/lib/session";
import { getAdminMesas } from "@/lib/teams-admin";

export const metadata: Metadata = { title: "Escarapelas · Panel Admin 1110", robots: { index: false, follow: false } };

async function Content() {
  if (!(await isAdmin())) redirect("/admin/login");
  const { teams } = await getAdminMesas();
  const badges: Badge[] = teams
    .slice()
    .sort((a, b) => a.tableNumber - b.tableNumber)
    .flatMap((t) =>
      t.members.map((m) => ({
        id: m.participantId,
        name: badgeName(m.name),
        fullName: m.name,
        squirrel: m.squirrel,
        color: t.colorHex,
        table: t.tableNumber,
        teamName: t.name,
      })),
    );
  return <BadgesClient badges={badges} />;
}

export default function EscarapelasPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-muted">Cargando personajes…</div>}>
      <Content />
    </Suspense>
  );
}
