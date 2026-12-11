import Radar from "@/components/radar";

const titles: Record<string, string> = {
  login: "Entrar",
  "reset-password": "Redefinir senha",
  dashboard: "Início",
  analyses: "Minhas análises",
  "analyses/new": "Nova análise",
  projects: "Projetos",
  datasets: "Base de dados",
  activity: "Minha atividade",
  documentation: "Documentação",
  profile: "Meu perfil",
  compare: "Comparar análises",
  admin: "Administração",
  "admin/analyses": "Análises administrativas",
  "admin/datasets": "Datasets administrativos",
  "admin/users": "Usuários",
  "admin/jobs": "Fila de análises",
  "admin/audit": "Auditoria",
  "admin/system": "Sistema",
};

export async function generateMetadata({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params;
  const route = path.join("/");
  const title = Object.hasOwn(titles, route) ? titles[route] : (
    /^admin\/analyses\/[^/]+$/.test(route) ? "Resultado administrativo" :
    /^analyses\/[^/]+$/.test(route) ? "Resultados da análise" :
    /^studies\/[^/]+$/.test(route) ? "Finalizar estudo" : undefined
  );
  return title ? { title: `${title} | Radar de Ódio Online` } : {};
}

export default function Page() {
  return <Radar />;
}
