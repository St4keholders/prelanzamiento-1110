import type { Metadata } from "next";
import { Screen } from "@/components/live/Screen";

export const metadata: Metadata = {
  title: "Pantalla · La Liga de las Ardillas",
  robots: { index: false, follow: false },
};

export default function PantallaPage() {
  return <Screen />;
}
