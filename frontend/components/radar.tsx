"use client";
import {
  useEffect,
  useState,
  useCallback,
  useId,
  useRef,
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
  Menu,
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
import { Dashboard } from "./dashboard";
import { Wizard } from "./analysis-wizard";
import { AnalysisList, Results, ResultVisual } from "./analysis-results";
import { ActivityPage, UserAdmin, Jobs, System } from "./admin-pages";
import { Login, Profile, Documentation } from "./account-pages";
import { Datasets } from "./dataset-pages";
import Comparison from "./comparison";
import ViewPreferences from "./view-preferences";
import Projects from "./projects";
import Study from './study';
export default function Radar() {
  const path = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [navOpen, setNavOpen] = useState(false);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => setNavOpen(false), [path]);
  useEffect(() => {
    if (!navOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.querySelector<HTMLButtonElement>(".mobile-nav-close")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNavOpen(false);
      if (e.key === "Tab") {
        const items = Array.from(
          document.querySelectorAll<HTMLElement>(
            "#main-navigation a, #main-navigation button",
          ),
        ).filter((el) => el.getBoundingClientRect().width > 0);
        const first = items[0],
          last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    const resize = () => {
      if (window.innerWidth > 600) setNavOpen(false);
    };
    window.addEventListener("keydown", key);
    window.addEventListener("resize", resize);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", resize);
      menuTrigger.current?.focus();
    };
  }, [navOpen]);
  useEffect(() => {
    api<User>("/auth/me")
      .then(setUser)
      .catch((e) => {
        if (e.status !== 401) setError(e.message);
      })
      .finally(() => setLoading(false));
  }, []);
  if (loading)
    return (
      <div className="loading-screen">
        <Logo />
        <Loader2 className="spin" />
        <p>Preparando seu espaço de pesquisa…</p>
      </div>
    );
  if (path === "/reset-password") return <ResetPassword />;
  if (!user)
    return (
      <Login
        path={path}
        initialError={error}
        onLogin={(u) => {
          setUser(u);
          router.push("/dashboard");
        }}
      />
    );
  const admin = path.startsWith("/admin");
  const nav = admin
    ? [
        ["/admin", "Visão geral", House],
        ["/admin/users", "Usuários", Users],
        ["/admin/analyses", "Análises", ChartNoAxesCombined],
        ["/admin/jobs", "Jobs", Clock3],
        ["/admin/datasets", "Datasets", Database],
        ["/admin/audit", "Auditoria", ShieldCheck],
        ["/admin/system", "Sistema", Settings2],
      ]
    : [
        ["/dashboard", "Início", House],
        ["/analyses/new", "Nova análise", Plus],
        ["/analyses", "Minhas análises", ChartNoAxesCombined],
        ["/projects", "Projetos", Layers3],
        ["/datasets", "Base de dados", Database],
        ["/activity", "Minha atividade", Activity],
        ["/documentation", "Documentação", BookOpen],
      ];
  return (
    <div className={"app design-refresh " + (navOpen ? "navigation-open" : "")}>
      <a href="#main-content" className="skip-link" inert={navOpen}>
        Ir para o conteúdo
      </a>
      {navOpen && (
        <button
          className="nav-backdrop"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => setNavOpen(false)}
        />
      )}
      <aside
        className="sidebar"
        id="main-navigation"
        role={navOpen ? "dialog" : undefined}
        aria-modal={navOpen ? true : undefined}
        aria-label="Navegação principal"
      >
        <button
          className="mobile-nav-close"
          aria-label="Fechar menu lateral"
          onClick={() => setNavOpen(false)}
        >
          <X size={20} />
        </button>
        <Link href="/dashboard" aria-label="Radar de Ódio Online · Início">
          <Logo />
        </Link>
        <span className="brand-subtitle">Pesquisa & análise de discurso</span>
        <p className="sidebar-caption">
          {admin ? "ADMINISTRAÇÃO" : "ESPAÇO DE PESQUISA"}
        </p>
        <nav>
          {nav.map(([href, label, Icon]: any) => (
            <Link
              key={href}
              className={
                (path === href ||
                (href === "/analyses" &&
                  path.startsWith("/analyses/") &&
                  path !== "/analyses/new")
                  ? "active"
                  : "") + " nav-link"
              }
              href={href}
              title={label}
              aria-current={path === href ? "page" : undefined}
            >
              <Icon size={18} />
              {label}
              {path === href && <span className="nav-dot" />}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          {user.role === "ADMIN" && (
            <Link className="nav-link" href={admin ? "/dashboard" : "/admin"}>
              <Settings2 size={18} />
              {admin ? "Voltar ao Radar" : "Administração"}
              <ArrowRight size={15} />
            </Link>
          )}
          <button
            className="nav-link"
            onClick={async () => {
              await post("/auth/logout");
              setUser(null);
              router.push("/login");
            }}
          >
            <LogOut size={18} />
            Sair da plataforma
          </button>
          <small>RADAR · PLATAFORMA ANALÍTICA</small>
        </div>
      </aside>
      <div className="workspace" inert={navOpen}>
        <header className="topbar">
          <button
            ref={menuTrigger}
            className="mobile-nav-toggle icon-button"
            aria-label={navOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={navOpen}
            aria-controls="main-navigation"
            onClick={() => setNavOpen(!navOpen)}
          >
            {navOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="breadcrumb">
            Radar <span>/</span>{" "}
            <strong>
              {(nav.find(([href]) => href === path)?.[1] as string) ||
                (path.startsWith("/analyses/")
                  ? "Resultados da análise"
                  : path === "/profile"
                    ? "Meu perfil"
                    : path === "/compare" ? "Comparar análises"
                    : "Pesquisa")}
            </strong>
          </div>
          <Link className="topbar-search" href="/analyses">
            <ChartNoAxesCombined size={16} />
            <span>Abrir minhas análises</span>
          </Link>
          <Link href="/profile" className="profile">
            <span className="avatar">
              {user.name.slice(0, 2).toUpperCase()}
            </span>
            <span>
              {user.name}
              <small>
                {user.role === "ADMIN" ? "Administrador" : "Pesquisador"}
              </small>
            </span>
            <ChevronDown size={15} />
          </Link>
          <ViewPreferences key={user.id} userId={user.id} />
        </header>
        <main id="main-content" data-route={path} tabIndex={-1}>
          {admin && user.role !== "ADMIN" ? (
            <Heading title="Acesso restrito a administradores" text="Use a navegação para voltar ao espaço de pesquisa." />
          ) : path === "/analyses/new" ? (
            <Wizard key={user.id} userId={user.id} />
          ) : path === "/compare" ? (
            <Comparison />
          ) : path === "/projects" ? (
            <Projects/>
          ) : path.match(/^\/studies\/[^/]+$/) ? (
            <Study id={path.split('/').pop()!}/>
          ) : path.match(/^\/(?:admin\/)?analyses\/[^/]+$/) ? (
            <Results key={path} id={path.split("/").pop()!} user={user} />
          ) : path === "/analyses" || path === "/admin/analyses" ? (
            <AnalysisList admin={admin} />
          ) : path === "/datasets" || path === "/admin/datasets" ? (
            <Datasets admin={admin} />
          ) : path === "/activity" || path === "/admin/audit" ? (
            <ActivityPage admin={admin} />
          ) : path === "/documentation" ? (
            <Documentation />
          ) : path === "/profile" ? (
            <Profile user={user} />
          ) : path.startsWith("/admin/users") ? (
            <UserAdmin />
          ) : path === "/admin/jobs" ? (
            <Jobs />
          ) : path === "/admin/system" ? (
            <System />
          ) : (
            <Dashboard user={user} admin={admin} />
          )}
        </main>
        <footer>
          <span>Radar de Ódio Online · Plataforma de pesquisa</span>
        </footer>
      </div>
    </div>
  );
}
