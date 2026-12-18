"use client";
import { ScrollableRegion } from "./scrollable-region";
import {
  useEffect,
  useState,
  useCallback,
  useId,
  Children,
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
import {researchLabel} from "@/lib/research-labels";

export type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  is_active: boolean;
};

export const methods = [
  {
    id: "descriptive",
    name: "Análises descritivas",
    description: "Mostra quantos documentos há em cada grupo e como o volume muda no tempo.",
    icon: ChartNoAxesCombined,
    tag: "VISÃO DO CORPUS",
  },
  {
    id: "lexical",
    name: "Exploração lexical",
    description: "Mostra as palavras mais frequentes e as que aparecem juntas.",
    icon: Quote,
    tag: "PALAVRAS EM CONTEXTO",
  },
  {
    id: "lda",
    name: "Modelagem de tópicos",
    description: "Identifica temas recorrentes e reúne textos sobre assuntos semelhantes.",
    icon: Layers3,
    tag: "TEMAS E SIGNIFICADOS",
  },
  {
    id: "network",
    name: "Rede de interação social",
    description:
      "Mostra quem interage com quem a partir das relações registradas na base.",
    icon: Network,
    tag: "CONEXÕES ENTRE ATORES",
  },
  {
    id: "wordscores",
    name: "Posicionamento de textos",
    description: "Mostra como os textos se distribuem numa escala segundo o vocabulário usado.",
    icon: SlidersHorizontal,
    tag: "WORDSCORES / WORDFISH",
  },
  {
    id: "concordance",
    name: "Concordância e colocações",
    description: "Mostra os trechos em que uma expressão aparece e as palavras ao redor.",
    icon: ScanText,
    tag: "TERMO ALVO",
  },
  {
    id: "dictionary",
    name: "Dicionários temáticos",
    description: "Mostra a presença das expressões de um tema em cada grupo de textos.",
    icon: BookOpen,
    tag: "DICIONÁRIO",
  },
  {
    id: "contrast",
    name: "Comparação de recortes",
    description: "Mostra as palavras mais características de cada recorte.",
    icon: FlaskConical,
    tag: "CONTRASTE",
  },
];

export const labels: Record<string, string> = {
  queued: "Na fila",
  running: "Em execução",
  completed: "Concluída",
  failed: "Falhou",
  cancelled: "Cancelada",
};

export const parameterDefaults: Record<string, Record<string, any>> = {
  descriptive: { period: "month", cross_dimensions: ["platform", "layer1"] },
  lexical: { min_frequency: 2, max_terms: 100, window: 5 },
  lda: { n_topics: 10, max_iter: 20, seed: 42, top_n: 10, max_features: 10000 },
  bertopic: { min_topic_size: 10, seed: 42, top_n: 10, max_features: 10000 },
  wordscores: { unit: "document", references: {}, reference_labels: {} },
  wordfish: { unit: "document", direction: [], reference_labels: {} },
  concordance: { ignore_accents:true, target_term: "", window: 5, max_examples: 50 },
  dictionary: { ignore_accents:true, dictionary_name: "", terms: [], dimension: "platform" },
  contrast: { label_a: "Recorte A", label_b: "Recorte B", top_n: 30, contrast_filters: {} },
};

export const defaultStopwords = [
  "a",
  "o",
  "as",
  "os",
  "de",
  "da",
  "do",
  "das",
  "dos",
  "e",
  "em",
  "um",
  "uma",
  "para",
  "por",
  "com",
  "que",
  "se",
  "na",
  "no",
  "nas",
  "nos",
  "ao",
  "à",
  "é",
  "são", "user", "url", "pq", "vc", "vcs",
];

export const date = (v: any) => (v ? new Date(v).toLocaleString("pt-BR") : "—");

export function Empty({
  title = "Ainda não há registros",
  text = "Os dados aparecerão aqui quando estiverem disponíveis.",
  icon: Icon = Database,
}: {
  title?: string;
  text?: string;
  icon?: any;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon size={26} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}

export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="notice" role="status">
      <AlertCircle size={18} />
      <span>{children}</span>
    </div>
  );
}

export function Status({ value }: { value: string }) {
  return (
    <span className={"status " + value}>
      <i />
      {labels[value] || value}
    </span>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {Children.map(children, (child, index) =>
        index === 0 && isValidElement(child)
          ? cloneElement(child as React.ReactElement<any>, { id })
          : child,
      )}
    </div>
  );
}

export function Logo() {
  return (
    <span className="logo">
      <RadarIcon size={31} strokeWidth={1.6} /> Radar
      <span className="logo-dot">.</span>
    </span>
  );
}

export function Heading({ title, text }: { title: string; text: string }) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">RADAR / PESQUISA</span>
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
    </div>
  );
}

export function Pagination({
  page,
  setPage,
  next,
}: {
  page: number;
  setPage: (p: number) => void;
  next: boolean;
}) {
  return (
    <div className="pagination">
      <Button
        variant="outline"
        disabled={page <= 1}
        onClick={() => setPage(page - 1)}
      >
        <ArrowLeft size={15} />
        Anterior
      </Button>
      <span>Página {page}</span>
      <Button
        variant="outline"
        disabled={!next}
        onClick={() => setPage(page + 1)}
      >
        Próxima
        <ArrowRight size={15} />
      </Button>
    </div>
  );
}

export function DataTable({ rows }: { rows: any[] }) {
  if (!rows.length) return <Empty />;
  const present = Object.keys(rows[0]).filter((key)=>key!=="author");
  const priority = [
    "id",
    "created_at",
    "platform",
    "text",
    "layer1",
    "layer2",
    "layer3",
    "layer4",
  ];
  const keys = [
    ...priority.filter((k) => present.includes(k)),
    ...present.filter((k) => !priority.includes(k)),
  ].slice(0, 9);
  return (
    <ScrollableRegion className="table-scroll" label="Dados da tabela">
      <table>
        <thead>
          <tr>
            {keys.map((k) => (
              <th key={k}>
                {(
                  {
                    id: "Identificador",
                    created_at: "Data",
                    platform: "Plataforma",
                    text: "Texto",
                    layer1: "Classificação",
                    layer2: "Categorias",
                    layer3: "Hostilidade",
                    layer4: "Dimensões",
                    term: "Palavra",
                    weight: "Peso",
                    frequency: "Frequência",
                    count: "Quantidade",
                  } as any
                )[k] || k.replaceAll("_", " ")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id || i}>
              {keys.map((k) => (
                <td key={k}>
                  {["layer1","layer2"].includes(k) && r[k]!=null
                    ? Array.isArray(r[k])?r[k].map(researchLabel).join(", "):researchLabel(r[k])
                    : typeof r[k] === "number"
                    ? new Intl.NumberFormat("pt-BR", {
                        maximumFractionDigits: 4,
                      }).format(r[k])
                    : typeof r[k] === "object"
                      ? JSON.stringify(r[k])
                      : String(r[k] ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollableRegion>
  );
}

export function ResultBlocks({ value }: { value: any }) {
  return (
    <div className="result-blocks">
      {Object.entries(value).map(([k, v]) => (
        <div key={k}>
          <h3>{k.replaceAll("_", " ")}</h3>
          {Array.isArray(v) && v.length && typeof v[0] === "object" ? (
            <DataTable rows={v} />
          ) : (
            <pre>{JSON.stringify(v, null, 2)}</pre>
          )}
        </div>
      ))}
    </div>
  );
}
