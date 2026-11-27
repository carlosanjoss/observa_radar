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
import {AuthorizationAdmin,PolicyAdmin} from './governance';
import Operations from './operations';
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
export function ActivityPage({ admin }: { admin: boolean }) {
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    api((admin ? "/admin/audit" : "/activity") + "?page=" + page)
      .then((v) => setRows(list(v)))
      .catch((e) => setError(e.message));
  }, [admin, page]);
  return (
    <>
      <Heading
        title={admin ? "Auditoria" : "Minha atividade"}
        text="Rastreabilidade das ações realizadas dentro da plataforma Radar."
      />
      {error && <Notice>{error}</Notice>}
      <section className="panel">
        <DataTable rows={rows} />
      </section>
      <Pagination page={page} setPage={setPage} next={rows.length >= 20} />
    </>
  );
}

export function UserAdmin() {
  const [users, setUsers] = useState<any[]>([]);
  const [datasets, setDatasets] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [detail, setDetail] = useState<any>(null);
  const [newUser, setNewUser] = useState(false);
  const [resetLink, setResetLink] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "RESEARCHER",
  });
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const load = () =>
    api("/admin/users?page=" + page + "&search=" + encodeURIComponent(q))
      .then((v) => setUsers(list(v)))
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
    api("/admin/datasets")
      .then((v) => setDatasets(list(v)))
      .catch(() => {});
  }, [page, q]);
  const action = async (fn: () => Promise<any>) => {
    try {
      await fn();
      load();
      setError("");
    } catch (e: any) {
      setError(e.message);
    }
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ADMINISTRAÇÃO</span>
          <h1>Usuários</h1>
          <p>Gerencie contas e acesso aos dados de pesquisa.</p>
        </div>
        <Button onClick={() => setNewUser(!newUser)}>
          <Plus size={16} />
          Novo usuário
        </Button>
      </div>
      {error && <Notice>{error}</Notice>}
      {newUser && (
        <form
          className="panel detail-panel"
          onSubmit={(e) => {
            e.preventDefault();
            action(async () => {
              await post("/admin/users", form);
              setNewUser(false);
              setForm({
                name: "",
                email: "",
                password: "",
                role: "RESEARCHER",
              });
            });
          }}
        >
          <h2>Criar conta</h2>
          <p>Contas de pesquisadores só poderão entrar após o registro das autorizações do Comitê Gestor e da Coordenação.</p>
          <div className="form-grid">
            {[
              ["name", "Nome"],
              ["email", "E-mail"],
              ["password", "Senha inicial"],
            ].map(([k, l]) => (
              <Field key={k} label={l}>
                <input
                  type={
                    k === "password"
                      ? "password"
                      : k === "email"
                        ? "email"
                        : "text"
                  }
                  required
                  minLength={k === "password" ? 12 : 1}
                  value={(form as any)[k]}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                />
              </Field>
            ))}
            <Field label="Papel">
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                <option>RESEARCHER</option>
                <option>ADMIN</option>
              </select>
            </Field>
          </div>
          <Button type="submit">Criar usuário</Button>
        </form>
      )}
      <div className="toolbar">
        <div className="search">
          <Search size={17} />
          <input
            placeholder="Buscar nome ou e-mail"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>
      <section className="panel">
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>E-mail</th>
              <th>Papel</th>
              <th>Status</th>
              <th>Último acesso</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  <button
                    className="text-button"
                    onClick={async () => {
                      setSelected(u);
                      try {
                        setDetail(await api("/admin/users/" + u.id));
                      } catch (e: any) {
                        setError(e.message);
                      }
                    }}
                  >
                    {u.name}
                  </button>
                </td>
                <td>{u.email}</td>
                <td>{u.role}</td>
                <td>{u.is_active ? "Ativo" : "Inativo"}</td>
                <td>{date(u.last_login_at)}</td>
                <td>
                  <button
                    className="text-button"
                    onClick={() =>
                      action(() =>
                        api("/admin/users/" + u.id, {
                          method: "PATCH",
                          body: JSON.stringify({ is_active: !u.is_active }),
                        }),
                      )
                    }
                  >
                    {u.is_active ? "Desativar" : "Ativar"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!users.length && <Empty />}
      </section>
      <Pagination page={page} setPage={setPage} next={users.length >= 20} />
      {selected && (
        <section className="panel detail-panel">
          <div className="panel-title">
            <h2>{selected.name}</h2>
            <button
              onClick={() => setSelected(null)}
              aria-label="Fechar usuário"
            >
              <X size={20} />
            </button>
          </div>
          <div className="inline">
            <Button
              variant="outline"
              onClick={() =>
                action(() =>
                  post("/admin/users/" + selected.id + "/revoke-sessions"),
                )
              }
            >
              Revogar sessões
            </Button>
            <Field label="Papel">
              <select
                value={selected.role}
                onChange={(e) => {
                  const role = e.target.value;
                  action(async () => {
                    await api("/admin/users/" + selected.id, {
                      method: "PATCH",
                      body: JSON.stringify({ role }),
                    });
                    setSelected({ ...selected, role });
                  });
                }}
              >
                <option>RESEARCHER</option>
                <option>ADMIN</option>
              </select>
            </Field>
          </div>
          <Button
            variant="outline"
            onClick={() =>
              action(async () => {
                const r = await post(
                  "/admin/users/" + selected.id + "/reset-password",
                );
                setResetLink(window.location.origin + r.reset_path);
              })
            }
          >
            Gerar link de redefinição
          </Button>
          {resetLink && (
            <Notice>
              Link válido por 30 minutos. Compartilhe diretamente com o titular:{" "}
              <a href={resetLink}>{resetLink}</a>
            </Notice>
          )}
          <h3>Permissões por dataset</h3>
          <AuthorizationAdmin key={selected.id} userId={selected.id} role={selected.role}/>
          {datasets.map((d) => (
            <div className="permission-row" key={d.id}>
              <span>{d.display_name}</span>
              <Button
                variant="outline"
                onClick={() =>
                  action(() =>
                    post("/admin/permissions", {
                      user_id: selected.id,
                      dataset_id: d.id,
                      allowed: true,
                    }),
                  )
                }
              >
                Conceder acesso
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  action(() =>
                    post("/admin/permissions", {
                      user_id: selected.id,
                      dataset_id: d.id,
                      allowed: false,
                    }),
                  )
                }
              >
                Revogar
              </Button>
            </div>
          ))}
          {detail && (
            <details>
              <summary>Atividade e detalhes da conta</summary>
              <pre>{JSON.stringify(detail, null, 2)}</pre>
            </details>
          )}
        </section>
      )}
    </>
  );
}

export function Jobs() {
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState("");
  const load = () =>
    api("/admin/jobs")
      .then((v) => setRows(list(v)))
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);
  return (
    <>
      <Heading
        title="Jobs"
        text="Acompanhe a fila e as execuções em segundo plano."
      />
      {error && <Notice>{error}</Notice>}
      <section className="panel">
        <DataTable rows={rows} />
        {rows
          .filter((r) => ["queued", "running"].includes(r.status))
          .map((r) => (
            <Button
              key={r.id}
              variant="outline"
              onClick={async () => {
                try {
                  await post("/admin/jobs/" + r.id + "/cancel");
                  load();
                } catch (e: any) {
                  setError(e.message);
                }
              }}
            >
              Cancelar job {r.id}
            </Button>
          ))}
      </section>
    </>
  );
}

export function System() {
  const [state, setState] = useState<any>(null);
  const [readiness,setReadiness]=useState<any>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api('/admin/readiness').then(setReadiness).catch(e=>setError(e.message));
    api("/admin/system")
      .then(setState)
      .catch((e) => setError(e.message));
  }, []);
  return (
    <>
      <Heading
        title="Sistema"
        text="Disponibilidade dos serviços e configuração operacional."
      />
      {error && <Notice>{error}</Notice>}
      <PolicyAdmin/>
      <Operations/>
      {readiness && <section className="panel detail-panel"><h2>Prontidão da pesquisa</h2><dl className="review"><dt>Credencial da fonte</dt><dd>{readiness.source_role_restricted?'Somente leitura, com privilégios restritos':'Revisar privilégios da conexão'}</dd><dt>BERTopic</dt><dd>{readiness.bertopic_installed?'Dependências instaladas':'Dependências pendentes'}</dd><dt>Modelo de embeddings</dt><dd>{readiness.embedding_model||'Não configurado'}</dd><dt>Revisão fixada</dt><dd>{readiness.embedding_revision||'Não configurada'}</dd><dt>Limites por execução</dt><dd>Descritiva: {readiness.max_descriptive_documents > 0 ? readiness.max_descriptive_documents.toLocaleString('pt-BR')+' documentos' : 'Sem limite de documentos'}. Demais métodos: {readiness.max_other_documents > 0 ? readiness.max_other_documents.toLocaleString('pt-BR')+' documentos' : 'Sem limite de documentos'}.</dd></dl><p>A disponibilidade do modelo não substitui a validação científica dos tópicos.</p></section>}
      <section className="panel detail-panel">
        {state ? (
          <ResultBlocks value={state} />
        ) : (
          <Empty title="Consultando serviços" />
        )}
      </section>
    </>
  );
}
