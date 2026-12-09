import type { Metadata } from "next";
import "./globals.css";
import "./refinement.css";
import "./ux.css";
import "./research-workflow.css";
import "./csv-source.css";
export const metadata: Metadata = {
  title: "Radar | Plataforma de pesquisa",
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
      <body>{children}</body>
    </html>
  );
}
