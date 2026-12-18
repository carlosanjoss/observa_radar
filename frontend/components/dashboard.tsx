"use client";
import {
  useEffect,
  useState,
  useCallback,
  useId,
  cloneElement,
  isValidElement,
  type FormEvent,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Radar as RadarIcon,
  House,
  Plus,
  ChartNoAxesCombined,
  Database,
  Activity,
  BookOpen,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Search,
  ChevronDown,
  LogOut,
  Settings2,
  Users,
  Layers3,
  Clock3,
  Check,
  Loader2,
  AlertCircle,
  FileText,
  Network,
  Quote,
  ScanText,
  SlidersHorizontal,
  FlaskConical,
  Download,
  Play,
  RefreshCw,
  X,
  CheckCircle2,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { api, post, list, ApiError } from "@/lib/api";
import { Button } from "./ui/button";
import ResultCharts from "./result-charts";
import ResetPassword from "./reset-password";
import { methodNames } from "@/lib/result-export";
import {
  User,
  methods,
  labels,
  parameterDefaults,
  defaultStopwords,
  date,
  Empty,
  Notice,
  Status,
  Field,
  Logo,
  Heading,
  Pagination,
  DataTable,
  ResultBlocks,
} from "./shared";
export function Dashboard({ user, admin }: { user: User; admin: boolean }) {
  const [runs, setRuns] = useState<any[]>([]);
  const [datasets, setDatasets] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    Promise.all([
      api(admin ? "/admin/analyses" : "/analyses"),
      api("/datasets"),
      api(admin ? "/admin/dashboard" : "/dashboard"),
    ])
      .then(([a, d, s]) => {
        setRuns(list(a));
        setDatasets(list(d));
        setStats(s);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [admin]);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            {admin ? "CONTROLE OPERACIONAL" : "SEU ESPAÇO DE DESCOBERTAS"}
          </span>
          <h1>
            {admin
              ? "Visão geral da plataforma"
              : `Olá, ${user.name.split(" ")[0]}!`}
          </h1>
          <p>
            {admin
              ? "Acompanhe a operação, os acessos e a atividade científica."
              : "Acompanhe suas análises e continue de onde parou."}
          </p>
        </div>
        <Button asChild>
          <Link href={admin ? "/admin/users" : "/analyses/new"}>
            <Plus size={18} />
            {admin ? "Gerenciar usuários" : "Nova análise"}
          </Link>
        </Button>
      </div>
      {error && <Notice>{error}</Notice>}
      {loading && <p role="status">Carregando suas análises e bases…</p>}
      <div className="stats-grid dashboard-summary" aria-busy={loading}>
        {[
          [
            ChartNoAxesCombined,
            "Análises realizadas",
            stats?.analyses ?? runs.length,
            "Histórico de pesquisa",
          ],
          [
            Database,
            "Bases de dados disponíveis",
            datasets.length,
            "Bases de dados autorizadas",
          ],
          [
            Activity,
            "Em processamento",
            (stats?.statuses?.queued ?? 0) + (stats?.statuses?.running ?? 0),
            "Fila e execução",
          ],
          [
            CheckCircle2,
            "Análises concluídas",
            stats?.statuses?.completed ?? 0,
            "Resultados disponíveis",
          ],
        ].map(([Icon, label, value, caption]: any) => (
          <div className="stat-card" key={label}>
            <span className="stat-label">
              {label}
              <Icon size={19} />
            </span>
            <strong>{loading ? "—" : value}</strong>
            <small>{caption}</small>
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel recent">
          <div className="panel-title">
            <h2>Análises recentes</h2>
            <Link href={admin ? "/admin/analyses" : "/analyses"}>
              Ver todas <ArrowRight size={14} />
            </Link>
          </div>
          {loading ? <p className="ux-loading">Buscando análises recentes…</p> : runs.length ? (
            runs.slice(0, 4).map((r) => (
              <Link
                className="analysis-row"
                href={"/analyses/" + r.id}
                key={r.id}
              >
                <span className="method-icon">
                  <ChartNoAxesCombined size={20} />
                </span>
                <div>
                  <strong>{r.name || r.analysis_type}</strong>
                  <small>
                    {methodNames[r.analysis_type] || r.analysis_type} ·{" "}
                    {date(r.created_at)}
                  </small>
                </div>
                <Status value={r.status} />
                <ArrowRight size={16} />
              </Link>
            ))
          ) : (
            <Empty
              title="Crie sua primeira análise"
              text="Comece em Nova análise: escolha a base, confira os textos e selecione o método. Você poderá revisar tudo antes de executar."
              icon={ChartNoAxesCombined}
            />
          )}
        </section>
        <section className="panel source-overview">
          <div className="panel-title">
            <h2>Suas bases de dados</h2>
            <Database size={18} />
          </div>
          {loading ? <p className="ux-loading">Consultando bases autorizadas…</p> : datasets.length ? (
            datasets.slice(0, 3).map((d) => (
              <Link key={d.id} href="/datasets" className="source-overview-row">
                <span className="source-symbol">
                  <Database size={20} />
                </span>
                <div>
                  <strong>{d.display_name || d.name}</strong>
                  <small>Disponível para consulta e análise</small>
                </div>
                <ArrowRight size={16} />
              </Link>
            ))
          ) : (
            <Empty
              title="Nenhuma base autorizada"
              text="As bases liberadas para sua conta aparecerão aqui."
            />
          )}
          <div className="source-overview-note">
            <ShieldCheck size={16} />
            <span>Consulta em leitura. Dados originais preservados.</span>
          </div>
        </section>
      </div>
      <details className="method-discovery" open={!loading && runs.length === 0}>
      <summary>Escolher uma análise pela pergunta de pesquisa <ChevronDown size={18}/></summary>
      <div className="section-heading">
        <div>
          <h2>O que você quer investigar?</h2>
          <p>Escolha uma perspectiva para começar uma nova análise.</p>
        </div>
        <span className="subtle">{methods.length} famílias de análise</span>
      </div>
      <div className="method-grid overview">
        {methods.map((m) => (
          <Link
            href={"/analyses/new?method=" + m.id}
            className="method-card"
            key={m.id}
          >
            <span className="method-icon">
              <m.icon size={23} />
            </span>
            <h3>{({descriptive:"Quanto e quando se publica?",lexical:"Quais palavras aparecem juntas?",lda:"Quais temas aparecem nos textos?",wordscores:"Como os textos se posicionam?",network:"Quem interage com quem?"} as Record<string,string>)[m.id] || m.name}</h3>
            <p>{m.name} · {m.description}</p>
            <span className="method-link">
              Explorar método <ArrowRight size={14} />
            </span>
          </Link>
        ))}
      </div>
      </details>
    </>
  );
}
