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
function dictionaryRows(text:string, csv:boolean){
  const lines=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
  if(!csv)return lines.split("\n").map(v=>[v.trim()]).filter(r=>r[0]);
  const header=lines.trimStart().split("\n")[0].replace(/"(?:[^"]|"")*"/g,"");
  const sep=[";",",","\t"].sort((a,b)=>header.split(b).length-header.split(a).length)[0];
  const rows:string[][]=[];
  let row:string[]=[],cell="",quoted=false;
  for(let i=0;i<=lines.length;i++){
    const c=lines[i]??"\n";
    if(c==='"'&&(quoted||!cell.trim())){
      if(quoted&&lines[i+1]==='"'){cell+='"';i++}
      else quoted=!quoted;
    }else if(!quoted&&(c===sep||c==="\n")){
      row.push(cell.trim());cell="";
      if(c==="\n"){if(row.some(Boolean))rows.push(row);row=[]}
    }else cell+=c;
  }
  if(quoted)throw Error("Confira as aspas do arquivo CSV.");
  return rows;
}

function TermInput({terms,onChange}:{terms:string[];onChange:(terms:string[])=>void}) {
  const [raw,setRaw]=useState(terms.join("\n"));
  const [rows,setRows]=useState<string[][]>([]),[column,setColumn]=useState(0),[header,setHeader]=useState(false);
  const [status,setStatus]=useState("");
  async function load(file:File){
    setRows([]);setStatus("");
    try{
      if(!/\.(txt|csv)$/i.test(file.name))throw Error("Escolha um TXT ou CSV.");
      const parsed=dictionaryRows(new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer()),/\.csv$/i.test(file.name));
      if(!parsed.length)throw Error("Arquivo vazio.");
      const index=parsed[0].findIndex(v=>/^(termos?|palavras?|expressões|expressão|terms?|keywords?)$/i.test(v));
      setRows(parsed);setHeader(index>=0);setColumn(Math.max(0,index));
    }catch(e){setStatus(e instanceof TypeError?"Salve o arquivo em UTF-8.":(e as Error).message)}
  }
  const incoming=rows.slice(header?1:0).map(r=>r[column]?.toLocaleLowerCase("pt-BR")).filter(Boolean);
  function merge(){
    if(incoming.some(t=>/[,;\n]/.test(t)||t.length>200))return setStatus("Use um termo por célula, sem vírgula ou ponto e vírgula, com até 200 caracteres.");
    const next=[...new Set([...terms,...incoming])];
    if(next.length>500)return setStatus("A lista ultrapassa 500 termos. Escolha uma coluna menor.");
    setRaw(next.join("\n"));onChange(next);setRows([]);setStatus((next.length-terms.length)+" novos termos adicionados.");
  }
  return <><Field label="Termos do dicionário">
    <textarea rows={4} value={raw} onChange={e=>{
      setRaw(e.target.value);
      onChange([...new Set(e.target.value.split(/[\n,;]+/u).map(t=>t.trim().toLocaleLowerCase("pt-BR")).filter(Boolean))]);
    }} placeholder="Um termo ou expressão por linha, vírgula ou ponto e vírgula"/>
    <small>{terms.length} {terms.length===1?"termo reconhecido":"termos reconhecidos"}</small>
  </Field>
  <label>Importar lista (TXT ou CSV)<input type="file" accept=".txt,.csv" onChange={e=>{const file=e.target.files?.[0];if(file)void load(file);e.target.value=""}}/></label>
  <small>Use UTF-8 e um termo por linha. Em CSV, escolha a coluna da lista.</small>
  {rows.length>0&&<div>
    <label className="radar-check"><input type="checkbox" checked={header} onChange={e=>setHeader(e.target.checked)}/>Primeira linha é cabeçalho</label>
    <label>Coluna de termos<select value={column} onChange={e=>setColumn(Number(e.target.value))}>{Array.from({length:rows.reduce((n,r)=>Math.max(n,r.length),0)},(_,i)=><option key={i} value={i}>{i+1} · {rows[0][i]}</option>)}</select></label>
    <p>{incoming.length} linhas · {incoming.slice(0,4).join(" · ")}</p>
    <Button type="button" variant="outline" disabled={!incoming.length} onClick={merge}>Adicionar à lista sem duplicar</Button>
  </div>}
  <small role="status">{status}</small></>;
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
