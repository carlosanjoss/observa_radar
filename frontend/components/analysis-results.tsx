"use client";
import {
  useEffect,
  useState,
  useRef,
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
import ExportMenu from "./export-menu";
import DocumentList from "./document-list";
import { FieldTable } from "./field-table";
import CorpusSummary, {fieldLabel,readable,parameterValue,reviewParameters} from "./corpus-summary";
import { ResearchTools } from './projects';
import {TopicFilters,TopicWords} from "./topic-panels";
import TopicReview from './topic-review';
import { loadAccountState, saveAccountState } from '@/lib/account-state';
import type { ExploreSelection } from "./result-charts";
import { methodNames, dimensionNames, formatNumber } from "@/lib/result-export";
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
export function AnalysisList({ admin = false }: { admin?: boolean }) {
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const query = new URLSearchParams({
      page: String(page),
      include_total: "true",
      search: q,
      status: statusFilter,
      method: methodFilter,
    });
    if (start) query.set("start", start);
    if (end) query.set("end", end);
    const timer = setTimeout(
      () =>
        api((admin ? "/admin/analyses" : "/analyses") + "?" + query)
          .then((v) => {
            if (active) {
              setRows(list(v));
              setTotal(v.total ?? list(v).length);
            }
          })
          .catch((e) => {
            if (active) setError(e.message);
          })
          .finally(() => {
            if (active) setLoading(false);
          }),
      250,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [admin, page, q, statusFilter, methodFilter, start, end]);
  const visibleRows = rows;
  const hasFilters = !!(q || statusFilter || methodFilter || start || end);
  function clearFilters() {
    setQ("");
    setStatusFilter("");
    setMethodFilter("");
    setStart("");
    setEnd("");
    setPage(1);
  }
  return (
    <>
      <Heading
        title={admin ? "Todas as análises" : "Minhas análises"}
        text="Execuções, resultados e decisões metodológicas em um só lugar."
      />
      <div className="toolbar">
        <div className="search">
          <Search size={17} />
          <input
            aria-label="Buscar em todas as análises"
            placeholder="Buscar nome ou método em todo o histórico"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select
          aria-label="Filtrar por status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Todos os status</option>
          <option value="completed">Concluídas</option>
          <option value="running">Em execução</option>
          <option value="queued">Na fila</option>
          <option value="failed">Com falha</option>
          <option value="cancelled">Canceladas</option>
        </select>
        <Button asChild>
          <Link href="/analyses/new">
            <Plus size={16} />
            Nova análise
          </Link>
        </Button>
      </div>
      <div className="history-filters">
        <label>
          Método
          <select
            value={methodFilter}
            onChange={(e) => {
              setMethodFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Todos os métodos</option>
            {Object.entries(methodNames)
              .filter(([key]) => !["sentiment", "ner"].includes(key))
              .map(([key, name]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Criada a partir de
          <input
            type="date"
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>
          Criada até
          <input
            type="date"
            value={end}
            min={start}
            onChange={(e) => {
              setEnd(e.target.value);
              setPage(1);
            }}
          />
        </label>
        {hasFilters && (
          <Button variant="outline" onClick={clearFilters}>
            Limpar busca e filtros
          </Button>
        )}
      </div>
      <div className="comparison-tray">
        <span>
          Selecione duas análises para comparar ({selected.length}/2).
        </span>
        {selected.length === 2 && (
          <Button asChild>
            <Link
              href={
                "/compare?ids=" + selected.map(encodeURIComponent).join(",")
              }
            >
              Comparar selecionadas
            </Link>
          </Button>
        )}
        {!!selected.length && (
          <button className="text-button" onClick={() => setSelected([])}>
            Limpar seleção
          </button>
        )}
      </div>
      {error && <Notice>{error}</Notice>}
      <p className="list-feedback" role="status">
        {loading
          ? "Carregando análises…"
          : error
            ? "Não foi possível carregar esta página."
            : `${total} análises encontradas · página ${page} de ${Math.max(1, Math.ceil(total / 20))}`}
      </p>
      <section className="panel analysis-list-panel" aria-busy={loading}>
        {loading ? (
          <p className="ux-loading">Buscando execuções e resultados…</p>
        ) : error ? (
          <p className="ux-loading">
            Recarregue a página para tentar novamente.
          </p>
        ) : visibleRows.length ? (
          <table>
            <thead>
              <tr>
                <th>Análise</th>
                <th>Comparar</th>
                <th>Método</th>
                <th>Documentos</th>
                <th>Data</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link href={"/analyses/" + r.id}>
                      {r.name || "Análise sem nome"}
                      <small className="analysis-open">
                        {r.status === "completed"
                          ? "Ver resultados →"
                          : "Acompanhar execução →"}
                      </small>
                    </Link>
                  </td>
                  <td data-label="Comparar">
                    <input
                      type="checkbox"
                      aria-label={"Comparar " + (r.name || r.id)}
                      checked={selected.includes(r.id)}
                      disabled={
                        !selected.includes(r.id) && selected.length >= 2
                      }
                      onChange={(e) =>
                        setSelected(
                          e.target.checked
                            ? [...selected, r.id]
                            : selected.filter((id) => id !== r.id),
                        )
                      }
                    />
                  </td>
                  <td data-label="Método">
                    {methodNames[r.analysis_type] || r.analysis_type}
                  </td>
                  <td data-label="Documentos">{r.document_count ?? "—"}</td>
                  <td data-label="Data">{date(r.created_at)}</td>
                  <td data-label="Status">
                    <Status value={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="list-empty">
            <Empty
              title={
                hasFilters
                  ? "Nenhuma análise corresponde aos filtros"
                  : "Você ainda não tem análises nesta página"
              }
              text={
                hasFilters
                  ? "Tente outro nome, método, período ou status. A busca considera todo o histórico autorizado."
                  : "Crie uma análise para consultar seus resultados aqui."
              }
            />
          </div>
        )}
      </section>
      {!loading && !error && (
        <Pagination page={page} setPage={setPage} next={page * 20 < total} />
      )}
    </>
  );
}

export function Results({ id, user }: { id: string; user: User }) {
  const [ignoredTerm,setIgnoredTerm]=useState("");
  const [rerunBusy,setRerunBusy]=useState(false);
  const [view,setView]=useState<any>({});
  const [viewReady,setViewReady]=useState(false);
  const [viewMessage,setViewMessage]=useState('');
  useEffect(()=>{let active=true;loadAccountState('view:'+id).then(v=>{if(active)setView(v||{});}).catch(()=>{if(active)setViewMessage('Não foi possível recuperar a visualização salva.');}).finally(()=>{if(active)setViewReady(true);});return()=>{active=false;};},[id]);
  const [run, setRun] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("Visão geral");
  const overviewSection = useRef<HTMLElement>(null);
  const docsHeading = useRef<HTMLHeadingElement>(null);
  const topicHeading = useRef<HTMLHeadingElement>(null);
  const pendingFocus = useRef<"documents" | "topic" | "overview" | null>(null);
  const [docs, setDocs] = useState<any[]>([]);
  const [docsPage, setDocsPage] = useState(1);
  const [docsOrder,setDocsOrder]=useState('source');
  const [docsTotal, setDocsTotal] = useState<number|null>(null);
  const [docsAttempt, setDocsAttempt] = useState(0);
  const [pendingAction, setPendingAction] = useState("");
  const actionLock = useRef(false);
  const [selection, setSelection] = useState<ExploreSelection | null>(null);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docsError, setDocsError] = useState("");
  const [topic, setTopic] = useState<any>(null);
  const [topicFilters,setTopicFilters]=useState({platform:"",category:""});
  const [marks,setMarks]=useState<string[]>([]);
  const [marksReady,setMarksReady]=useState(false);
  const [allTexts,setAllTexts]=useState(false);
  const [searchText,setSearchText]=useState("");
  const matchedOnly=!!run?.execution?.snapshot_id && ["dictionary","lexical","concordance","lda","bertopic"].includes(run?.analysis_type);
  useEffect(()=>{
    if(!["lda","bertopic"].includes(run?.analysis_type))return;
    let live=true;
    loadAccountState("reading:"+id).then(value=>{if(live){setMarks(value?.ids||[]);setMarksReady(true)}})
      .catch(()=>{if(live)setError("Não foi possível carregar as marcações.")});
    return ()=>{live=false};
  },[id,run?.analysis_type]);
  async function mark(doc:string){
    const ids=marks.includes(doc)?marks.filter(v=>v!==doc):[...marks,doc];
    setMarksReady(false);setMarks(ids);
    try{await saveAccountState("reading:"+id,{ids})}
    catch(e:any){setMarks(marks);setError(e.message)}finally{setMarksReady(true)}
  }
  const [topicDocs, setTopicDocs] = useState<any[]>([]);
  const [topicPage, setTopicPage] = useState(1);
  const [topicTotal, setTopicTotal] = useState<number | null>(null);
  const [topicLoading, setTopicLoading] = useState(false);
  const [label, setLabel] = useState("");
  const [interpretation, setInterpretation] = useState("");
  const [message, setMessage] = useState("");
  const router = useRouter();
  useEffect(() => {
    const target = pendingFocus.current === "documents" ? docsHeading.current :
      pendingFocus.current === "topic" ? topicHeading.current :
        pendingFocus.current === "overview" ? overviewSection.current?.querySelector("h2") ?? overviewSection.current : null;
    if (!target) return;
    pendingFocus.current = null;
    target.focus();
  }, [tab, topic, selection]);
  const refresh = useCallback(
    () =>
      api("/analyses/" + id)
        .then(setRun)
        .catch((e) => setError(e.message)),
    [id],
  );
  useEffect(() => {
    if (run && !["queued", "running"].includes(run.status)) return;
    refresh();
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
  }, [refresh, run?.status]);
  useEffect(() => {
    if (run?.status === "completed")
      api("/analyses/" + id + "/results")
        .then(setResult)
        .catch((e) => setError(e.message));
  }, [id, run?.status]);
  useEffect(() => {
    if (tab !== "Textos") return;
    let active = true;
    setDocsLoading(true);
    setDocsError("");
    setDocsTotal(null);
    setDocs([]);
    const query = new URLSearchParams({
      page: String(docsPage),
      page_size: "20",
    });
    if(selection?.dimension!=="topic")query.set("order",docsOrder);
    if(matchedOnly && !allTexts && selection?.dimension!=="topic"){
      query.set("matches","true");
      if(selection?.value)query.set("term",selection.value);
      if(selection?.dictionary)query.set("dictionary",selection.dictionary);
      if(selection?.pair)query.set("pair",selection.pair);
    } else if (selection && selection.dimension !== "topic") {
      query.set("dimension", selection.dimension);
      query.set("value", selection.value);
    }
    const path =
      selection?.dimension === "topic"
        ? `/topics/${encodeURIComponent(selection.value)}/documents`
        : "/documents";
    api("/analyses/" + id + path + "?" + query)
      .then((d) => {
        if (!active) return;
        if (!Array.isArray(d?.items) || typeof d.total !== "number") throw new Error("Resposta inesperada ao consultar o corpus. Tente novamente.");
        setDocs(d.items);
        setDocsTotal(d.total);
      })
      .catch((e) => {
        if (active) setDocsError(e.message);
      })
      .finally(() => {
        if (active) setDocsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab, id, docsPage, selection, docsOrder, docsAttempt,matchedOnly,allTexts]);
  useEffect(() => {
    if (!topic) return;
    let active = true;
    setTopicLoading(true);
    setTopicDocs([]);
    setTopicTotal(null);
    api(
      `/analyses/${id}/topics/${topic.topic_id ?? topic.id}/documents?page=${topicPage}&page_size=20&order=score_desc&${new URLSearchParams(topicFilters)}`,
    )
      .then((r) => {
        if (active) {
          setTopicDocs(list(r));
          setTopicTotal(r.total || 0);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setTopicLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, topic, topicPage,topicFilters]);
  const [oldForms,setOldForms]=useState<any>(null);
  const [formsError,setFormsError]=useState("");
  const lexicalRows=result?.result?.terms||result?.data?.terms||result?.terms;
  useEffect(()=>{
    let live=true;
    setOldForms(null);setFormsError("");
    if(run?.analysis_type==="lexical"&&["lemma","stem"].includes(run.parameters?.normalization)&&lexicalRows?.length&&!lexicalRows[0].forms){
      api("/analyses/"+id+"/lexical-forms").then(forms=>{if(live)setOldForms(forms)}).catch(e=>{if(live)setFormsError(e.message)});
    }
    return ()=>{live=false};
  },[id,run?.analysis_type,run?.parameters?.normalization,lexicalRows]);
  if (!run)
    return (
      <>{error ? <Notice>{error}</Notice> : <Loader2 className="spin" />}</>
    );
  const stored = result?.result || result?.data || result || {};
  const validation=(t:any)=>[...(run.validations||[])].filter(v=>String(v.topic_id)===String(t.id??t.topic_id)).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)))[0];
  const topicName=(t:any)=>validation(t)?.human_label || t.topic_name || (Number(t.id??t.topic_id)===-1?"Sem tópico":["Tópico "+(Number(t.id??t.topic_id)+1),(t.terms||[]).slice(0,3).map((w:any)=>w.term).join(", ")].filter(Boolean).join(" · "));
  const data = {analysis_type:run.analysis_type,...stored, analysis_id:id, applied_filters:run.filters, topics:stored.topics?.map((t:any)=>({...t,topic_name:topicName(t),algorithmic_topic:topicName(t),interpretation:validation(t)?.human_interpretation||""}))};
  if(oldForms&&data.terms)data.terms=data.terms.map((t:any)=>({...t,forms:oldForms[t.term]}));
  const topics = data.topics || [];
  if(topics.length&&data.topic_crossings){
    const names=new Map(topics.map((t:any)=>[String(t.id??t.topic_id),t.algorithmic_topic]));
    data.topic_crossings=Object.fromEntries(Object.entries(data.topic_crossings).map(([key,rows]:[string,any])=>[key,rows.map((r:any)=>({...r,topic_name:names.get(String(r.topic_id))}))]));
  }
  function selectTopic(t: any) {
    pendingFocus.current = "topic";
    setTopic(t);
    setTopicFilters({platform:"",category:""});
    setTopicPage(1);
    setTopicLoading(true);
    setTopicTotal(null);
    setMessage("");
    setLabel(validation(t)?.human_label||"");
    setInterpretation(validation(t)?.human_interpretation||"");
  }
  return (
    <>
      <Link className="back-to-analyses" href="/analyses">
        <ArrowLeft size={16} /> Voltar às minhas análises
      </Link>
      <div className="page-heading results-heading">
        <div>
          <span className="eyebrow">RESULTADOS DA ANÁLISE</span>
          <h1>{run.name || run.analysis_type}</h1>
          <p>
            {methodNames[run.analysis_type] || run.analysis_type} ·{" "}
            {date(run.created_at)}
          </p>
        </div>
        <div className="results-actions" role="group" aria-label="Ações da análise">
          <details className="analysis-menu"><summary className="button">Opções de análise</summary>
          <div>          <Link className="button" href={"/analyses/new?reconfigure="+encodeURIComponent(id)}>Reconfigurar</Link>
          <Button
            variant="outline"
            disabled={!!pendingAction}
            onClick={async () => {
              if(actionLock.current) return;
              actionLock.current=true;setPendingAction("repeat");setError("");
              try {
                const r = await post("/analyses/" + id + "/reproduce");
                router.push("/analyses/" + r.id);
              } catch (e: any) {
                setError(e.message);
              } finally {
                actionLock.current=false;setPendingAction("");
              }
            }}
          >
            <RefreshCw size={15} />
            Repetir configuração original
          </Button>
          {run.status === 'completed' && run.execution?.snapshot_id && <Link className="button" href={'/analyses/new?from='+encodeURIComponent(id)}>Fazer outra análise com este recorte</Link>}
          </div></details>
          {run.status === "completed" && result && (
            <Button variant="outline" disabled={!viewReady || !!pendingAction} onClick={async()=>{
              if(actionLock.current)return;
              actionLock.current=true;setPendingAction("view");setViewMessage("");
              try{await saveAccountState('view:'+id,view);setViewMessage('Visualização salva na sua conta.');}
              catch(e:any){setViewMessage(e.message);}
              finally{actionLock.current=false;setPendingAction("");}
            }}>Salvar visualização</Button>
          )}
          {run.status === "completed" && result && (
            <ExportMenu
              run={run}
              data={data}
              onCharts={() => setTab("Visão geral")}
            />
          )}

          {run.status === 'completed' && run.execution?.snapshot_id && <Link className="button" href={'/studies/'+encodeURIComponent(id)}>Finalizar estudo</Link>}
        </div>
      </div>
      {result&&<p className="chart-caption">Salvar visualização guarda suas opções de exibição na conta. Exportar baixa os resultados para o dispositivo.</p>}
      {error && <Notice>{error}</Notice>}
      {viewMessage && <p role="status">{viewMessage}</p>}
      <CorpusSummary run={run} />
      {Object.entries(data.classification_evaluation || {}).map(([part, report]: [string, any]) => (
        <section key={part} className="method-notes" aria-label="Avaliação da classificação">
          <h2>Avaliação da Camada 1{run.analysis_type === "contrast" ? " · Recorte " + part.toUpperCase() : ""}</h2>
          <p>A taxa mede a discordância com os rótulos humanos informados na fonte. Ela se aplica aos pares avaliados.</p>
          {report.versions.length ? <ul>{report.versions.map((row:any) => (
            <li key={row.model_version}>Versão {row.model_version} · {new Intl.NumberFormat("pt-BR", {style:"percent", maximumFractionDigits:2}).format(row.error_rate)} · {formatNumber(row.errors)} {row.errors === 1 ? "discordância" : "discordâncias"} em {formatNumber(row.paired)} pares</li>
          ))}</ul> : <p>Taxa indisponível. Nenhum par válido com versão do modelo.</p>}
          <p>{formatNumber(report.excluded)} de {formatNumber(report.documents)} documentos ficaram fora do cálculo por falta de rótulos válidos ou versão.</p>
        </section>
      ))}
      {Object.entries(data.layer3_abstentions || {}).map(([part, summary]: [string, any]) => (
        <p key={part} className="chart-caption">Abstenções da Camada 3 no recorte{run.analysis_type === "contrast" ? " " + part.toUpperCase() : ""}: {formatNumber(summary.count)} de {formatNumber(summary.documents)} documentos.</p>
      ))}
      {data.vocabulary_diagnostics?.original_vocabulary_terms != null && <Notice>Wordfish com {formatNumber(data.vocabulary_diagnostics.vocabulary_terms)} de {formatNumber(data.vocabulary_diagnostics.original_vocabulary_terms)} termos. {formatNumber(data.vocabulary_diagnostics.vocabulary_excluded_units)} unidades ficaram sem termos após essa seleção.</Notice>}
      {data.vocabulary_diagnostics?.conflicting_references > 0 && <Notice>{formatNumber(data.vocabulary_diagnostics.conflicting_references)} referências conflitantes foram retiradas da calibração e continuaram elegíveis para receber posição.</Notice>}
      {data.vocabulary_diagnostics?.empty_units > 0 && <Notice>{formatNumber(data.vocabulary_diagnostics.empty_units)} unidades sem termos após a preparação foram excluídas da estimação.</Notice>}
      {data.vocabulary_diagnostics?.short_units > 0 && <Notice>{formatNumber(data.vocabulary_diagnostics.short_units)} unidades têm menos de 10 termos após a preparação. Interprete suas posições com cautela.</Notice>}
      <div className="stats-grid result-stats">
        <div className="stat-card">
          <span>Status</span>
          <Status value={run.status} />
        </div>
        <div className="stat-card">
          <span>Documentos</span>
          <strong>
            {run.document_count != null
              ? formatNumber(run.document_count)
              : "—"}
          </strong>
        </div>
        <div className="stat-card">
          <span>
            {data.directed
              ? "Perfis na rede"
              : topics.length
                ? "Tópicos encontrados"
                : data.terms
                  ? (run.analysis_type==="dictionary"?"Termos pesquisados":"Termos encontrados")
                  : "Método"}
          </span>
          <strong className="small-value">
            {data.directed
              ? formatNumber(data.nodes?.length || 0)
              : topics.length
                ? formatNumber(topics.length)
                : data.terms
                  ? formatNumber(data.dictionaries?.reduce((n:number,d:any)=>n+(d.terms||d.results||[]).length,0)??data.terms.length)
                  : methodNames[run.analysis_type] || run.analysis_type}
          </strong>
        </div>
        <div className="stat-card">
          <span>Duração</span>
          <strong>
            {run.duration != null ? run.duration.toFixed(1) + " s" : "—"}
          </strong>
        </div>
      </div>
      {["queued", "running"].includes(run.status) && (
        <div className="panel processing">
          <Loader2 className="spin" />
          <h2>
            {run.status === "queued"
              ? "Sua análise está na fila"
              : "Processando seu corpus"}
          </h2>
          <p>
            Você pode sair desta página. O processamento continua em segundo
            plano.
          </p>
          <p role="status">{run.execution?.stage || 'Aguardando processamento'}</p>
          <dl className="execution-metrics"><div><dt>Documentos na etapa</dt><dd>{formatNumber(run.execution?.metrics?.processed_documents||0)}</dd></div><div><dt>Velocidade da etapa</dt><dd>{run.execution?.metrics?.documents_per_second!=null?formatNumber(run.execution.metrics.documents_per_second)+' docs/s':'Calculando…'}</dd></div><div><dt>Tempo decorrido</dt><dd>{formatNumber(run.execution?.metrics?.elapsed_seconds||0)} s</dd></div><div><dt>Pico de memória do cálculo</dt><dd>{run.execution?.metrics?.peak_memory_mb!=null?formatNumber(run.execution.metrics.peak_memory_mb)+' MiB':'Aguardando cálculo'}</dd></div></dl>
          <progress aria-label="Etapas da execução" max={100} value={run.progress || 0}/>
          <small>Progresso por etapas; não representa estimativa de tempo restante.</small>
          {Date.now()-new Date(run.execution?.heartbeat_at||run.started_at||run.created_at).getTime()>600000 && <Button variant="outline" onClick={async()=>{try{const r=await post(`/analyses/${id}/recover`);router.push('/analyses/'+r.id);}catch(e:any){setError(e.message);}}}>Recuperar execução sem atualização</Button>}
          <Button
            variant="outline"
            onClick={async () => {
              try { await post("/analyses/" + id + "/cancel"); refresh(); } catch(e:any) {setError(e.message);}
            }}
          >
            Cancelar execução
          </Button>
        </div>
      )}
      {run.status === "failed" && (
        <div role="alert" className="analysis-error">
          {run.error ||
            "Não foi possível concluir a análise. Consulte o administrador."}
        </div>
      )}
      {['failed','cancelled'].includes(run.status) && <Button onClick={async()=>{try {const r=await post(`/analyses/${id}/retry`);router.push('/analyses/'+r.id);}catch(e:any){setError(e.message);}}}>Tentar novamente em uma nova execução</Button>}
      {run.status==='failed'&&<div className="failure-guidance"><p>Tentar novamente mantém os parâmetros e o corpus preservado. Se a falha estiver relacionada ao vocabulário, às referências ou à orientação, revise essas escolhas antes de executar de novo.</p><Link href="/analyses/new">Criar análise com outro recorte ou parâmetros →</Link></div>}
      <div className="tabs result-tabs">
        {[
          "Visão geral",
          ...(topics.length ? ["Tópicos", "Validação"] : []),
          "Textos",
          "Configuração",
          "Metodologia",
          "Anotações e projeto",
        ].map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            className={tab === t ? "active" : ""}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <section
        ref={tab === "Visão geral" ? overviewSection : undefined}
        aria-label={tab === "Visão geral" ? "Visão geral da análise" : undefined}
        tabIndex={tab === "Visão geral" ? -1 : undefined}
        className={
          tab === "Visão geral"
            ? "result-panel result-overview"
            : "panel result-panel"
        }
      >
        {tab === 'Anotações e projeto' ? <><ResearchTools id={id}/>{topics.filter((t:any)=>validation(t)).map((t:any)=><blockquote key={t.id??t.topic_id}><strong>{t.algorithmic_topic}</strong><p>{t.interpretation}</p></blockquote>)}{marks.length>0&&<p>IDs marcados para leitura qualitativa: {marks.join(", ")}</p>}</> : tab === "Configuração" ? (
          <>
            <h2>Registro da execução</h2>
            <div className="configuration-grid">
              {[
                ["Filtros do corpus", run.filters],
                ["Parâmetros", run.parameters],
              ].map(([title, values]) => (
                <section key={String(title)}>
                  <h3>{String(title)}</h3>
                  {Object.keys(values || {}).length ? <FieldTable caption={String(title)} rows={
                    (title==="Parâmetros" ? reviewParameters(values,run.analysis_type) : Object.entries(values || {}))
                      .map(([key,value])=>[fieldLabel(key),key==="stopwords" ?
                        <details><summary>{Array.isArray(value)?value.length:0} palavras ignoradas</summary>{readable(value)}</details> :
                        parameterValue(key,value)])
                  }/> : <p>Sem restrições adicionais.</p>}
                </section>
              ))}
            </div>
            <details>
              <summary>Registro técnico completo</summary>
              <pre>
                {JSON.stringify({ run, provenance: data.provenance }, null, 2)}
              </pre>
            </details>
          </>
        ) : tab === "Metodologia" ? (
          <>
            <h2>Resultado computacional e interpretação científica</h2>
            <p>
              Esta execução utiliza o método{" "}
              <strong>{methodNames[run.analysis_type] || run.analysis_type}</strong> sobre o recorte registrado.
              As classificações do pipeline Radar são dados de entrada,
              preservados sem nova inferência.
            </p>
            <aside className="scientific-note" aria-label="Ressalvas científicas">
            <h3>Interpretação e limites</h3>
            <p>
              Associações não demonstram causalidade. Temas e posições textuais
              precisam ser interpretados a partir dos textos reais e do contexto
              de coleta.
            </p>
            </aside>
            <Link className="methodology-link" href="/documentation">
              Consultar documentação metodológica →
            </Link>
          </>
        ) : tab === "Textos" ? (
          <>
            {matchedOnly&&<div className="reading-filters">
              <label><input type="checkbox" checked={allTexts} onChange={e=>{setAllTexts(e.target.checked);setSelection(null);setDocsOrder("source");setDocsPage(1)}}/> Ver todos os textos do recorte</label>
              {!allTexts&&run.analysis_type==="lexical"&&<form onSubmit={e=>{
                e.preventDefault();const parts=searchText.trim().split(/[ ,;]+/).filter(Boolean);
                setSelection(parts.length?{dimension:"lexical",value:parts[0],pair:parts[1],label:parts.join(" + ")}:null);setDocsPage(1);
              }}><label>Palavra ou par de palavras <input value={searchText} onChange={e=>setSearchText(e.target.value)} placeholder="mulher voto"/></label>
                <button className="button" disabled={searchText.trim().split(/[ ,;]+/).length>2}>Buscar</button>
                <small>Para pares, vale a janela de coocorrência desta análise.</small></form>}
              {!allTexts&&run.analysis_type==="dictionary"&&<label>Dicionário <select value={selection?.dictionary||""} onChange={e=>{
                setDocsPage(1);setSelection(e.target.value?{dimension:"dictionary",value:"",dictionary:e.target.value,label:e.target.value}:null)}}>
                <option value="">Todos</option>{(data.dictionaries||[data]).map((d:any)=><option key={d.dictionary_name}>{d.dictionary_name}</option>)}</select></label>}
              {!allTexts&&["dictionary","concordance"].includes(run.analysis_type)&&<label>Termo <select value={selection?.value||""} onChange={e=>{
                const value=e.target.value;setDocsPage(1);setSelection(value||selection?.dictionary?{dimension:run.analysis_type,dictionary:selection?.dictionary,value,label:value||selection?.dictionary||""}:null)}}>
                <option value="">Todos</option>{Array.from(new Set<string>(data.target_terms||(data.dictionaries||[data]).filter((d:any)=>!selection?.dictionary||d.dictionary_name===selection.dictionary).flatMap((d:any)=>d.terms||[]))).map(t=><option key={t}>{t}</option>)}</select></label>}
            </div>}
            <div className="reading-heading corpus-toolbar">
              <div><h2 ref={docsHeading} tabIndex={-1}>{matchedOnly&&!allTexts?"Textos desta análise":"Textos do corpus"}</h2>
              <span aria-live="polite">{docsError ? "Contagem indisponível" : docsLoading || docsTotal===null
                ? "Carregando textos…" : `${formatNumber(docsTotal)} documentos · página ${docsPage}`}</span></div>
              {run.execution?.snapshot_id && selection?.dimension!=="topic"&&<label className="field">Ordenar textos
                <select aria-label="Ordenar textos" value={docsOrder} onChange={event=>{setDocsOrder(event.target.value);setDocsPage(1);setDocsTotal(null);}}>
                  <option value="source">Ordem do corpus</option>
                  {matchedOnly&&!allTexts&&["dictionary","concordance","lexical"].includes(run.analysis_type)&&<option value="hits">Mais ocorrências de termos</option>}
                  {(run.has_probability ?? !!data.provenance?.adapter?.fields?.hate_probability) && <>
                    <option value="score_desc">Maior probabilidade de ódio do modelo</option>
                    <option value="score_asc">Menor probabilidade de ódio do modelo</option>
                  </>}
                  <option value="random">Ordem aleatória reproduzível</option>
                </select>
              </label>}
              {!docsLoading && !docsError && (docsTotal ?? 0)>0 &&
                <Pagination page={docsPage} setPage={setDocsPage} next={docsPage*20 < (docsTotal ?? 0)}/>}
            </div>
            {(!run.execution?.snapshot_id || !(run.has_probability ?? !!data.provenance?.adapter?.fields?.hate_probability)) &&
              selection?.dimension!=="topic" && <p className="chart-caption">
                {!run.execution?.snapshot_id ? "A ordenação adicional requer um corpus preservado." : "A fonte registrada não disponibiliza probabilidade de ódio para ordenação."}
              </p>}
            {selection && (
              <div className="selection-banner">
                <div>
                  <strong>Seleção adicional: {selection.label}</strong>
                  <p>
                    Aplicada dentro do recorte original. Os gráficos e a
                    execução permanecem preservados.
                  </p>
                  {selection.dimension === "keyword" && (
                    <small>
                      Busca literal no texto, sem reproduzir a tokenização do
                      método lexical.
                    </small>
                  )}
                </div>
                <Button
                  variant="outline"
                  onClick={() => {
                    pendingFocus.current = "documents";
                    setSelection(null);setSearchText('');
                    setDocsPage(1);
                  }}
                >
                  Limpar seleção dos textos
                </Button>
                <Button variant="outline" onClick={() => {
                  pendingFocus.current = "overview";
                  setTab("Visão geral");
                }}>
                  Voltar ao gráfico
                </Button>
              </div>
            )}
            <p className="chart-caption">
              {run.execution?.snapshot_id || data.snapshot ? 'Textos do corpus preservado nesta execução. Mudanças na fonte não alteram esta consulta.' : 'Execução anterior à preservação do corpus: textos consultados na fonte atual; alterações posteriores podem mudar a contagem.'}
            </p>
            {docs.some((item:any)=>item.hate_probability!=null)&&<p className="chart-caption">A chance de ser ódio é uma estimativa do modelo. Para medir o erro, compare com a avaliação humana.</p>}
            {docsError ? (
              <div className="inline-error" role="alert"><p>{docsError}</p><Button variant="outline" onClick={()=>setDocsAttempt(n=>n+1)}>Tentar novamente</Button></div>
            ) : docsLoading ? (
              <p role="status">Consultando documentos do recorte…</p>
            ) : (
              <DocumentList rows={docs} />
            )}

          </>
        ) : tab === "Tópicos" || tab === "Validação" ? (
          <>
            <TopicReview data={data} onSelect={selectTopic}/>
            {topic ? (
              <>
                {tab === "Tópicos" && <span className="eyebrow">RESULTADO DO MODELO</span>}
                <h2 ref={topicHeading} tabIndex={-1}>{topicName(topic)}</h2>
                {<><span className="eyebrow">INTERPRETAÇÃO HUMANA</span>
                <h3>Interpretações registradas</h3>
                {(run.validations || [])
                  .filter(
                    (v: any) =>
                      String(v.topic_id) === String(topic.topic_id ?? topic.id),
                  )
                  .map((v: any) => (
                    <blockquote key={v.id} className="validation-entry">
                      <strong>{v.human_label}</strong>
                      <p>{v.human_interpretation}</p>
                      <small>
                        Autor: {v.user_id === user.id ? user.name : v.user_id} ·{" "}
                        {date(v.created_at)}
                      </small>
                    </blockquote>
                  ))}
                <h3>Nomeie o tópico e registre sua leitura</h3>
                <p>O nome salvo aparece nos gráficos e nas tabelas deste estudo.</p>
                <p>
                  Autoria: {user.name}. A interpretação será registrada
                  separadamente do resultado do modelo.
                </p>
                <Field label="Nome do tópico">
                  <input
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                  />
                </Field>
                <Field label="Minha interpretação">
                  <textarea
                    rows={5}
                    value={interpretation}
                    onChange={(e) => setInterpretation(e.target.value)}
                  />
                </Field>
                {message && <Notice>{message}</Notice>}
                <Button
                  disabled={!label.trim() || topicLoading}
                  onClick={async () => {
                    try {
                      await post(
                        `/analyses/${id}/topics/${topic.topic_id ?? topic.id}/validation`,
                        {
                          human_label: label.trim(),
                          human_interpretation: interpretation,
                        },
                      );
                      setMessage("Interpretação registrada com sua autoria.");
                      refresh();
                    } catch (e: any) {
                      setError(e.message);
                    }
                  }}
                >
                  Salvar interpretação
                </Button></>}
                {tab==="Tópicos" && <>
                <p>
                  {topic.count==null?"—":formatNumber(topic.count)} documentos ·{" "}
                  {topic.proportion != null
                    ? `${(topic.proportion * 100).toFixed(1)}% do corpus`
                    : ""}
                </p>
                <TopicWords key={topic.id??topic.topic_id} topic={topic} method={run.analysis_type}/>
                <details>
                  <summary>Detalhes computacionais do tópico</summary>
                  <pre>{JSON.stringify(topic, null, 2)}</pre>
                </details></>}
                <h3>Textos associados</h3>
                <p>{run.analysis_type==="lda"?"O peso indica a proporção estimada do tópico no texto.":"O peso mede a força de associação ao agrupamento original, quando registrada."}</p>
                <TopicFilters topic={{...topic,algorithmic_topic:topicName(topic),interpretation:validation(topic)?.human_interpretation}} data={data} filters={topicFilters} marks={marks} change={v=>{setTopicFilters(v);setTopicPage(1)}}/>
                <p role="status">
                  {topicLoading ? "Carregando textos do tópico…" : topicTotal === null ?
                    "Contagem do tópico indisponível." : `${formatNumber(topicTotal)} documentos atribuídos a este tópico. Consulte os exemplos antes de nomeá-lo.`}
                </p>
                {!topicLoading && topicTotal !== null && (
                  <DocumentList rows={topicDocs} marks={marks} onMark={mark} disabled={!marksReady}/>
                )}
                <Pagination
                  page={topicPage}
                  setPage={setTopicPage}
                  next={!topicLoading && topicTotal !== null && topicPage * 20 < topicTotal}
                />

              </>
            ) : (
              <Empty
                title="Selecione um tópico"
                text="Inspecione as palavras e os textos antes de registrar sua interpretação."
              />
            )}
          </>
        ) : run.status === "completed" && viewReady && result ? (
          <>
          {formsError&&<Notice>{formsError}</Notice>}
          {topics.length>0&&<TopicReview data={data} overview onSelect={t=>{setTab("Tópicos");selectTopic(t)}}/>}
          {data.regrouping&&<p className="scientific-note">Tópicos agrupados sem novo treinamento. Os pesos por texto vêm da atribuição original. Repetir configuração executa o modelo original, sem aplicar esta fusão.</p>}
          {run.analysis_type==="lexical"&&ignoredTerm&&<div className="notice" role="status"><span>Termo selecionado: <strong>{ignoredTerm}</strong>. O recálculo criará uma nova análise com o mesmo corpus preservado.</span><Button disabled={rerunBusy||!run.execution?.snapshot_id} onClick={async()=>{setRerunBusy(true);setError("");try{const stopwords=[...new Set([...(run.parameters?.stopwords||[]),ignoredTerm])];const created=await post("/analyses",{name:(run.name+" · sem "+ignoredTerm).slice(0,200),dataset_id:run.dataset_id,source_analysis_id:run.id,analysis_type:"lexical",filters:run.filters,parameters:{...run.parameters,stopwords},stopwords});router.push("/analyses/"+created.id);}catch(e:any){setError(e.message);}finally{setRerunBusy(false);}}}>Ignorar e recalcular</Button><button className="text-button" onClick={()=>setIgnoredTerm("")}>Cancelar</button></div>}
          <ResultVisual
            data={data}
            onIgnoreTerm={run.analysis_type==="lexical"&&run.execution?.snapshot_id?setIgnoredTerm:undefined}
            initialView={view} onViewChange={setView}
            onExplore={(s) => {
              pendingFocus.current = "documents";
              setAllTexts(false);setSearchText([s.value,s.pair].filter(Boolean).join(" "));setSelection(s);
              setDocsPage(1);
              setTab("Textos");
            }}
          />
          </>
        ) : (
          <Empty
            title="Resultados ainda não disponíveis"
            text="Os resultados aparecerão após a conclusão efetiva do processamento."
          />
        )}
      </section>
    </>
  );
}

export function ResultVisual({
  data,
  onExplore,
  onIgnoreTerm,
  initialView, onViewChange,
}: {
  data: any;
  onExplore?: (selection: ExploreSelection) => void;
  onIgnoreTerm?:(term:string)=>void;
  initialView?:any;onViewChange?:(v:any)=>void;
}) {
  return (
    <>
      <ResultCharts data={data} onExplore={onExplore} onIgnoreTerm={onIgnoreTerm} initialView={initialView} onViewChange={onViewChange}/>
      <details className="method-notes">
        <summary>Consultar resultado estruturado completo</summary>
        <ResultBlocks value={data} />
      </details>
    </>
  );
}
