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
import {AccessPolicyNotice} from './governance';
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
export function Login({
  path,
  onLogin,
  initialError,
}: {
  path: string;
  onLogin: (u: User) => void;
  initialError: string;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await post("/auth/login", { email, password });
      onLogin(await api("/auth/me"));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-page" id="main-content" data-route={path} tabIndex={-1}>
      <section className="login-story">
        <Logo />
        <div className="login-copy">
          <span className="eyebrow">RADAR DO ÓDIO ONLINE</span>
          <div className="login-headline">
            Um espaço para
            <br />
            compreender o
            <br />
            <em>discurso online.</em>
          </div>
          <p>
            Explore dados, analise relações e registre interpretações com
            contexto e rastreabilidade.
          </p>
        </div>
        <div className="orbital" hidden aria-hidden="true">
          <div />
          <div />
          <div />
          <RadarIcon size={115} strokeWidth={0.6} />
          <i />
          <i />
          <i />
        </div>
        <div className="login-bottom">
          <ShieldCheck size={20} />
          <span>Rigor metodológico em cada etapa da pesquisa.</span>
        </div>
      </section>
      <section className="login-form">
        <h1>Bem-vindo ao Radar</h1>
        <p>Entre com sua conta institucional para acessar as bases e análises autorizadas.</p>
        <form onSubmit={submit}>
          <Field label="E-mail institucional">
            <input
              type="email"
              autoComplete="username"
              required
              placeholder="voce@instituicao.edu.br"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Senha">
            <input
              type="password"
              minLength={1}
              autoComplete="current-password"
              required
              placeholder="Digite sua senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {error && <Notice>{error}</Notice>}
          <Button disabled={busy} type="submit">
            {busy ? (
              <Loader2 className="spin" size={17} />
            ) : (
              <>
                Entrar na plataforma
                <ArrowRight size={17} />
              </>
            )}
          </Button>
        </form>
        <p className="access-note">
          Precisa de acesso ou esqueceu sua senha?
          <br />
          <strong>Entre em contato com o administrador do Radar.</strong>
        </p>
        <small className="login-legal">
          Acesso restrito a pesquisadores autorizados.
          <br />
          Suas atividades na plataforma são registradas para auditoria.
        </small>
        <AccessPolicyNotice/>
      </section>
    </main>
  );
}

export function Profile({ user }: { user: User }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  return (
    <>
      <Heading
        title="Meu perfil"
        text="Informações da conta e segurança de acesso."
      />
      <section className="panel detail-panel">
        <h2>{user.name}</h2>
        <p>
          {user.email} · {user.role}
        </p>
        <hr />
        <h3>Alterar senha</h3>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await post("/auth/change-password", {
                current_password: current,
                new_password: password,
              });
              setMessage("Senha alterada. Entre novamente.");
              window.location.href = "/login";
            } catch (e: any) {
              setMessage(e.message);
            }
          }}
        >
          <Field label="Senha atual">
            <input
              type="password"
              autoComplete="current-password"
              required
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </Field>
          <Field label="Nova senha (mínimo 12 caracteres)">
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {message && <Notice>{message}</Notice>}
          <Button type="submit">Salvar nova senha</Button>
        </form>
      </section>
    </>
  );
}

const documentationSections = {
  acesso: "Acesso e uso dos dados",
  fluxo: "Da fonte à interpretação",
  dimensoes: "Dimensões do corpus",
  metodos: "Escolhas metodológicas",
  limites: "Autoria, reprodutibilidade e limites",
};

export function Documentation() {
  return (
    <>
      <Heading title="Documentação" text="Como acessar as fontes, escolher uma análise e interpretar os resultados do Radar." />
      <div className="documentation-layout">
        <nav className="documentation-index" aria-labelledby="documentation-index-title">
          <h2 id="documentation-index-title">Índice da documentação</h2>
          <ul>
            {Object.entries(documentationSections).map(([id, title]) => (
              <li key={id}><a href={`#${id}`}>{title}</a></li>
            ))}
          </ul>
        </nav>

        <article className="documentation-body">
          <section aria-labelledby="acesso">
            <h2 id="acesso" tabIndex={-1}>{documentationSections.acesso}</h2>
            <AccessPolicyNotice />
            <p>A plataforma consulta a fonte científica em transações somente para leitura. O banco da aplicação guarda contas, permissões, execuções, validações e registros de auditoria.</p>
          </section>

          <section aria-labelledby="fluxo">
            <h2 id="fluxo" tabIndex={-1}>{documentationSections.fluxo}</h2>
            <p>O Radar usa dados previamente coletados, normalizados e classificados pelo pipeline científico. A plataforma analítica não treina, recalibra nem reexecuta BERT ou NLI.</p>
            <ol className="doc-process">
              <li><strong>Consultar a fonte.</strong> Selecione uma base disponível para sua conta.</li>
              <li><strong>Definir o corpus.</strong> Aplique filtros e confira a prévia dos documentos.</li>
              <li><strong>Executar a análise.</strong> Escolha o método, revise os parâmetros e execute.</li>
              <li><strong>Inspecionar os resultados.</strong> Consulte as contagens, os gráficos e os textos do recorte.</li>
              <li><strong>Registrar a interpretação.</strong> Use as anotações e a validação para registrar sua leitura com autoria.</li>
            </ol>
          </section>

          <section aria-labelledby="dimensoes">
            <h2 id="dimensoes" tabIndex={-1}>{documentationSections.dimensoes}</h2>
            <p>As dimensões disponíveis para filtrar ou cruzar dados dependem dos campos mapeados na fonte. Confira os campos da base escolhida antes de definir seu recorte.</p>
            <ul className="doc-dimensions">
              <li>Classificação binária</li>
              <li>Categorias de preconceito</li>
              <li>Hostilidade N1–N5</li>
              <li>Dimensões discursivas registradas por NLI</li>
            </ul>
          </section>

          <section aria-labelledby="metodos">
            <h2 id="metodos" tabIndex={-1}>{documentationSections.metodos}</h2>
            <h3>O que cada tipo de análise permite investigar</h3>
            <dl className="doc-methods">
              {methods.map(({ id, name, description }) => (
                <div key={id}><dt>{name}</dt><dd>{description}</dd></div>
              ))}
            </dl>
            <h3>Algoritmos de tópicos e de posicionamento</h3>
            <dl className="doc-methods">
              <div><dt>LDA</dt><dd>Estima temas a partir da distribuição e coocorrência de palavras.</dd></div>
              <div><dt>BERTopic</dt><dd>Usa representações vetoriais dos textos para identificar grupos e descrever temas.</dd></div>
              <div><dt>Wordscores</dt><dd>Estima posições usando referências com valores definidos pelo pesquisador.</dd></div>
              <div><dt>Wordfish</dt><dd>Estima posições pela distribuição dos termos. A orientação é opcional e o significado dos polos depende de interpretação humana.</dd></div>
            </dl>
            <p className="scientific-note">Modelos de embeddings, sentimento e entidades dependem de configuração explícita. Consulte o método e as versões registradas em cada execução.</p>
          </section>

          <section aria-labelledby="limites">
            <h2 id="limites" tabIndex={-1}>{documentationSections.limites}</h2>
            <h3>Interpretação e autoria</h3>
            <p>Examine termos e textos reais antes de nomear ou interpretar um tópico. A plataforma registra separadamente o resultado computacional e a interpretação humana com autoria.</p>
            <h3>Registro da execução</h3>
            <p>As execuções guardam filtros, parâmetros, palavras ignoradas, modelo, versões, datas e autoria. A reprodução usa o corpus preservado quando disponível. Uma nova consulta pode incluir mudanças posteriores na fonte.</p>
            <h3>Limites da comparação</h3>
            <p>Contagens e associações não estabelecem causalidade. Compare o registro, o recorte e as versões das execuções antes de inferir equivalência.</p>
          </section>
        </article>
      </div>
    </>
  );
}
