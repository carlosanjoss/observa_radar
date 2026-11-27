"use client";
import { useEffect, useState } from "react";
import {loadAccountState,saveAccountState} from '@/lib/account-state';
const defaults = {
  density: "comfortable",
  text: "normal",
  layout: "focus",
  contrast: "normal",
};
export default function ViewPreferences({ userId }: { userId: string }) {
  const [value, setValue] = useState(defaults),
    [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const key = "radar:view:" + userId;
  useEffect(() => {
    let active=true;
    (async()=>{let local=null;try{local=JSON.parse(localStorage.getItem(key)||'null');}catch{}
    try {
      const v = await loadAccountState('preferences') || local;
      if(!active)return;
      if (v)
        setValue({
          density: v.density === "compact" ? "compact" : "comfortable",
          text: v.text === "large" ? "large" : "normal",
          layout: v.layout === "grid" ? "grid" : "focus",
          contrast: v.contrast === "high" ? "high" : "normal",
        });
    } catch {
      if(local&&active)setValue({...defaults,...local});
      if(active)setError("Sem sincronização. Preferências locais disponíveis.");
    }
    if(active)setReady(true);
    })();return()=>{active=false;};
  }, [key]);
  useEffect(() => {
    if (!ready) return;
    const root = document.querySelector<HTMLElement>(".design-refresh");
    if (root) Object.entries(value).forEach(([k, v]) => (root.dataset[k] = v));
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      setError("Não foi possível salvar neste navegador.");
    }
    const timer=setTimeout(()=>saveAccountState('preferences',value).then(()=>setError('Preferências sincronizadas na sua conta.')).catch(()=>setError('Salvas localmente; sincronização indisponível.')),400);
    return()=>clearTimeout(timer);
  }, [value, ready, key]);
  return (
    <details className="view-preferences">
      <summary>Visualização</summary>
      <div className="preferences-panel">
        <strong>Preferências de leitura</strong>
        <label>
          Espaçamento
          <select
            aria-label="Espaçamento"
            value={value.density}
            onChange={(e) => setValue({ ...value, density: e.target.value })}
          >
            <option value="comfortable">Confortável</option>
            <option value="compact">Compacto</option>
          </select>
        </label>
        <label>
          Tamanho do texto
          <select
            aria-label="Tamanho do texto"
            value={value.text}
            onChange={(e) => setValue({ ...value, text: e.target.value })}
          >
            <option value="normal">Padrão</option>
            <option value="large">Ampliado</option>
          </select>
        </label>
        <label>
          Organização dos gráficos
          <select
            aria-label="Organização dos gráficos"
            value={value.layout}
            onChange={(e) => setValue({ ...value, layout: e.target.value })}
          >
            <option value="focus">Um painel por linha</option>
            <option value="grid">Painéis lado a lado</option>
          </select>
        </label>
        <label>
          Contraste
          <select
            aria-label="Contraste"
            value={value.contrast}
            onChange={(e) => setValue({ ...value, contrast: e.target.value })}
          >
            <option value="normal">Padrão</option>
            <option value="high">Reforçado</option>
          </select>
        </label>
        <button className="text-button" onClick={() => setValue(defaults)}>
          Restaurar preferências
        </button>
        <small>{error || "Salvando preferências na sua conta…"}</small>
      </div>
    </details>
  );
}
