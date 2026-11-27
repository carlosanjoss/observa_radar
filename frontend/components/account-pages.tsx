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
  onLogin,
  initialError,
}: {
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
    <div className="login-page">
      <section className="login-story">
        <Logo />
        <div className="login-copy">
          <span className="eyebrow">RADAR DO ÓDIO ONLINE</span>
          <h1>
            Um espaço para
            <br />
            compreender o
            <br />
            <em>discurso online.</em>
          </h1>
          <p>
            Explore dados, analise relações e registre interpretações com
            contexto e rastreabilidade.
          </p>
        </div>
        <div className="orbital">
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
        <span className="pill">PLATAFORMA DE PESQUISA</span>
        <h2>Bem-vindo ao Radar</h2>
        <p>Acesse sua conta para continuar suas descobertas.</p>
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
    </div>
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

export function Documentation() {
  return (
    <>
      <Heading
        title="Documentação"
        text="A complexidade fica nos bastidores. A metodologia permanece visível."
      />
      <section className="panel documentation">
        <AccessPolicyNotice/>
        <span className="eyebrow">PRINCÍPIOS DA PLATAFORMA</span>
        <h2>Da fonte à interpretação</h2>
        <p>
          O Radar analítico utiliza dados previamente coletados, normalizados e
          classificados pelo pipeline científico. Não treina, recalibra nem
          reexecuta o BERT ou NLI existentes.
        </p>
        <div className="doc-flow">
          {[
            "Fonte científica",
            "Corpus",
            "Análise",
            "Inspeção",
            "Interpretação humana",
          ].map((x, i) => (
            <span key={x}>
              {x}
              {i < 4 && <ArrowRight size={15} />}
            </span>
          ))}
        </div>
        <h3>As quatro camadas são dimensões do corpus</h3>
        <p>
          Classificação binária, categorias, hostilidade N1–N5 e dimensões
          discursivas/NLI podem ser utilizadas como filtros quando estiverem
          presentes no dataset. Os nomes e valores são os mesmos da fonte.
        </p>
        <h3>Escolhas explícitas e registradas</h3>
        <p>
          LDA e BERTopic são alternativas distintas. Wordscores usa referências
          com posições definidas pelo pesquisador; Wordfish estima posições sem
          atribuir significado automático aos extremos. Modelos de embeddings,
          sentimento e entidades exigem definição explícita.
        </p>
        <h3>Interpretação com autoria</h3>
        <p>
          Um tópico não representa uma verdade científica. Examine os termos e
          textos reais, registre seu nome e interpretação e preserve a distinção
          entre a saída automática e a contribuição humana.
        </p>
        <h3>Reprodutibilidade e limites</h3>
        <p>
          As execuções guardam filtros, parâmetros, stopwords, modelo, versões,
          datas e autoria. Reproduzir uma análise consulta novamente a fonte;
          alterações posteriores nos dados podem modificar o corpus. Compare os
          registros de execução antes de inferir equivalência.
        </p>
        <h3>Preservação dos dados</h3>
        <p>
          As consultas à fonte científica são executadas em transações somente
          para leitura. Contas, permissões, execuções, validações e auditoria
          ficam no banco da aplicação, no schema radar_app.
        </p>
      </section>
    </>
  );
}
