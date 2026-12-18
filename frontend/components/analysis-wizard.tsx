"use client";
import { ScrollableRegion } from "./scrollable-region";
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
import { FilterChoices, DatasetDictionaryFields, displayDate, listValue } from "./wizard-fields";
import { CsvSource } from "./csv-source";
import ResultCharts from "./result-charts";
import ResetPassword from "./reset-password";
import { ScalingParameters } from "./scaling-parameters";
import { methodNames, dimensionNames } from "@/lib/result-export";
import { fieldLabel, parameterValue, reviewParameters } from "./corpus-summary";
import { FieldTable } from "./field-table";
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
  const [showCsv, setShowCsv] = useState(false);
  const [sourceAnalyses, setSourceAnalyses] = useState<any[]>([]);
  const [dataset, setDataset] = useState("");
  const [sourceAnalysis, setSourceAnalysis] = useState("");
  const [meta, setMeta] = useState<any>(null);
  const [dateRange, setDateRange] = useState<{min:string|null;max:string|null}|null>(null);
  const [datasetSummary,setDatasetSummary]=useState<any>(null);
  const [filters, setFilters] = useState<Record<string, any>>({});
  const scope = JSON.stringify([dataset, sourceAnalysis, filters]);
  const [previewData, setPreviewData] = useState<{scope:string; data:any} | null>(null);
  const preview = previewData?.scope === scope ? previewData.data : null;
  const [previewBusy, setPreviewBusy] = useState(false);
  const previewRequest = useRef(0);
  const [metadataDataset, setMetadataDataset] = useState("");
  const csvSession = useRef(0);
  const activeCsvSession = csvSession.current;
  const setPreview = (_:null) => { ++previewRequest.current; setPreviewData(null); };
  const [csvNotice,setCsvNotice] = useState("");
  const [method, setMethod] = useState("descriptive");
  const [params, setParams] = useState<Record<string, any>>(
    parameterDefaults.descriptive,
  );
  const [stops, setStops] = useState(defaultStopwords);
  const [word, setWord] = useState("");
  const [suggestionCount,setSuggestionCount] = useState(20);
  const [sampleSize,setSampleSize] = useState<number | null>(null);
  const [showFrequency,setShowFrequency] = useState(false);
  const [sampleRefresh,refreshSample] = useState(0);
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
  const submitting = useRef(false);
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
        !new URLSearchParams(window.location.search).has("reconfigure") && !new URLSearchParams(window.location.search).has("from") && saved?.version === 1 &&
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
    const payload={version:1,dataset,sourceAnalysis,filters,method,params,stops,name,updated:new Date().toISOString()};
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
    sourceAnalysis,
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
    setSourceAnalysis("");
    restoring.current=null;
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
    restoring.current = draft.dataset !== dataset ? draft : null;
    setSourceAnalysis(draft.sourceAnalysis || "");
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
  const direction = (params.direction || []).filter(Boolean);
  const scalingValid = method === "wordscores"
    ? new Set([...Object.values(params.references || {}), ...(params.reference_groups || []).map((g:any) => g.position)]).size >= 2
    : method !== "wordfish" || direction.length === 0 || (direction.length === 2 && direction[0] !== direction[1]);
  const dimensionOptions = (meta?.fields || []).filter((key:string) => ["platform","collection","layer1","layer2","layer3","layer4"].includes(key));
  const hasDate = meta?.fields?.includes("created_at");
  const crossDimensions: string[] = dimensionOptions.length < 2 ? [] : [...new Set<string>([...(params.cross_dimensions || []),...dimensionOptions].filter((key:string) => dimensionOptions.includes(key)))].slice(0,2);
  const filteredCrossDimensions = crossDimensions.filter(key => listValue(filters[key]).length === 1);
  const descriptiveQuestion = crossDimensions.length === 2
    ? "Quantos documentos há por " + crossDimensions.map(key=>dimensionNames[key]).join(" e ") + "?"
    : "Quantos documentos há no recorte?";
  const methodFamily = method==="bertopic" ? "lda" : method==="wordfish" ? "wordscores" : method;
  const dictionaryEntries = (params.dictionaries || [{name:params.dictionary_name,terms:params.terms}]).map((d:any,i:number)=>({name:d.name?.trim() || "Dicionário "+(i+1),terms:d.terms||[]}));
  const validDictionary = dictionaryEntries.every((d:any)=>d.terms.length && d.name.length<=150) && new Set(dictionaryEntries.map((d:any)=>d.name.toLocaleLowerCase("pt-BR"))).size===dictionaryEntries.length;
  const selectedDataset = datasets.find(d=>d.id===dataset);
  const knownModelClassifications = selectedDataset?.source_schema==="public" && ["analise_bert_fonte","periodo_eleicoes_1_turno_bert"].includes(selectedDataset?.source_table);
  const dictionaryDimensions = [...dimensionOptions, ...(meta?.fields?.includes("created_at")?["day"]:[]),
    ...(dimensionOptions.includes("platform")&&dimensionOptions.includes("layer2")?["platform_layer2"]:[])];
  const corpusSize = Number(preview?.total ?? preview?.count ?? 0);
  const topicMinimum = Math.max(2, Math.min(corpusSize, Math.max(10, Math.ceil(corpusSize / 1000))));
  const lexicalInvalid = method==="lexical" && ["min_frequency","max_terms","window"].some(key =>
    !Number.isInteger(params[key]) || params[key]<1 || params[key]>({window:50,max_terms:1000} as Record<string,number>)[key]);
  const effectiveParams = method === "descriptive" ? { ...params, cross_dimensions: crossDimensions } : method==="dictionary" ? {...params, dictionaries:dictionaryEntries, dimension: dictionaryDimensions.includes(params.dimension) ? params.dimension : ""} : method==="concordance"?{...params,ignore_accents:true}:params;
  const analysisName = methodNames[method] || methods.find(m=>m.id===method)?.name || method;
  const parameterHelp:Record<string,string>={
    'Exemplos na apresentação inicial':'Define quantos trechos aparecem primeiro. Todas as ocorrências são contadas; as demais ficam disponíveis na tabela.',
    'Agrupar formas da mesma palavra':'Define como formas flexionadas entram no vocabulário usado para descrever os tópicos.',
    'Agrupar por dimensão':'Divide os resultados por um campo disponível no recorte.',
    'Adicionar palavras':'Cole palavras separadas por espaço, vírgula, ponto e vírgula ou linha e confirme em Adicionar.',
    'Termos do dicionário':'Cada termo ou expressão será contado no recorte e nos grupos escolhidos.',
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
  const categories = listValue(filters.layer2);
  const suggestedName = [analysisName, listValue(filters.layer1).map(researchLabel).join(" / "), categories.length ? (categories.length === 1 ? researchLabel(categories[0]) : categories.length + " categorias") : "", listValue(filters.platform).length === 1 ? researchLabel(listValue(filters.platform)[0]) : ""].filter(Boolean).join(" · ").slice(0,200);
  useEffect(() => {
    const selected = new URLSearchParams(window.location.search).get("method");
    if (selected && selected in parameterDefaults) {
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
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const reconfigure = query.get("reconfigure");
    const id = reconfigure || query.get("from");
    if (!id) return;
    let active = true;
    api("/analyses/" + encodeURIComponent(id)).then(a => {
      if (!active) return;
      if (!reconfigure && (a.status !== "completed" || !a.execution?.snapshot_id)) throw Error("Esta análise não tem corpus preservado. Selecione a base para iniciar um novo estudo.");
      const restoredFilters = a.filters || {};
      restoring.current = {dataset:a.dataset_id, filters:restoredFilters};
      // A failed run can be adjusted against the current source.
      const preserved = a.status === "completed" && (a.execution?.snapshot_id);
      setSourceAnalysis(!reconfigure || (preserved && a.analysis_type !== "contrast") ? a.id : "");
      setDataset(a.dataset_id);setFilters(restoredFilters);setDraft(null);
      if (reconfigure) {
        setMethod(a.analysis_type);
        const p = {...parameterDefaults[a.analysis_type], ...a.parameters};
        if(Array.isArray(p.target_terms)) p.target_term=p.target_terms.join("; ");
        if (p.reference_labels) p.reference_labels = {};
        setParams(p);
        const ignored = new Set<string>(p.stopwords ?? defaultStopwords);
        const term = query.get("ignore")?.trim().toLocaleLowerCase("pt-BR");
        if(term) ignored.add(term);
        setStops(Array.from(ignored));
        setStep(2);
      } else setStep(1);
    }).catch(e=>{if(active)setError(e.message);});
    return () => {active=false;};
  }, []);
  useEffect(() => {
    let active = true;
    const restored = restoring.current?.dataset === dataset ? restoring.current.filters : null;
    restoring.current = null;
    setMetadataDataset(""); setMeta(null);setPreview(null);setDateRange(null);setDatasetSummary(null);
    setFilters(restored || {}); setPage(1);
    if (dataset) {
      api("/datasets/" + dataset + "/metadata").then(value => {
        if (!active) return;
        setMeta(value);setMetadataDataset(dataset);
        if (!restored) setFilters(value.default_filters || {});
      }).catch(e=>{if(active)setError(e.message);});
      api("/datasets/" + dataset + "/date-range").then(v=>{if(active)setDateRange(v);}).catch(()=>{});
      api("/datasets/" + dataset + "/summary").then(v=>{if(active)setDatasetSummary(v);}).catch(()=>{});
    }
    return () => {active=false;};
  }, [dataset]);
  useEffect(()=>{if(method==='bertopic'&&meta?.defaults)setParams(p=>({...p,embedding_model:p.embedding_model||meta.defaults.embedding_model,embedding_revision:p.embedding_revision||meta.defaults.embedding_revision}));},[method,meta]);
  const getPreview = useCallback(async (p = 1) => {
    if (!dataset || metadataDataset !== dataset) return;
    const key = ++previewRequest.current;
    setPreviewBusy(true);setError("");
    try {
      const data = sourceAnalysis ? await api("/analyses/" + sourceAnalysis + "/documents?page="+p+"&page_size=10")
        : await post("/corpus/preview", {dataset_id:dataset, filters, page:p, page_size:10});
      if (key === previewRequest.current) {setPreviewData({scope,data});setPage(p);}
    } catch (e:any) {if(key===previewRequest.current){setPreviewData(null);setError(e.message);}}
    finally {if(key===previewRequest.current)setPreviewBusy(false);}
  }, [dataset,metadataDataset,scope,sourceAnalysis,filters]);
  useEffect(() => {
    setPreviewBusy(Boolean(dataset));
    const timer=setTimeout(()=>{void getPreview();},300);
    return () => {clearTimeout(timer);++previewRequest.current;};
  }, [getPreview]);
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
  useEffect(() => {
    if (method !== "lexical" || step !== 2 || !dataset) return;
    let active=true;
    const timer=setTimeout(()=>{
      post("/corpus/terms/suggestions",{dataset_id:dataset,source_analysis_id:sourceAnalysis||undefined,filters,stopwords:stops,limit:suggestionCount})
        .then(data=>{if(active){setSampleTerms(data.items || []);setSampleSize(data.sample_size??0);}})
        .catch(e=>{if(active)setError(e.message);});
    },250);
    return ()=>{active=false;clearTimeout(timer);};
  },[sampleRefresh,suggestionCount,method,step,dataset,sourceAnalysis,filters,stops]);
  const  available = (id: string) => {
    if (!meta || (sourceAnalysis && id==="contrast") || (["lexical","lda","bertopic","concordance","dictionary","contrast","wordscores","wordfish"].includes(id) && !meta.fields?.includes("text"))) return false;
    const c = meta?.capabilities?.[id];
    return typeof c === "object" ? c.available : c !== false;
  };
  function selectPrevious(id:string) {
    setSourceAnalysis(id);
    const previous = sourceAnalyses.find((item:any)=>item.id===id);
    if (previous) {
      restoring.current = previous.dataset_id!==dataset ? {dataset:previous.dataset_id,filters:previous.filters||{}} : null;
      setDataset(previous.dataset_id);
      setFilters(previous.filters||{});
    }
    setPreview(null);
  }
  async function execute() {
    if (submitting.current || submitted.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const r = await post("/analyses", {
        name: name.trim() || suggestedName,
        dataset_id: dataset,
        source_analysis_id: sourceAnalysis || undefined,
        analysis_type: method,
        filters,
        parameters: { ...effectiveParams, stopwords: stops },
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
      submitting.current = false;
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
            <h2>Continuar uma análise não enviada?</h2>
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
      <div className="steps" role="list" aria-label="Etapas da análise">
        {[
          "Recorte dos dados",
          "Tipo de análise",
          "Parâmetros",
          "Revisar e executar",
        ].map((s, i) => (
          <div
            key={s}
            role="listitem"
            aria-current={i === step ? "step" : undefined}
            className={i === step ? "current" : i < step ? "done" : ""}
          >
            <span aria-hidden="true">{i < step ? <Check size={14} /> : i + 1}</span>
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
      <section className="panel wizard-panel" hidden={!!draft} aria-busy={!draftReady} inert={!!draft||!draftReady}>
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
            <Button type="button" variant="outline" aria-expanded={showCsv} onClick={() => {csvSession.current++;setShowCsv(!showCsv);setCsvNotice("");}}>
              {showCsv ? "Voltar às bases disponíveis" : "Anexar CSV"}
            </Button>
            {csvNotice && <p role="status">{csvNotice}</p>}
            {showCsv ? (
              <CsvSource onImport={(imported) => {
                setDatasets((previous) => [...previous.filter(d=>d.id!==imported.id), imported]);
                if(csvSession.current!==activeCsvSession){setCsvNotice(imported.display_name+" está disponível na lista de bases.");return;}
                setSourceAnalysis("");
                setError("");
                setDataset(imported.id);
                setShowCsv(false);
              }} />
            ) : <>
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
                text="Anexe um CSV para começar ou solicite acesso a uma base cadastrada."
              />
            )}
            </>}
            {!showCsv && meta && (
              <>
                {(dateRange?.min || typeof datasetSummary?.total==="number") && <section className="dataset-facts" aria-label="Ficha da base">
                  <h4>Ficha da base</h4>
                  <FieldTable caption="Disponibilidade na fonte selecionada" rows={[
                    ["Documentos na fonte",typeof datasetSummary?.total==="number" ? datasetSummary.total.toLocaleString("pt-BR") : "—"],
                    ["Plataformas",(datasetSummary?.platforms || []).map(researchLabel).join(", ") || "—"],
                    ["Período disponível na fonte",[dateRange?.min || datasetSummary?.start,dateRange?.max || datasetSummary?.end].filter(Boolean).map(displayDate).join(" a ") || "—"],
                  ]}/>
                  {datasetSummary?.note && <small>{datasetSummary.note}</small>}
                </section>}
                <Field label="Encadear em outra análise (opcional)">
                  <select
                    value={sourceAnalysis}
                    onChange={event=>selectPrevious(event.target.value)}
                  >
                    <option value="">Nenhuma (nova análise)</option>
                    {sourceAnalyses.map((a: any) => (
                      <option key={a.id} value={a.id}>
                        {a.name || methodNames[a.analysis_type] || a.analysis_type}
                      </option>
                    ))}
                  </select>
                  <small>Continua com o mesmo recorte e a mesma versão preservada dos dados. Para mudar o recorte, inicie um novo estudo.</small>
                </Field>
                {sourceAnalysis && (()=>{const previous=sourceAnalyses.find((item:any)=>item.id===sourceAnalysis);if(!previous)return null;const previousFilters=previous.filters || {};return <details className="previous-analysis" open><summary>Detalhes da análise anterior</summary><FieldTable caption="Recorte preservado" rows={[["Método",methodNames[previous.analysis_type] || previous.analysis_type],["Plataformas",parameterValue("platform",previousFilters.platform) || "Todas"],["Período",[previousFilters.start_date,previousFilters.end_date].filter(Boolean).map(displayDate).join(" a ") || "Disponível na análise"],["Categorias",parameterValue("layer2",previousFilters.layer2) || "Todas"]]}/></details>;})()}
                {sourceAnalyses.length>0 && <details className="previous-analysis">
                  <summary>Comparar recortes anteriores</summary>
                  <ScrollableRegion className="result-table-scroll" label="Análises anteriores"><table>
                    <caption className="visually-hidden">Análises disponíveis para encadear</caption>
                    <thead><tr><th scope="col">Análise</th><th scope="col">Plataformas</th><th scope="col">Período</th><th scope="col">Categorias</th><th scope="col">Ação</th></tr></thead>
                    <tbody>{sourceAnalyses.map((previous:any)=>{
                      const cut=previous.filters || {};
                      return <tr key={previous.id}>
                        <th scope="row">{previous.name || methodNames[previous.analysis_type]}<small>{methodNames[previous.analysis_type]}</small></th>
                        <td>{cut.platform ? parameterValue("platform",cut.platform) : "Todas"}</td>
                        <td>{[cut.start_date,cut.end_date].filter(Boolean).map(displayDate).join(" a ") || "Sem período fixado"}</td>
                        <td>{cut.layer2 ? parameterValue("layer2",cut.layer2) : "Todas"}</td>
                        <td><Button type="button" variant="outline" disabled={sourceAnalysis===previous.id} onClick={()=>selectPrevious(previous.id)}>{sourceAnalysis===previous.id?"Selecionada":"Usar recorte"}</Button></td>
                      </tr>;
                    })}</tbody>
                  </table></ScrollableRegion>
                </details>}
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
                    <FilterChoices meta={meta} filters={filters} onChange={setFilter}/>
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
                  disabled={previewBusy}
                  onClick={() => getPreview()}
                >
                  {busy ? (
                    <Loader2 className="spin" size={16} />
                  ) : (
                    <Search size={16} />
                  )}
                  {previewBusy ? "Consultando documentos…" : "Atualizar prévia"}
                </Button>
              </>
            )}
            {!showCsv && preview && (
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
                aria-pressed={methodFamily===m.id}
                className={"method-card " + (methodFamily === m.id ? "selected" : "")}
                disabled={!available(m.id)}
                onClick={() => {
                  setMethod(m.id);
                  setParams({ ...parameterDefaults[m.id], ...(m.id==='bertopic'?{min_topic_size:topicMinimum}:{}) });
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
                {methodFamily === m.id && (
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
                      setParams({ ...parameterDefaults[e.target.value], ...(e.target.value==='bertopic'?{min_topic_size:topicMinimum}:{}) });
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
                  {method==="bertopic" && <small>Sugestão inicial de 0,1% do recorte, com mínimo de 10 se houver textos suficientes. Aumente para formar menos tópicos.</small>}
                </Field>
              )}
              {["lda","bertopic"].includes(method) && <>
                <p>LDA encontra temas pelas palavras que aparecem juntas. BERTopic aproxima documentos de significado semelhante.</p>
                <Field label="Agrupar formas da mesma palavra"><select value={params.normalization||"none"} onChange={e=>setParams({...params,normalization:e.target.value})}><option value="none">Não agrupar</option><option value="lemma">Lematização (recomendada)</option><option value="stem">Radical</option></select></Field>
                {method==="bertopic" && <p>No BERTopic, as palavras ignoradas ajustam a representação dos temas; os embeddings são calculados sobre os textos originais.</p>}
              </>}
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
                  <div className="sample-vocabulary">
                    <strong>Palavras mais frequentes na amostra</strong>
                    <p>{sampleSize===null?"Consultando o recorte…":"Amostra aleatória de "+sampleSize.toLocaleString("pt-BR")+" documentos. Copie os termos ou adicione os que deseja ignorar."}</p>
                    <textarea readOnly aria-label="Palavras para copiar" rows={2} value={sampleTerms.map(t=>t.term).join(", ")}/>
                    <button className="text-button" disabled={!sampleTerms.length} onClick={()=>addStopwords(sampleTerms.map(t=>t.term).join(" "))}>Ignorar estas palavras</button>
                  </div>
                  {[
                    ["min_frequency", "Frequência mínima", "Padrão de 2 ocorrências. Aumente para excluir palavras raras ou diminua para incluí-las."],
                    ["max_terms", "Número máximo de termos", "Padrão de 100, até 1.000. A contagem percorre todo o recorte. Só os termos mais frequentes até este limite entram na lista e na rede. Aumentar inclui mais palavras e pares."],
                    ["window", "Janela de coocorrência", "Padrão de 5 palavras, até 50. Uma janela maior liga palavras mais distantes no mesmo texto depois de remover as ignoradas. Uma menor prioriza vizinhos próximos."],
                  ].map(([k,l,hint])=>(
                    <Field key={k} label={l}>
                      <input type="number" min="1" max={k==="window"?50:k==="max_terms"?1000:undefined} aria-describedby={k+"-hint"}
                        value={params[k]??""} onChange={e=>setParams({...params,[k]:Number(e.target.value)})}/>
                      <small id={k+"-hint"}>{hint}</small>
                    </Field>
                  ))}
                  {lexicalInvalid && <p role="alert">Escolha valores inteiros positivos, até 1.000 termos e janela de até 50 palavras.</p>}
                  <label><input type="checkbox" checked={params.normalization==="lemma"} onChange={e=>setParams({...params,normalization:e.target.checked?"lemma":"none"})}/> Agrupar formas da mesma palavra (lematização)</label>
                  <small>Junta formas como “mulher” e “mulheres”. Por padrão, são contadas separadamente.</small>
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
                <ScalingParameters dataset={dataset} filters={filters} method={method} params={params} metadata={meta} sourceAnalysis={sourceAnalysis} onChange={setParams}/>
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
                  {hasDate && <Field label="Agrupamento temporal"><select value={params.period || "month"} onChange={e=>setParams({...params,period:e.target.value})}><option value="day">Dia</option><option value="month">Mês</option><option value="year">Ano</option></select></Field>}
                  {crossDimensions.map((dimension,index)=><Field key={index} label={"Dimensão do cruzamento "+(index+1)}>
                    <select value={dimension} onChange={e=>{
                      const next=[...crossDimensions];
                      if(next[1-index]===e.target.value) next[1-index]=dimension;
                      next[index]=e.target.value;setParams({...params,cross_dimensions:next});
                    }}>{dimensionOptions.map((field:string)=><option key={field} value={field}>{dimensionNames[field]}</option>)}</select>
                  </Field>)}
                  <p>{descriptiveQuestion}</p>
                  {filteredCrossDimensions.length>0 && <Notice>{filteredCrossDimensions.map(d=>dimensionNames[d]).join(" e ")} tem um único valor selecionado no filtro.</Notice>}
                </>
              )}
              {method === "concordance" && (
                <>
                  <Field label="Termo-alvo">
                    <input
                      value={params.target_term || ""}
                      onChange={(e) =>
                        setParams({ ...params, target_terms:undefined, target_term: e.target.value })
                      }
                      placeholder="Ex: mulher, ódio, discurso"
                    />
                    <small>
                      Separe termos ou expressões por vírgula ou ponto e vírgula. A busca ignora acentos e diferenças entre maiúsculas e minúsculas.
                    </small>
                  </Field>
                  <label><input type="checkbox" checked={!!params.include_variants} onChange={e=>setParams({...params,include_variants:e.target.checked})}/>Incluir variações de plural</label>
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
                  <Field label="Exemplos na apresentação inicial">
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
                    <small>O total considera todas as ocorrências. Este número controla apenas os exemplos mostrados inicialmente.</small>
                  </Field>
                </>
              )}
              {method==="dictionary" && <DatasetDictionaryFields params={params} onChange={setParams} dimensions={dictionaryDimensions}/>}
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
                  <fieldset><legend>Filtros do recorte B</legend><p>Sem filtros, o recorte B inclui toda a base.</p>
                    <FilterChoices meta={meta} filters={params.contrast_filters||{}} onChange={(key,value)=>{
                      const next={...params.contrast_filters};
                      if(value==="" || Array.isArray(value)&&!value.length)delete next[key];else next[key]=value;
                      if(key==="layer2" && !listValue(next.layer2).length) delete next.layer2_exclusive;
                      setParams({...params,contrast_filters:next});
                    }}/>
                    {["start_date","end_date","keyword"].filter(k=>k==="keyword"||hasDate).map(key=><Field key={key} label={key==="keyword"?"Palavra no recorte B":key==="start_date"?"Data inicial do recorte B":"Data final do recorte B"}><input type={key==="keyword"?"text":"date"} value={params.contrast_filters?.[key]||""} onChange={e=>{const next={...params.contrast_filters};if(e.target.value)next[key]=e.target.value;else delete next[key];setParams({...params,contrast_filters:next});}}/></Field>)}
                  </fieldset>
                </>
              )}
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
            {!["descriptive", "network","dictionary"].includes(method) && (
              <details className="stopwords"><summary>Palavras ignoradas · {stops.length}</summary>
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
                  {method==="concordance"?"A lista vale apenas para as colocações.":"A lista será registrada com esta execução."}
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
                <Field label="Adicionar palavras"><textarea value={word} onChange={e=>setWord(e.target.value)} rows={2} placeholder="Separe por espaço, linha, vírgula ou ponto e vírgula"/></Field>
                <Button type="button" variant="outline" disabled={!word.trim()} onClick={()=>{addStopwords(word);setWord("");}}>Adicionar</Button>
                {method==="lexical" && <>
                  <Button type="button" variant="outline" onClick={()=>refreshSample(n=>n+1)}>Sugerir palavras do recorte</Button>
                  {<>
                    <p role="status">{sampleSize===null?"Consultando uma amostra aleatória…":"Amostra aleatória de "+sampleSize.toLocaleString("pt-BR")+" documentos."}</p>
                    <label><input type="checkbox" checked={showFrequency} onChange={e=>setShowFrequency(e.target.checked)}/>Mostrar frequência na amostra</label>
                    <div className="tags">{sampleTerms.filter(t=>!stops.includes(t.term)).map(({term,count})=><button type="button" key={term} onClick={()=>addStopwords(term)}>{term}{showFrequency?" · "+count:""}</button>)}</div>
                    <Button type="button" variant="outline" disabled={!sampleTerms.some(t=>!stops.includes(t.term))} onClick={()=>addStopwords(sampleTerms.map(t=>t.term).join(" "))}>Adicionar todas</Button>
                    <Button type="button" variant="outline" disabled={sampleTerms.length<suggestionCount||suggestionCount>=100} onClick={()=>setSuggestionCount(n=>Math.min(n+20,100))}>Ver mais</Button>
                  </>}
                </>}
              </details>
            )}
            </div>
            <aside className="wizard-context" aria-label="Resumo do recorte e ajuda dos parâmetros">
              <h3>Resumo da análise</h3>
              <dl><dt>Base</dt><dd>{datasets.find((item:any)=>item.id===dataset)?.display_name||'Selecione uma base'}</dd><dt>Período</dt><dd>{displayDate(filters.start_date)||'Início disponível'} a {displayDate(filters.end_date)||'Fim disponível'}</dd><dt>Documentos</dt><dd>{preview?`${(preview.total??preview.count??0).toLocaleString('pt-BR')} no recorte`:'Consultando documentos…'}</dd><dt>Método</dt><dd>{analysisName}</dd><dt>Parâmetros</dt><dd>{method==='descriptive'?descriptiveQuestion:method==='wordscores'?`${Object.keys(params.references||{}).length} textos e ${(params.reference_groups||[]).length} grupos de referência`:`${Object.keys(params).length} configuração(ões)`}</dd></dl>
              {["lda","bertopic"].includes(method) && <div className="normalization-explainer"><strong>Agrupar formas da mesma palavra</strong><p>Escolha manter as formas originais, lematizar ou agrupar por radical. A escolha é registrada nos parâmetros.</p></div>}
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
            <FieldTable caption="Resumo da revisão da análise" rows={[
              ["Dataset",selectedDataset?.display_name || "—"],
              ["Método",analysisName],
              ...(method === "descriptive" ? [["Pergunta respondida",descriptiveQuestion] as [string,string]] : []),
              ["Documentos",preview ? (preview.total ?? preview.count).toLocaleString("pt-BR") : "Consultando documentos…"],
              ["Filtros",Object.keys(filters).length ? <ul className="review-filters">
                {Object.entries(filters).map(([key,value])=><li key={key}><strong>{fieldLabel(key)}</strong> {parameterValue(key,value)}</li>)}
              </ul> : "Todos os documentos da base, sem filtros adicionais."],
              ...(method==="dictionary"?dictionaryEntries.map((d:any,i:number)=>["Dicionário "+(i+1),d.name+" · "+d.terms.length+" termos · "+d.terms.join(", ")] as [string,string]):[]),
              ...(method==="concordance"?[["Formas buscadas", (params.target_terms?.length?params.target_terms:String(params.target_term||"").split(/[,;]+/).map(v=>v.trim()).filter(Boolean)).map((v:string)=>v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")).join(", ")+" · A busca ignora acentos e maiúsculas."+(params.include_variants?" Inclui formas com o mesmo lema.":"")] as [string,string]]:[]),
              ...reviewParameters(effectiveParams,method).filter(([key])=>key!=="stopwords" && key!=="dictionaries")
                .map(([key,value])=>[fieldLabel(key),parameterValue(key,value)] as [string,string]),
              ...(!["descriptive","network","dictionary"].includes(method)
                ? [["Palavras ignoradas",<details><summary>{stops.length} palavras na lista</summary><p>{stops.join(", ")}</p></details>] as [string,React.ReactNode]]
                : []),
            ]}/>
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
            {meta?.fields?.some((field:string)=>field.startsWith("layer")) && <p>
              {knownModelClassifications
                ? "As categorias são atribuições automáticas do modelo. Não há taxa de erro validada registrada para este recorte."
                : selectedDataset?.adapter_config?.source_kind==="csv"
                  ? "As categorias correspondem às colunas selecionadas no CSV."
                  : "As categorias correspondem aos campos de classificação desta base."}
            </p>}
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
              ? showCsv
                ? "Importe o CSV para definir o recorte."
                : !dataset
                ? "Selecione uma base para começar."
                : !preview
                  ? "Consultando o recorte…"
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
              busy || !preview || previewBusy || (step>=2 && lexicalInvalid) ||
              (step === 0 && (showCsv || !(preview?.total ?? preview?.count))) ||
              (step >= 2 && (!scalingValid || (method==="concordance" && !params.target_term?.trim()) || (method==="dictionary" && !validDictionary))) ||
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
