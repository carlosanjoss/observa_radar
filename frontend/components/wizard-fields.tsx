"use client";

import { useState } from "react";
import { Button } from "./ui/button";
import { Field } from "./shared";
import { researchLabel } from "@/lib/research-labels";

export const listValue = (value: any): any[] =>
  Array.isArray(value) ? value : value === undefined || value === null || value === "" ? [] : [value];

export function displayDate(value: string) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.split("-").reverse().join("/");
  return new Date(value).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

const titles: Record<string,string> = {
  platform: "Plataforma", collection: "Coleta", day: "Dia", platform_layer2:"Plataforma × tipo de preconceito", layer1: "Camada 1 · Classificação",
  layer2: "Camada 2 · Categoria", layer3: "Camada 3 · Hostilidade", layer4: "Camada 4 · Dimensão discursiva",
};

export function FilterChoices({meta, filters, onChange}:{
  meta:any; filters:Record<string,any>; onChange:(key:string,value:any)=>void;
}) {
  return <>{Object.entries(titles).filter(([key]) => meta.fields?.includes(key)).map(([key,title]) => {
    const values = (meta.values?.[key] || []).filter((value:any) => key !== "layer3" || String(value).trim().toUpperCase() !== "ABSTAIN");
    const selected = listValue(filters[key]);
    return <fieldset key={key} className="category-picker">
      <legend>{title}</legend>
      <div className="inline">
        <button type="button" className="text-button" onClick={()=>onChange(key,values)} disabled={!values.length}>Selecionar todas</button>
        <button type="button" className="text-button" onClick={()=>onChange(key,[])} disabled={!selected.length}>Limpar</button>
      </div>
      <div className="category-options">{values.map((value:any) =>
        <label key={String(value)}>
          <input type="checkbox" checked={selected.includes(value)} onChange={e=>onChange(key,e.target.checked?[...selected,value]:selected.filter(v=>v!==value))}/>
          <span>{researchLabel(value)}</span>
        </label>
      )}</div>
      <small>{selected.length ? selected.length+" opções marcadas" : "Sem filtro: inclui também registros sem valor."}</small>
      {key==="layer2" && selected.length>0 && meta.layer2_multilabel!==false && <label className="exclusive-category-filter"><input type="checkbox" checked={!!filters.layer2_exclusive} onChange={e=>onChange("layer2_exclusive",e.target.checked?true:"")}/>Somente textos sem outros tipos de preconceito</label>}
    </fieldset>;
  })}</>;
}

type Dictionary = {name:string; terms:string[]};
function TermInput({terms,onChange}:{terms:string[];onChange:(terms:string[])=>void}) {
  const [raw,setRaw]=useState(terms.join("\n"));
  return <Field label="Termos do dicionário">
    <textarea rows={4} value={raw} onChange={e=>{
      setRaw(e.target.value);
      onChange([...new Set(e.target.value.split(/[\n,;]+/u).map(t=>t.trim().toLocaleLowerCase("pt-BR")).filter(Boolean))]);
    }} placeholder="Um termo ou expressão por linha, vírgula ou ponto e vírgula"/>
    <small>{terms.length} {terms.length===1?"termo reconhecido":"termos reconhecidos"}</small>
  </Field>;
}

export function DatasetDictionaryFields({params,onChange,dimensions}:{params:any;onChange:(value:any)=>void;dimensions:string[]}) {
  const entries:Dictionary[] = params.dictionaries || [{name:params.dictionary_name||"",terms:params.terms||[]}];
  const [keys,setKeys] = useState(()=>entries.map((_,i)=>String(i)));
  function save(next:Dictionary[]) {onChange({...params,dictionaries:next,dictionary_name:next[0]?.name||"",terms:next[0]?.terms||[]});}
  return <>
    {entries.map((entry,i)=><fieldset className="category-picker" key={keys[i] || i}>
      <legend>Dicionário {i+1}</legend>
      <Field label="Nome do dicionário"><input value={entry.name} onChange={e=>save(entries.map((d,j)=>j===i?{...d,name:e.target.value}:d))}/></Field>
      <TermInput terms={entry.terms} onChange={terms=>save(entries.map((d,j)=>j===i?{...d,terms}:d))}/>
      {entries.length>1 && <Button type="button" variant="outline" onClick={()=>{setKeys(keys.filter((_,j)=>i!==j));save(entries.filter((_,j)=>i!==j));}}>Remover dicionário</Button>}
    </fieldset>)}
    <Button type="button" variant="outline" onClick={()=>{setKeys([...keys,crypto.randomUUID()]);save([...entries,{name:"",terms:[]}]);}}>Adicionar dicionário</Button>
    <Field label="Agrupar por dimensão"><select value={dimensions.includes(params.dimension)?params.dimension:""} onChange={e=>onChange({...params,dimension:e.target.value})}>
      <option value="">Todo o recorte</option>{dimensions.map(d=><option key={d} value={d}>{d==="layer2"?"Tipo de preconceito":d==="layer3"?"Hostilidade (N1 a N5)":titles[d]}</option>)}
    </select></Field>
    <p>Use palavras ou expressões. A busca ignora maiúsculas e minúsculas. Um asterisco no fim inclui variações, como mulher* para mulher e mulheres.</p>
    <label><input type="checkbox" checked={!!params.ignore_accents} onChange={e=>onChange({...params,ignore_accents:e.target.checked})}/> Ignorar acentos</label>
  </>;
}
