import type { Metadata } from "next";
import RouteFocus from "@/components/route-focus";
import "./globals.css";
import "./refinement.css";
import "./ux.css";
import "./research-workflow.css";
import "./csv-source.css";
import "./research-identity.css";
export const metadata: Metadata = {
  title: "Radar de Ódio Online | Plataforma de pesquisa",
  description:
    "Análise de dados sobre discurso online. Ciência, contexto e interpretação humana.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body><RouteFocus />{children}</body>
    </html>
  );
}
