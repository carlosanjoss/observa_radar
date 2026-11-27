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
export function Datasets({ admin }: { admin: boolean }) {
  const [rows, setRows] = useState<any[]>([]);
  const [discovered, setDiscovered] = useState<any>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<any>(null);
  const [mapping, setMapping] = useState("");
  const [metadata, setMetadata] = useState<any>(null);
  const [dateRange, setDateRange] = useState<{min:string|null;max:string|null}|null>(null);
  const load = () =>
    api(admin ? "/admin/datasets" : "/datasets")
      .then((v) => setRows(list(v)))
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, [admin]);
  return (
    <>
      <Heading
        title={admin ? "Gestão de datasets" : "Base de dados"}
        text="Acesse dados autorizados. As tabelas científicas permanecem somente para leitura."
      />
      {error && <Notice>{error}</Notice>}
      {admin && (
        <div className="toolbar">
          <p>
            Descubra as tabelas e valide o mapeamento antes de liberar o acesso.
          </p>
          <Button
            onClick={async () => {
              try {
                setDiscovered(await post("/admin/datasets/discover"));
                load();
              } catch (e: any) {
                setError(e.message);
              }
            }}
          >
            <Search size={16} />
            Descobrir datasets
          </Button>
        </div>
      )}
      {discovered && (
        <section className="panel">
          <h2>Estrutura descoberta</h2>
          <pre>{JSON.stringify(discovered, null, 2)}</pre>
        </section>
      )}
      <div className="dataset-grid">
        {rows.map((d) => (
          <button
            key={d.id}
            className="panel dataset-card"
            onClick={async () => {
              setSelected(d);
              setMapping(JSON.stringify(d.adapter_config || {}, null, 2));
              try {
                if (d.is_active)
                  setMetadata(await api("/datasets/" + d.id + "/metadata"));
                else setMetadata(null);
                try {
                  const dr=await api("/datasets/" + d.id + "/date-range");
                  setDateRange(dr);
                } catch {}
              } catch (e: any) {
                setMetadata(null);
                setError(e.message);
              }
            }}
          >
            <Database size={25} />
            <h2>{d.display_name}</h2>
            <p>
              {d.source_schema}.{d.source_table}
            </p>
            <span className="pill">
              {d.is_active ? "Ativo" : "Aguardando mapeamento"}
            </span>
            <span className="method-link">
              Ver dataset <ArrowRight size={15} />
            </span>
          </button>
        ))}
      </div>
      {!rows.length && (
        <section className="panel">
          <Empty
            title="Nenhum dataset disponível"
            text={
              admin
                ? "Configure SOURCE_DATABASE_URL e execute a descoberta. Nenhuma tabela será alterada."
                : "Solicite ao administrador acesso aos datasets de sua pesquisa."
            }
          />
        </section>
      )}
      {selected && (
        <section className="panel detail-panel">
          <div className="panel-title">
            <h2>{selected.display_name}</h2>
            {dateRange && dateRange.min && dateRange.max && (
              <p className="dataset-period">
                Dados disponíveis: de {new Date(dateRange.min).toLocaleDateString("pt-BR")} a {new Date(dateRange.max).toLocaleDateString("pt-BR")}
              </p>
            )}
            {selected.adapter_config?.anonymize && (
              <p className="dataset-period anonymized">
                ⚠️ Anonimato estrutural ativo: autores e identificadores são exibidos como IDs anônimos (ex: Id 001).
              </p>
            )}
            <button
              aria-label="Fechar detalhes"
              onClick={() => setSelected(null)}
            >
              <X size={20} />
            </button>
          </div>
          {metadata && <ResultBlocks value={metadata} />}
          {admin && (
            <>
              <Field label="Mapeamento validado (conceito → coluna real)">
                <textarea
                  rows={14}
                  value={mapping}
                  onChange={(e) => setMapping(e.target.value)}
                />
              </Field>
              <Notice>
                Mapeie somente colunas que existem na fonte. A identificação das
                quatro camadas requer conferência do administrador.
              </Notice>
              <Button
                onClick={async () => {
                  try {
                    await api("/admin/datasets/" + selected.id, {
                      method: "PUT",
                      body: JSON.stringify({
                        display_name: selected.display_name,
                        adapter_config: JSON.parse(mapping),
                        is_active: true,
                      }),
                    });
                    setSelected(null);
                    load();
                  } catch (e: any) {
                    setError(e.message);
                  }
                }}
              >
                Validar e ativar dataset
              </Button>
            </>
          )}
        </section>
      )}
    </>
  );
}
