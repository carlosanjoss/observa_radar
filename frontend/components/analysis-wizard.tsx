"use client";
import {researchLabel} from '@/lib/research-labels';
import {
  useEffect,
  useRef,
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
import { ScalingParameters } from "./scaling-parameters";
import { methodNames, dimensionNames } from "@/lib/result-export";
import { fieldLabel, readable } from "./corpus-summary";
import {loadAccountState,saveAccountState} from '@/lib/account-state';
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
export function Wizard({ userId }: { userId: string }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(0);
  useEffect(() => {
    if (previousStep.current !== step) {
      stepHeading.current?.focus({ preventScroll: true });
      stepHeading.current?.scrollIntoView({
        block: "start",
        behavior: "instant",
      });
      previousStep.current = step;
    }
  }, [step]);
  const [datasets, setDatasets] = useState<any[]>([]);
  const [sourceAnalyses, setSourceAnalyses] = useState<any[]>([]);
  const [dataset, setDataset] = useState("");
  const [sourceAnalysis, setSourceAnalysis] = useState("");
  const [meta, setMeta] = useState<any>(null);
  const [dateRange, setDateRange] = useState<{min:string|null;max:string|null}|null>(null);
  const [datasetSummary,setDatasetSummary]=useState<any>(null);
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [preview, setPreview] = useState<any>(null);
  const [method, setMethod] = useState("descriptive");
  const [params, setParams] = useState<Record<string, any>>(
    parameterDefaults.descriptive,
  );
  const [stops, setStops] = useState(defaultStopwords);
  const [word, setWord] = useState("");
  const [pastedWords, setPastedWords] = useState("");
  const [sampleTerms,setSampleTerms]=useState<{term:string;count:number}[]>([]);
  const [name, setName] = useState("");
  const [focusedParameter,setFocusedParameter]=useState('Nome da análise');
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState<any>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [draftMessage, setDraftMessage] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const restoring = useRef<any>(null);
  const submitted = useRef(false);
  const draftKey = "radar:draft:v1:" + userId;
  useEffect(() => {
    let active=true;
    (async()=>{
    try {
      let local=null;try{local=JSON.parse(localStorage.getItem(draftKey)||'null');}catch{}
      let remote=null;try{remote=await loadAccountState('draft');}catch{if(active)setDraftMessage('Sincronização indisponível; usando rascunho local.');}
      if(!active)return;
      const saved=remote&&(!local||remote.updated>local.updated)?remote:local;
      if (
        saved?.version === 1 &&
        typeof saved.dataset === "string" &&
        saved.filters &&
        saved.params &&
        Array.isArray(saved.stops)
      )
        setDraft(saved);
    } catch {
      setDraftMessage("Não foi possível recuperar o rascunho deste navegador.");
    }
    if(active)setDraftReady(true);
    })();return()=>{active=false;};
  }, [draftKey]);
  useEffect(() => {
    if (!draftReady || draft || submitted.current || (!dataset && !name))
      return;
    const payload={version:1,dataset,filters,method,params,stops,name,updated:new Date().toISOString()};
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify(payload),
      );
      setDraftMessage(
        "Rascunho salvo neste navegador. A prévia será consultada novamente ao retomar.",
      );
    } catch {
      setDraftMessage(
        "Não foi possível salvar o rascunho. Mantenha esta página aberta.",
      );
    }
    const timer=setTimeout(()=>{if(!submitted.current)saveAccountState('draft',payload).then(()=>setDraftMessage('Rascunho sincronizado na conta. A prévia será consultada novamente ao retomar.')).catch(()=>setDraftMessage('Rascunho local salvo; sincronização indisponível.'));},400);
    return()=>clearTimeout(timer);
  }, [
    draftReady,
    draft,
    draftKey,
    dataset,
    filters,
    method,
    params,
    stops,
    name,
  ]);
  function discardDraft() {
    saveAccountState('draft',null).catch(()=>setDraftMessage('Rascunho local descartado, mas não foi possível remover a cópia da conta.'));
    try {
      localStorage.removeItem(draftKey);
    } catch {}
    setDraft(null);
    setDataset("");
    setFilters({});
    setName("");
    setParams({ ...parameterDefaults.descriptive });
    setMethod("descriptive");
    setStops(defaultStopwords);
    setPreview(null);
    setStep(0);
    setDraftMessage("Rascunho descartado.");
  }
  function restoreDraft() {
    if (!draft) return;
    restoring.current = draft;
    setDataset(draft.dataset);
    setMethod(draft.method in parameterDefaults ? draft.method : "descriptive");
    setParams(draft.params);
    setStops(draft.stops);
    setName(draft.name || "");
    setFilters(draft.filters);
    setFiltersOpen(true);
    setPreview(null);
    setStep(0);
    setDraft(null);
  }
  const scalingValid = method==='wordscores' ? new Set([...Object.values(params.references||{}),...(params.reference_groups||[]).map((group:any)=>group.position)]).size>=2 : method==='wordfish' ? (params.direction||[]).length===2 && (params.direction||[]).every(Boolean) && params.direction[0]!==params.direction[1] : true;
  const crossDimensions:string[]=params.cross_dimensions||["platform","layer1"];
  const filteredCrossDimensions=crossDimensions.filter((dimension)=>Boolean(filters[dimension]?.length||filters[dimension]===true));
  const descriptiveQuestion=`Quantos textos há por ${dimensionNames[crossDimensions[0]]||crossDimensions[0]} e ${dimensionNames[crossDimensions[1]]||crossDimensions[1]}, agrupados por ${params.period==="day"?"dia":params.period==="year"?"ano":"mês"}?`;
  const parameterHelp:Record<string,string>={
    'Nome da análise':'Identifica a análise na lista e nos arquivos exportados.',
    'Agrupamento temporal':'Define a unidade da série temporal: dia, mês ou ano.',
    'Dimensão do cruzamento 1':'Variável que forma as linhas da tabela de resultados.',
    'Dimensão do cruzamento 2':'Variável que forma as colunas. Evite uma variável já filtrada no recorte.',
    'Plataforma do grupo':'Seleciona documentos dessa plataforma dentro do recorte original.',
    'Categoria do grupo':'Seleciona documentos que receberam esse tipo na Camada 2.',
    'Data inicial do grupo':'Primeiro dia incluído no grupo de referência.',
    'Data final do grupo':'Último dia incluído no grupo de referência.',
    'Palavra do grupo':'Seleciona textos que contenham esta expressão, sem diferenciar maiúsculas de minúsculas.',
    'Posição do grupo':'Posição conhecida atribuída a todos os documentos que correspondem ao grupo.',
    'Posição da referência':'Posição conhecida atribuída ao texto selecionado.',
  };
  const suggestedName = [
    methodNames[method] || method,
    filters.platform || "Todas as plataformas",
    filters.start_date || filters.end_date
      ? `${filters.start_date || "início"} a ${filters.end_date || "hoje"}`
      : new Date().toLocaleDateString("pt-BR"),
    filters.layer2?.join(", "),
  ]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 200);
  useEffect(() => {
    const selected = new URLSearchParams(window.location.search).get("method");
    if (selected && methods.some((m) => m.id === selected)) {
      setMethod(selected);
      setParams({ ...parameterDefaults[selected] });
    }
  }, []);
  useEffect(() => {
    api("/datasets")
      .then((d) => setDatasets(list(d)))
      .catch((e) => setError(e.message));
    api("/analyses?page_size=100")
      .then((items) => {
        const arr = Array.isArray(items) ? items : items.items || [];
        setSourceAnalyses(arr.filter((a: any) => a.status === "completed"));
      })
      .catch(() => {});
  }, []);
  useEffect(()=>{const from=new URLSearchParams(window.location.search).get('from');if(!from)return;api('/analyses/'+encodeURIComponent(from)).then(a=>{if(a.status!=='completed')throw Error('Conclua a análise antes de continuar o estudo.');restoring.current={filters:a.filters||{}};setSourceAnalysis(a.id);setDataset(a.dataset_id);setFilters(a.filters||{});setStep(1);}).catch(e=>setError(e.message));},[]);
  useEffect(() => {
    setMeta(null);
    setPreview(null);
    setFilters(restoring.current?.filters || {});
    restoring.current = null;
    setPage(1);
    if (dataset) {
      api("/datasets/" + dataset + "/metadata")
        .then(setMeta)
        .catch((e) => setError(e.message));
      api("/datasets/" + dataset + "/date-range")
        .then(setDateRange)
        .catch(() => setDateRange(null));
      api('/datasets/'+dataset+'/summary').then(setDatasetSummary).catch(()=>setDatasetSummary(null));
    } else {
      setMeta(null);
      setDateRange(null);
      setDatasetSummary(null);
    }
  }, [dataset]);
  useEffect(()=>{if(method==='bertopic'&&meta?.defaults)setParams(p=>({...p,embedding_model:p.embedding_model||meta.defaults.embedding_model,embedding_revision:p.embedding_revision||meta.defaults.embedding_revision}));},[method,meta]);
  const getPreview = async (p = 1) => {
    setBusy(true);
    setError("");
    try {
      setPreview(sourceAnalysis ? await api(`/analyses/${sourceAnalysis}/documents?page=${p}&page_size=10`) : await post("/corpus/preview", {
          dataset_id: dataset,
          filters,
          page: p,
          page_size: 10,
        }),
      );
      setPage(p);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const setFilter = (k: string, v: any) => {
    if (sourceAnalysis) {
      setSourceAnalysis("");
      setError("O recorte foi alterado. Esta execução iniciará um novo estudo; as análises anteriores conservarão o recorte original.");
    }
    setFilters((f) => {
      const n = { ...f };
      if (v === "" || (Array.isArray(v) && v.length === 0)) delete n[k];
      else n[k] = v;
      if(k==='layer2'&&(!Array.isArray(v)||v.length===0))delete n.layer2_exclusive;
      return n;
    });
    setPreview(null);
  };
  const applyStudyPeriod=(period:{start_date:string;end_date:string})=>{
    if(sourceAnalysis){setSourceAnalysis('');setError('O recorte foi alterado. Esta execução iniciará um novo estudo; as análises anteriores conservarão o recorte original.');}
    setFilters(current=>({...current,start_date:period.start_date,end_date:period.end_date}));
    setPreview(null);setPage(1);
  };
  const addStopwords = (input: string) => {
    const entries = input.split(/[\s,;]+/u).map((value) => value.trim().toLocaleLowerCase("pt-BR")).filter(Boolean);
    setStops((current) => [...new Set([...current, ...entries])]);
  };
  const previewFrequentTerms=async()=>{
    setBusy(true);setError("");
    try {
      const response=sourceAnalysis?await api(`/analyses/${sourceAnalysis}/documents?page=1&page_size=100`):await post("/corpus/preview",{dataset_id:dataset,filters,page:1,page_size:100});
      const ignored=new Set(stops.map((term)=>term.toLocaleLowerCase("pt-BR")));
      const counts=new Map<string,number>();
      for(const document of response.items||response.documents||[]){
        const clean=String(document.text||"").replace(/https?:\/\/\S+|www\.\S+/giu," ");
        for(const term of clean.toLocaleLowerCase("pt-BR").match(/[\p{L}]{2,}/gu)||[]){
          if(!ignored.has(term))counts.set(term,(counts.get(term)||0)+1);
        }
      }
      setSampleTerms([...counts].sort((a,b)=>b[1]-a[1]).slice(0,20).map(([term,count])=>({term,count})));
    }catch(e:any){setError(e.message);}finally{setBusy(false);}
  };
  const  available = (id: string) => {
    const c = meta?.capabilities?.[id];
    return typeof c === "object" ? c.available : c !== false;
  };
  async function execute() {
    setBusy(true);
    setError("");
    try {
      const r = await post("/analyses", {
        name: name.trim() || suggestedName,
        dataset_id: dataset,
        source_analysis_id: sourceAnalysis || undefined,
        analysis_type: method,
        filters,
        parameters: { ...params, stopwords: stops },
        stopwords: stops,
      });
      submitted.current = true;
      try {
        localStorage.removeItem(draftKey);
      } catch {}
      await saveAccountState('draft',null).catch(()=>{});
      router.push("/analyses/" + r.id);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        title="Nova análise"
        text="Selecione os dados, escolha um método e configure sua análise."
      />
      {draft && (
        <section className="draft-banner" aria-label="Rascunho disponível">
          <div>
            <strong>Continuar uma análise não enviada?</strong>
            <p>
              {draft.name || methodNames[draft.method] || "Rascunho"} · salvo em{" "}
              {date(draft.updated)}
            </p>
            <small>
              Somente configurações; a disponibilidade da base e os documentos
              serão verificados novamente.
            </small>
          </div>
          <Button onClick={restoreDraft}>Retomar rascunho</Button>
          <Button variant="outline" onClick={discardDraft}>
            Descartar rascunho
          </Button>
        </section>
      )}
      {!draft && draftMessage && (
        <div className="draft-status">
          <span role="status">{draftMessage}</span>
          {dataset && (
            <button className="text-button" onClick={discardDraft}>
              Descartar rascunho
            </button>
          )}
        </div>
      )}
      <div className="steps">
        {[
          "Recorte dos dados",
          "Tipo de análise",
          "Parâmetros",
          "Revisar e executar",
        ].map((s, i) => (
          <div
            key={s}
            className={i === step ? "current" : i < step ? "done" : ""}
          >
            <span>{i < step ? <Check size={14} /> : i + 1}</span>
            {i < step ? (
              <button
                className="step-return"
                onClick={() => setStep(i)}
                aria-label={"Voltar para " + s}
              >
                {s}
              </button>
            ) : (
              s
            )}
            {i < 3 && <i />}
          </div>
        ))}
      </div>
      {error && <Notice>{error}</Notice>}
      <section className="panel wizard-panel" inert={!!draft||!draftReady}>
        <div className="wizard-section">
          <span className="eyebrow">ETAPA {step + 1} DE 4</span>
          <h2 ref={stepHeading} tabIndex={-1}>
            {
              [
                "Defina seu corpus",
                "Escolha sua perspectiva",
                "Configure os parâmetros",
                "Revise sua análise",
              ][step]
            }
          </h2>
          <p>
            {
              [
                "Selecione uma base autorizada e refine os dados que deseja investigar.",
                "Escolha o método adequado à sua pergunta de pesquisa.",
                "As configurações serão salvas junto com a execução.",
                "Confira o recorte e as decisões metodológicas antes de executar.",
              ][step]
            }
          </p>
        </div>
        {step === 0 ? (
          <>
            <h3 className="form-block-title">1. Base de pesquisa</h3>
            <Field label="Dataset">
              <select
                value={dataset}
                onChange={(e) => { if (sourceAnalysis) { setSourceAnalysis(""); setError("A base foi alterada. Esta execução iniciará um novo estudo."); } setDataset(e.target.value); }}
              >
                <option value="">Selecione um dataset</option>
                {datasets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.display_name || d.name}
                  </option>
                ))}
              </select>
            </Field>
            {!datasets.length && (
              <Empty
                title="Nenhum dataset autorizado"
                text="O administrador precisa descobrir a base científica, validar o mapeamento e conceder acesso ao dataset."
              />
            )}
            {meta && (
              <>
                {dateRange && dateRange.min && dateRange.max && (
                  <p className="dataset-period">
                    Dados disponíveis: de {new Date(dateRange.min).toLocaleDateString("pt-BR")} a {new Date(dateRange.max).toLocaleDateString("pt-BR")}
                  </p>
                )}
                {typeof datasetSummary?.total==="number"&&<p className="dataset-period">Ficha da base: {datasetSummary.total.toLocaleString('pt-BR')} comentários · {(datasetSummary.platforms||[]).map(researchLabel).join(', ')} · {datasetSummary.start?new Date(datasetSummary.start).toLocaleDateString('pt-BR'):'sem data'} a {datasetSummary.end?new Date(datasetSummary.end).toLocaleDateString('pt-BR'):'sem data'}. {datasetSummary.note}</p>}
                <Field label="Encadear em outra análise (opcional)">
                  <select
                    value={sourceAnalysis}
                    onChange={(e) => {const id=e.target.value;setSourceAnalysis(id);const a=sourceAnalyses.find((r:any)=>r.id===id);if(a){restoring.current={filters:a.filters||{}};setDataset(a.dataset_id);setFilters(a.filters||{});}else setPreview(null);}}
                  >
                    <option value="">Nenhuma (nova análise)</option>
                    {sourceAnalyses.map((a: any) => (
                      <option key={a.id} value={a.id}>
                        {a.name} · {a.analysis_type}
                      </option>
                    ))}
                  </select>
                  <small>Continua com o mesmo recorte e a mesma versão preservada dos dados. Para mudar o recorte, inicie um novo estudo.</small>
                </Field>
                <p>
                  Sem filtros de classificação, a análise usa os textos do
                  recorte independentemente das camadas.
                </p>
                {!!meta.unavailable_dimensions?.length && (
                  <Notice>
                    Dimensões sem mapeamento nesta fonte:{" "}
                    {meta.unavailable_dimensions
                      .map(
                        (k: string) =>
                          (
                            ({
                              collection: "coleta específica",
                              layer1: "Camada 1",
                              layer2: "Camada 2",
                              layer3: "Camada 3 (N1–N5)",
                              layer4: "Camada 4 (NLI)",
                            }) as any
                          )[k] || k,
                      )
                      .join(", ")}
                    . Elas não serão estimadas nem substituídas por outras
                    classificações.
                  </Notice>
                )}
                <h3 className="form-block-title">2. Período</h3>
                {meta.fields?.includes?.("created_at") ||
                meta.fields?.created_at ? (<>
                  <div className="form-grid">
                    <Field label="Data inicial">
                      <input
                        type="date"
                        value={filters.start_date || ""}
                        onChange={(e) =>
                          setFilter("start_date", e.target.value)
                        }
                      />
                    </Field>
                    <Field label="Data final">
                      <input
                        type="date"
                        min={filters.start_date || undefined}
                        value={filters.end_date || ""}
                        onChange={(e) => setFilter("end_date", e.target.value)}
                      />
                    </Field>
                  </div>
                  {(meta.study_periods||[]).map((period:{id:string;label:string;start_date:string;end_date:string})=><div className="study-period-preset" key={period.id}><Button type="button" variant="outline" onClick={()=>applyStudyPeriod(period)}>Usar {period.label}: {period.start_date.split('-').reverse().join('/')} a {period.end_date.split('-').reverse().join('/')}</Button><small>As duas datas entram no recorte. Textos sem data de publicação ficam fora.</small></div>)}
                  </>
                ) : (
                  <p>Esta base não dispõe de data para recorte.</p>
                )}
                <details
                  className="optional-filters"
                  open={filtersOpen}
                  onToggle={(e) => setFiltersOpen(e.currentTarget.open)}
                >
                  <summary>
                    3. Filtros opcionais · plataformas, categorias e palavras
                  </summary>
                  <p>
                    Sem seleção, entram todos os valores do período. Camada 2
                    aceita um ou mais tipos.
                  </p>
                  <div className="form-grid">
                    {[
                      "platform",
                      "collection",
                      "layer1",
                      "layer2",
                      "layer3",
                      "layer4",
                    ]
                      .filter(
                        (k) =>
                          meta.fields?.includes?.(k) ||
                          meta.fields?.[k] ||
                          meta.values?.[k],
                      )
                      .map((k) => (
                        <Field
                          key={k}
                          label={
                            (
                              {
                                platform: "Plataforma",
                                collection: "Coleta",
                                layer1: "Camada 1 · Classificação",
                                layer2: "Camada 2 · Categoria",
                                layer3: "Camada 3 · Hostilidade",
                                layer4: "Camada 4 · Dimensão discursiva",
                              } as any
                            )[k]
                          }
                        >
                          {k === "layer2" ? (
                            <div
                              className="category-picker"
                              role="group"
                              aria-label="Camada 2 · Tipos de preconceito"
                            >
                              <button
                                type="button"
                                className="text-button"
                                onClick={() => setFilter("layer2", [])}
                              >
                                Todos os tipos
                              </button>
                              <div className="category-options">
                                {(meta.values?.layer2 || []).map(
                                  (value: string) => (
                                    <label key={value}>
                                      <input
                                        type="checkbox"
                                        checked={(
                                          filters.layer2 || []
                                        ).includes(value)}
                                        onChange={(e) =>
                                          setFilter(
                                            "layer2",
                                            e.target.checked
                                              ? [
                                                  ...(filters.layer2 || []),
                                                  value,
                                                ]
                                              : (filters.layer2 || []).filter(
                                                  (v: string) => v !== value,
                                                ),
                                          )
                                        }
                                      />
                                      <span>{researchLabel(value)}</span>
                                    </label>
                                  ),
                                )}
                              </div>
                              <p>
                                {filters.layer2?.length
                                  ? `${filters.layer2.length} tipo(s) selecionado(s). Inclui textos com qualquer um desses tipos.`
                                  : "Todos os tipos · sem filtro de categoria."}
                              </p>
                              {!!filters.layer2?.length&&<label className="exclusive-category-filter"><input type="checkbox" checked={!!filters.layer2_exclusive} onChange={event=>setFilter('layer2_exclusive',event.target.checked?true:'')}/><span>Somente textos sem outros tipos de preconceito</span></label>}
                              {!!filters.layer2?.length&&<small>Textos com vários rótulos entram quando qualquer tipo selecionado coincide. Ative a opção acima para excluir textos que também tenham tipos não selecionados, como ódio político.</small>}
                            </div>
                          ) : (
                            <select
                              value={String(filters[k] ?? "")}
                              onChange={(e) =>
                                setFilter(
                                  k,
                                  (meta.values?.[k] || []).find(
                                    (v: any) => String(v) === e.target.value,
                                  ) ?? e.target.value,
                                )
                              }
                            >
                              <option value="">Todos os valores</option>
                              {(meta.values?.[k] || []).map((v: any) => (
                                <option key={String(v)} value={String(v)}>
                                  {researchLabel(v)}
                                </option>
                              ))}
                            </select>
                          )}
                        </Field>
                      ))}
                    <Field label="Palavra-chave (opcional)">
                      <input
                        placeholder="Busque uma expressão no texto"
                        value={filters.keyword || ""}
                        onChange={(e) => setFilter("keyword", e.target.value)}
                      />
                    </Field>
                  </div>
                </details>
                <h3 className="form-block-title">4. Confira os documentos</h3>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => getPreview()}
                >
                  {busy ? (
                    <Loader2 className="spin" size={16} />
                  ) : (
                    <Search size={16} />
                  )}
                  {busy ? "Consultando documentos…" : "Pré-visualizar corpus"}
                </Button>
              </>
            )}
            {preview && (
              <div className="preview">
                <h3>
                  {(preview.total ?? preview.count ?? 0).toLocaleString(
                    "pt-BR",
                  )}{" "}
                  documentos encontrados
                </h3>
                {typeof datasetSummary?.total==="number"&&<p>{(preview.total??0).toLocaleString('pt-BR')} de {datasetSummary.total.toLocaleString('pt-BR')} documentos da base</p>}
                <p>Amostra paginada do recorte selecionado.</p>
                <DataTable rows={preview.items || preview.documents || []} />
                <Pagination
                  page={page}
                  setPage={(p) => getPreview(p)}
                  next={page * 10 < (preview.total ?? preview.count ?? 0)}
                />
              </div>
            )}
          </>
        ) : step === 1 ? (
          <div className="method-grid">
            {methods.map((m) => (
              <button
                key={m.id}
                className={"method-card " + (method === m.id ? "selected" : "")}
                disabled={!available(m.id)}
                onClick={() => {
                  setMethod(m.id);
                  setParams({ ...parameterDefaults[m.id] });
                }}
              >
                <span className="method-icon">
                  <m.icon size={25} />
                </span>
                <h3>{m.name}</h3>
                <p>{m.description}</p>
                {!available(m.id) && (
                  <small>
                    {meta?.capabilities?.[m.id]?.reason ||
                      "Requisitos indisponíveis neste dataset."}
                  </small>
                )}
                {method === m.id && (
                  <CheckCircle2 className="selected-check" size={18} />
                )}
              </button>
            ))}
          </div>
        ) : step === 2 ? (
          <div className="wizard-parameter-layout">
            <div className="wizard-parameter-main" onFocusCapture={event=>{const label=(event.target as HTMLElement).closest('.field')?.querySelector('label')?.textContent?.trim();if(label)setFocusedParameter(label);}}>
            <div className="form-grid">
              <Field label="Nome da análise">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={suggestedName}
                  maxLength={200}
                />
                <button
                  className="text-button"
                  onClick={() => setName(suggestedName)}
                >
                  Usar nome sugerido
                </button>
              </Field>
              {["lda", "bertopic"].includes(method) && (
                <Field label="Algoritmo de tópicos">
                  <select
                    value={method}
                    onChange={(e) => {
                      setMethod(e.target.value);
                      setParams({ ...parameterDefaults[e.target.value] });
                    }}
                  >
                    <option value="lda">LDA</option>
                    <option value="bertopic" disabled={!available("bertopic")}>
                      BERTopic
                    </option>
                  </select>
                </Field>
              )}
              {["lda", "bertopic"].includes(method) && (
                <Field
                  label={
                    method === "lda"
                      ? "Número de tópicos"
                      : "Tamanho mínimo do tópico"
                  }
                >
                  <input
                    type="number"
                    min="2"
                    value={
                      params[
                        method === "lda" ? "n_topics" : "min_topic_size"
                      ] ?? ""
                    }
                    onChange={(e) =>
                      setParams({
                        ...params,
                        [method === "lda" ? "n_topics" : "min_topic_size"]:
                          Number(e.target.value),
                      })
                    }
                  />
                </Field>
              )}
              {method === "bertopic" && (
                <Field label="Modelo de embeddings">
                  <input
                    value={params.embedding_model || ""}
                    onChange={(e) =>
                      setParams({ ...params, embedding_model: e.target.value })
                    }
                    placeholder="Identificador exato do modelo"
                  />
                </Field>
              )}
              {method === "lexical" && (
                <>
                  {[
                    ["min_frequency", "Frequência mínima"],
                    ["max_terms", "Número máximo de termos"],
                    ["window", "Janela de coocorrência"],
                  ].map(([k, l]) => (
                    <Field key={k} label={l}>
                      <input
                        type="number"
                        min="1"
                        value={params[k] ?? ""}
                        onChange={(e) =>
                          setParams({ ...params, [k]: Number(e.target.value) })
                        }
                      />
                    </Field>
                  ))}
                </>
              )}
              {["wordscores", "wordfish"].includes(method) && (
                <Field label="Método de posicionamento">
                  <select value={method} onChange={(event)=>{const next=event.target.value;setMethod(next);setParams({...parameterDefaults[next]});}}>
                    <option value="wordscores">Wordscores · referências conhecidas</option>
                    <option value="wordfish">Wordfish · posições estimadas</option>
                  </select>
                </Field>
              )}
              {["wordscores", "wordfish"].includes(method) && (
                <Field label="Unidade de análise">
                  <select
                    value={params.unit || "document"}
                    onChange={(e) =>
                      setParams({
                        ...params,
                        unit: e.target.value,
                        unit_identity: "platform_author",
                        references: {},
                        direction: [],
                        reference_labels: {},
                      })
                    }
                  >
                    <option value="document">Documento</option>

                  </select>
                </Field>
              )}
              {["wordscores", "wordfish"].includes(method) && dataset && (
                <ScalingParameters dataset={dataset} filters={filters} method={method} params={params} metadata={meta} onChange={setParams}/>
              )}
              {method === "bertopic" && (
                <Field label="Revisão exata do modelo de embeddings">
                  <input
                    value={params.embedding_revision || ""}
                    onChange={(e) =>
                      setParams({
                        ...params,
                        embedding_revision: e.target.value,
                      })
                    }
                  />
                  <small>Modelo multilíngue com revisão fixada. A estratégia abaixo define o tratamento dos textos maiores que a janela do encoder.</small>
                </Field>
              )}
              {method==='bertopic'&&<Field label="Textos longos"><select value={params.long_text_strategy||'chunk_mean'} onChange={e=>setParams({...params,long_text_strategy:e.target.value})}><option value="chunk_mean">Ler todos os trechos e combinar embeddings</option><option value="truncate">Usar somente o início do texto</option></select><small>Trechos sem sobreposição; média ponderada por tokens, mantendo um embedding por documento. A escolha é registrada para reprodução e exige validação científica.</small></Field>}
              {method === "descriptive" && (
                <>
                  <Field label="Agrupamento temporal">
                    <select
                      value={params.period || "month"}
                      onChange={(e) => setParams({ ...params, period: e.target.value })}
                    >
                      <option value="day">Dia</option>
                      <option value="month">Mês</option>
                      <option value="year">Ano</option>
                    </select>
                  </Field>
                  {[0, 1].map((i) => (
                    <Field key={i} label={"Dimensão do cruzamento " + (i + 1)}>
                      <select
                        value={
                          (params.cross_dimensions || ["platform", "layer1"])[i]
                        }
                        onChange={(e) => {
                          const dims = [
                            ...(params.cross_dimensions || ["platform", "layer1"]),
                          ];
                          dims[i] = e.target.value;
                          setParams({ ...params, cross_dimensions: dims });
                        }}
                      >
                        {(meta?.fields || [])
                          .filter((f: string) =>
                            [
                              "platform",
                              "layer1",
                              "layer2",
                              "layer3",
                              "layer4",
                              "collection",
                            ].includes(f),
                          )
                          .map((f: string) => (
                            <option key={f} value={f}>
                              {(
                                {
                                  platform: "Plataforma",
                                  layer1: "Camada 1 · Classificação",
                                  layer2: "Camada 2 · Categoria",
                                  layer3: "Camada 3 · Hostilidade",
                                  layer4: "Camada 4 · Dimensão discursiva",
                                  collection: "Coleta",
                                  author: "Autor",
                                } as any
                              )[f] || f}{filters[f]?.length||filters[f]===true?" (já filtrada)":""}
                            </option>
                          ))}
                      </select>
                    </Field>
                  ))}
                </>
              )}
              {method === "descriptive" && (
                <Notice>Pergunta desta análise: {descriptiveQuestion}</Notice>
              )}
              {method === "descriptive" && filteredCrossDimensions.length>0 && (
                <Notice>{filteredCrossDimensions.map((dimension)=>dimensionNames[dimension]||dimension).join(", ")} já está no filtro. O cruzamento pode ter apenas uma coluna; considere Camada 2 · Categoria.</Notice>
              )}
              {method === "descriptive" && (
                <p>
                  Para contar textos que possuem dois tipos de preconceito
                  simultaneamente, escolha Camada 2 nas duas dimensões do
                  cruzamento.
                </p>
              )}
              {method === "concordance" && (
                <>
                  <Field label="Termo-alvo">
                    <input
                      value={params.target_term || ""}
                      onChange={(e) =>
                        setParams({ ...params, target_term: e.target.value })
                      }
                      placeholder="Ex: mulher, ódio, discurso"
                    />
                    <small>
                      O sistema buscará esse termo nos textos e mostrará os
                      trechos ao redor (concordância) e as palavras que mais
                      aparecem perto (colocações).
                    </small>
                  </Field>
                  <Field label="Janela de contexto (palavras de cada lado)">
                    <input
                      type="number"
                      min="1"
                      max="20"
                      value={params.window || 5}
                      onChange={(e) =>
                        setParams({ ...params, window: Number(e.target.value) })
                      }
                    />
                  </Field>
                  <Field label="Máximo de exemplos">
                    <input
                      type="number"
                      min="5"
                      max="200"
                      value={params.max_examples || 50}
                      onChange={(e) =>
                        setParams({
                          ...params,
                          max_examples: Number(e.target.value),
                        })
                      }
                    />
                  </Field>
                </>
              )}
              {method === "dictionary" && (
                <>
                  <Field label="Nome do dicionário">
                    <input
                      value={params.dictionary_name || ""}
                      onChange={(e) =>
                        setParams({
                          ...params,
                          dictionary_name: e.target.value,
                        })
                      }
                      placeholder="Ex: Termos de misoginia"
                    />
                  </Field>
                  <Field label="Termos (um por linha)">
                    <textarea
                      value={Array.isArray(params.terms)
                        ? params.terms.join("\n")
                        : ""}
                      rows={6}
                      onChange={(e) =>
                        setParams({
                          ...params,
                          terms: e.target.value
                            .split("\n")
                            .map((t) => t.trim())
                            .filter((t) => t.length > 0),
                        })
                      }
                      placeholder="misoginia\nódio contra mulheres\nviolência de gênero"
                    />
                  </Field>
                  <Field label="Agrupar por dimensão">
                    <select
                      value={params.dimension || "platform"}
                      onChange={(e) =>
                        setParams({ ...params, dimension: e.target.value })
                      }
                    >
                      <option value="platform">Plataforma</option>
                      <option value="layer1">Camada 1 · Classificação</option>
                      <option value="layer2">Camada 2 · Categoria</option>
                      <option value="collection">Coleta</option>
                    </select>
                  </Field>
                </>
              )}
              {method === "contrast" && (
                <>
                  <Field label="Nome do recorte A">
                    <input
                      value={params.label_a || "Recorte A"}
                      onChange={(e) =>
                        setParams({ ...params, label_a: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Nome do recorte B">
                    <input
                      value={params.label_b || "Recorte B"}
                      onChange={(e) =>
                        setParams({ ...params, label_b: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Número de palavras-chave de contraste">
                    <input
                      type="number"
                      min="10"
                      max="100"
                      value={params.top_n || 30}
                      onChange={(e) =>
                        setParams({ ...params, top_n: Number(e.target.value) })
                      }
                    />
                    <small>
                      Palavras ordenadas pela diferença de proporção entre os
                      dois recortes.
                    </small>
                  </Field>
                  <Notice>
                    O recorte B será definido pelos mesmos filtros de plataforma,
                    período e camadas que você selecionou na Etapa 1, mas aplicado
                    aos mesmos documentos do dataset. Para comparar recortes
                    verdadeiramente distintos, crie duas análises separadas e use
                    a exportação/importação de resultados.
                  </Notice>
                </>
              )}
              <details>
                <summary>Parâmetros completos desta execução</summary>
                <pre>{JSON.stringify(params, null, 2)}</pre>
                <p>
                  Configurações iniciais visíveis: revise a adequação à sua
                  pesquisa antes de executar.
                </p>
              </details>
            </div>
            {method === "network" && (
              <Notice>
                {meta?.network_methodology ||
                  "As relações utilizam os autores dos documentos e seus registros-pai."}{" "}
                Os autores são separados por plataforma. Quando não há
                identificador nativo, é usado o nome informado na fonte; autores
                ausentes são excluídos.
              </Notice>
            )}
            {["sentiment", "ner"].includes(method) && (
              <Notice>
                Este método depende de um provider e modelo definidos pelo
                pesquisador na configuração do servidor.
              </Notice>
            )}
            {!["descriptive", "network"].includes(method) && (
              <div className="stopwords">
                <div className="panel-title">
                  <h3>Stopwords desta execução</h3>
                  <button
                    className="text-button"
                    onClick={() => setStops(defaultStopwords)}
                  >
                    Restaurar padrão
                  </button>
                </div>
                <p>
                  A lista afeta apenas esta análise e será registrada
                  integralmente.
                </p>
                <div className="tags">
                  {stops.map((w) => (
                    <span key={w}>
                      {w}
                      <button
                        aria-label={"Remover " + w}
                        onClick={() => setStops(stops.filter((s) => s !== w))}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="inline">
                  <input
                    value={word}
                    onChange={(e) => setWord(e.target.value)}
                    placeholder="Adicionar palavra"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (word.trim()) addStopwords(word);
                        setWord("");
                      }
                    }}
                  />
                  <Button
                    variant="outline"
                    onClick={() => {
                      if (word.trim()) addStopwords(word);
                      setWord("");
                    }}
                  >
                    Adicionar
                  </Button>
                </div>
                <Field label="Adicionar várias palavras de uma vez">
                  <textarea value={pastedWords} onChange={(e) => setPastedWords(e.target.value)} placeholder="Cole palavras separadas por vírgula, espaço ou linha" rows={3} />
                </Field>
                <Button type="button" variant="outline" disabled={!pastedWords.trim()} onClick={() => { addStopwords(pastedWords); setPastedWords(""); }}>Adicionar lista</Button>
                {method==="lexical"&&<><Button type="button" variant="outline" disabled={busy||!dataset} onClick={previewFrequentTerms}>Ver palavras mais frequentes (amostra)</Button>{sampleTerms.length>0&&<div><p>Primeiros 100 documentos do recorte; frequência aproximada para ajustar a lista antes da execução.</p><div className="tags">{sampleTerms.filter(({term})=>!stops.includes(term)).map(({term,count})=><button key={term} type="button" onClick={()=>addStopwords(term)} title="Ignorar este termo">{term} · {count} ×</button>)}</div></div>}</>}
              </div>
            )}
            </div>
            <aside className="wizard-context" aria-label="Resumo do recorte e ajuda dos parâmetros">
              <h3>Resumo da análise</h3>
              <dl><dt>Base</dt><dd>{datasets.find((item:any)=>item.id===dataset)?.display_name||'Selecione uma base'}</dd><dt>Período</dt><dd>{filters.start_date||'Início disponível'} a {filters.end_date||'Fim disponível'}</dd><dt>Documentos</dt><dd>{preview?`${(preview.total??preview.count??0).toLocaleString('pt-BR')} no recorte`:'Atualize a prévia após mudar os filtros'}</dd><dt>Método</dt><dd>{methodNames[method]||method}</dd><dt>Parâmetros</dt><dd>{method==='descriptive'?`Série por ${params.period==='day'?'dia':params.period==='year'?'ano':'mês'}; cruzamento por ${crossDimensions.map(d=>dimensionNames[d]||d).join(' e ')}`:method==='wordscores'?`${Object.keys(params.references||{}).length} textos e ${(params.reference_groups||[]).length} grupos de referência`:`${Object.keys(params).length} configuração(ões)`}</dd></dl>
              <div className="wizard-context-help" role="status"><strong>{focusedParameter}</strong><p>{parameterHelp[focusedParameter]||'Esta escolha será registrada com o resultado para permitir conferência e reprodução.'}</p></div>
            </aside>
          </div>
        ) : (
          <>
            <Field label="Nome da análise">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={suggestedName}
                maxLength={200}
              />
              <small>Se deixar em branco, será usado: {suggestedName}</small>
            </Field>
            <dl className="review">
              <dt>Dataset</dt>
              <dd>{datasets.find((d) => d.id === dataset)?.display_name}</dd>
              <dt>Método</dt>
              <dd>{methodNames[method] || method}</dd>
              {method==="descriptive"&&<><dt>Pergunta respondida</dt><dd>{descriptiveQuestion}</dd></>}
              <dt>Documentos</dt>
              <dd>{preview?.total ?? preview?.count ?? "Prévia necessária"}</dd>
              <dt>Filtros</dt>
              <dd>
                {Object.keys(filters).length ? (
                  <ul className="review-filters">
                    {Object.entries(filters).map(([key, value]) => (
                      <li key={key}>
                        <strong>
                          {dimensionNames[key] ||
                            (
                              {
                                start_date: "Data inicial",
                                end_date: "Data final",
                                keyword: "Palavra-chave",
                              } as Record<string, string>
                            )[key] ||
                            key}
                          :
                        </strong>{" "}
                        {Array.isArray(value)
                          ? value.map(researchLabel).join(", ")
                          : typeof value === "boolean"
                            ? value
                              ? "Sim"
                              : "Não"
                            : researchLabel(value)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  "Todos os documentos da base, sem filtros adicionais."
                )}
              </dd>
              <dt>Parâmetros</dt>
              <dd>
                <dl className="parameter-summary">
                  {Object.entries(params)
                    .filter(([k]) => k !== "stopwords")
                    .map(([k, v]) => (
                      <div key={k}>
                        <dt>{fieldLabel(k)}</dt>
                        <dd>{readable(v)}</dd>
                      </div>
                    ))}
                </dl>
              </dd>
              {!["descriptive", "network"].includes(method) && (
                <>
                  <dt>Palavras ignoradas</dt>
                  <dd>
                    <details>
                      <summary>{stops.length} palavras na lista</summary>
                      {stops.join(", ")}
                    </details>
                  </dd>
                </>
              )}
            </dl>
            <div className="review-edit-actions">
              <Button variant="outline" onClick={() => setStep(0)}>
                Editar recorte
              </Button>
              <Button variant="outline" onClick={() => setStep(1)}>
                Alterar método
              </Button>
              <Button variant="outline" onClick={() => setStep(2)}>
                Editar parâmetros
              </Button>
            </div>
            <Notice>
              As classificações existentes serão utilizadas como filtros. Os
              resultados computacionais exigem interpretação do pesquisador.
            </Notice>
          </>
        )}
        <div className="wizard-actions">
          <Button
            variant="outline"
            disabled={step === 0 || busy}
            onClick={() => setStep(step - 1)}
          >
            <ArrowLeft size={16} />
            Voltar
          </Button>
          <span role="status">
            {step === 0
              ? !dataset
                ? "Selecione uma base para começar."
                : !preview
                  ? "Pré-visualize os documentos para continuar."
                  : !(preview.total ?? preview.count)
                    ? "Nenhum documento. Ajuste os filtros e consulte novamente."
                    : "Recorte conferido. Escolha o método na próxima etapa."
              : step >= 2 && !scalingValid
                ? "Defina duas referências distintas para continuar."
                : step === 3
                  ? "A execução começa somente ao confirmar."
                  : "Você pode voltar sem perder suas escolhas."}
          </span>
          <Button
            disabled={
              busy ||
              (step === 0 && !(preview?.total ?? preview?.count)) ||
              (step >= 2 && !scalingValid) ||
              (step === 1 && !available(method))
            }
            onClick={() => (step < 3 ? setStep(step + 1) : execute())}
          >
            {busy ? (
              <Loader2 className="spin" size={16} />
            ) : step === 3 ? (
              <>
                <Play size={16} />
                Executar análise
              </>
            ) : (
              <>
                Próximo
                <ArrowRight size={16} />
              </>
            )}
          </Button>
        </div>
      </section>
    </>
  );
}
