"use client";
import {useEffect,useState} from 'react';
import {post} from '@/lib/api';
import {Button} from './ui/button';
import {Field,Notice} from './shared';
import {displayDate} from './wizard-fields';
import {researchLabel} from '@/lib/research-labels';

export function ScalingParameters({dataset,filters,method,params,metadata,sourceAnalysis,onChange}:{dataset:string;filters:any;method:string;params:any;metadata?:any;sourceAnalysis?:string;onChange:(value:any)=>void}){
  const [items,setItems]=useState<any[]>([]);const [search,setSearch]=useState('');const [page,setPage]=useState(1);const [more,setMore]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const [chosen,setChosen]=useState('');const [position,setPosition]=useState('');
  const [group,setGroup]=useState({platform:'',layer2:'',start_date:'',end_date:'',keyword:''});
  const [groupPosition,setGroupPosition]=useState('');
  const unit=params.unit||'document';
  const [groupCounts,setGroupCounts]=useState<Record<string,{count:number;overlap:number;short_texts:number}>>({});
  const [groupError,setGroupError]=useState("");
  const [selectedUnit,setSelectedUnit]=useState<any>(null);
  const [pole,setPole]=useState(0);
  useEffect(()=>{
    let active=true;setBusy(true);setError("");
    const timer=setTimeout(()=>{
      post('/corpus/units',{dataset_id:dataset,filters,unit,search,page,page_size:20,source_analysis_id:sourceAnalysis||undefined})
        .then(r=>{if(active){setItems(r.items||[]);setMore(!!r.has_more);}})
        .catch(e=>{if(active){setError(e.message);setItems([]);setMore(false);}})
        .finally(()=>{if(active)setBusy(false);});
    },200);
    return ()=>{active=false;clearTimeout(timer);};
  },[dataset,filters,unit,search,page,sourceAnalysis]);
  useEffect(()=>{
    const groups=params.reference_groups||[];
    setGroupCounts({});setGroupError("");
    if(!groups.length || method!=="wordscores")return;
    let active=true;
    post('/corpus/reference-groups',{dataset_id:dataset,filters,groups,source_analysis_id:sourceAnalysis||undefined})
      .then(r=>{if(active)setGroupCounts(Object.fromEntries((r.groups||[]).map((g:any)=>[g.id,g])));})
      .catch(e=>{if(active)setGroupError(e.message);});
    return ()=>{active=false;};
  },[dataset,filters,params.reference_groups,sourceAnalysis,method]);
  function choose(item:any) {
    if(method==='wordfish' && params.direction?.[1-pole]===item.id)return;
    setChosen(item.id);setSelectedUnit(item);
    if(method==='wordfish'){
      const direction=[...(params.direction||['',''])];direction[pole]=item.id;
      onChange({...params,direction,reference_labels:{}});
    }
  }
  const references=params.references||{};
  const labels:Record<string,string> = Object.fromEntries(Object.keys(params.references||{}).map(id=>[id,"ID "+id]));
  function addReference(){const item=selectedUnit;if(!item||!position.trim()||!Number.isFinite(Number(position)))return;onChange({...params,unit_identity:'platform_author',references:{...references,[chosen]:Number(position)},reference_labels:{...labels,[chosen]:"ID "+chosen},reference_lengths:{...(params.reference_lengths||{}),[chosen]:String(item.text||'').length}});setChosen('');setPosition('');}
  function addGroup(){if((params.reference_groups||[]).length>=20||!Object.values(group).some(Boolean)||!groupPosition.trim()||!Number.isFinite(Number(groupPosition))||((group.start_date&&group.end_date)&&group.start_date>group.end_date))return;onChange({...params,reference_groups:[...(params.reference_groups||[]),{...Object.fromEntries(Object.entries(group).filter(([,value])=>value)),id:crypto.randomUUID(),position:Number(groupPosition)}]});setGroup({platform:'',layer2:'',start_date:'',end_date:'',keyword:''});setGroupPosition('');}
  return <section className="scaling-picker"><h3>{method==='wordscores'?'Textos de referência':'Orientação da escala'}</h3>
    <p>{method==='wordscores'?'Escolha textos individuais ou grupos com posições conhecidas. Use números distintos, por exemplo −1 e +1 para os dois lados da escala.':'O Wordfish estima as posições automaticamente. Se quiser orientar os polos, selecione dois textos distintos.'}</p>
    {unit==='author'&&<p>Autores são agrupados por plataforma e nome armazenado. Homônimos e variações do nome exigem revisão do pesquisador.</p>}
    <div className="unit-search-controls"><Field label="Buscar unidades no recorte"><input value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} placeholder="ID ou trecho do texto"/></Field>
    <p>A busca seleciona um texto individual. Para escolher grupos inteiros, use os filtros de grupo.</p></div>
    {method==="wordfish" && metadata?.defaults?.wordfish_sparse && <Field label="Ajuste do Wordfish"><select value={params.wordfish_solver || "dense"} onChange={e=>onChange({...params, wordfish_solver:e.target.value, wordfish_vocabulary_limit:e.target.value === "sparse" ? undefined : params.wordfish_vocabulary_limit})}><option value="dense">Ajuste padrão</option><option value="sparse">Ajuste esparso · vocabulário integral</option></select></Field>}
    {method==="wordfish" && params.wordfish_solver !== "sparse" && <Field label="Limite de termos do Wordfish (opcional)"><input type="number" min="2" max="30000" value={params.wordfish_vocabulary_limit ?? ""} onChange={e=>onChange({...params,wordfish_vocabulary_limit:e.target.value === "" ? undefined : Number(e.target.value)})}/><small>Reduz o vocabulário por frequência e cobertura. O resultado informa os termos e as unidades que puderam entrar no cálculo.</small></Field>}
    {method==="wordscores" && <label><input type="checkbox" checked={!!params.exclude_conflicting_references} onChange={e=>onChange({...params,exclude_conflicting_references:e.target.checked})}/> Retirar referências conflitantes da calibração e estimar suas posições</label>}
    {method==="wordfish" && <div className="unit-poles">
      <Field label="Polo a selecionar"><select value={pole} onChange={event=>setPole(Number(event.target.value))}>
        <option value={0}>Texto do lado negativo</option><option value={1}>Texto do lado positivo</option>
      </select></Field>
      <p aria-live="polite">Polo atual: <strong>{pole===0?"lado negativo":"lado positivo"}</strong>{params.direction?.[pole] ? " · ID "+params.direction[pole] : " · nenhum texto selecionado"}.</p>
    </div>}
    {error&&<Notice>{error}</Notice>}
    {busy ? <p role="status">Buscando textos…</p> : <ul className="unit-results">
      {items.map(item=>{
        const selected = method==="wordfish" ? params.direction?.[pole]===item.id : chosen===item.id;
        const otherPole = method==="wordfish" && params.direction?.[1-pole]===item.id;
        const action = otherPole ? "No outro polo" : selected ? "Selecionado" : "Selecionar";
        return <li key={item.id} className="unit-result" data-selected={selected}>
          <div><strong>ID {item.id}</strong>{item.platform && <span>{researchLabel(item.platform)}</span>}<p>{item.text || "Prévia indisponível."}</p></div>
          <Button variant="outline" type="button" disabled={otherPole} aria-pressed={selected} aria-label={`${action} ID ${item.id}`} onClick={()=>choose(item)}>{action}</Button>
        </li>;
      })}
    </ul>}
    {method==='wordscores'?<>
      <div className="form-grid">
      <Field label="Posição da referência"><input type="number" step="any" value={position} onChange={e=>setPosition(e.target.value)}/></Field></div>
      {chosen&&<p>Selecionado: ID {chosen}</p>}
      <Button type="button" variant="outline" disabled={!chosen||!position.trim()||!Number.isFinite(Number(position))} onClick={addReference}>Adicionar referência</Button>
      {Object.entries(references).map(([id,value])=><div className="permission-row" key={id}><span>{"ID "+id} · posição {String(value)}</span><button type="button" className="text-button" onClick={()=>{const next={...references};const names={...labels};const lengths={...(params.reference_lengths||{})};delete next[id];delete names[id];delete lengths[id];onChange({...params,references:next,reference_labels:names,reference_lengths:lengths})}}>Remover referência</button></div>)}
      <div className="scaling-group-picker"><h4>Adicionar grupo de textos de referência</h4><p>Os filtros abaixo se combinam. Todos os documentos correspondentes receberão a posição informada. Use ao menos um filtro.</p>
        <div className="form-grid">
          <Field label="Plataforma do grupo"><select value={group.platform} onChange={e=>setGroup({...group,platform:e.target.value})}><option value="">Qualquer plataforma</option>{(metadata?.values?.platform||[]).map((value:string)=><option key={value} value={value}>{researchLabel(value)}</option>)}</select></Field>
          <Field label="Categoria do grupo"><select value={group.layer2} onChange={e=>setGroup({...group,layer2:e.target.value})}><option value="">Qualquer categoria</option>{(metadata?.values?.layer2||[]).map((value:string)=><option key={value} value={value}>{researchLabel(value)}</option>)}</select></Field>
          <Field label="Data inicial do grupo"><input type="date" value={group.start_date} onChange={e=>setGroup({...group,start_date:e.target.value})}/></Field>
          <Field label="Data final do grupo"><input type="date" min={group.start_date||undefined} value={group.end_date} onChange={e=>setGroup({...group,end_date:e.target.value})}/></Field>
          <Field label="Palavra do grupo"><input value={group.keyword} onChange={e=>setGroup({...group,keyword:e.target.value})} placeholder="Termo no texto"/></Field>
          <Field label="Posição do grupo"><input type="number" step="any" value={groupPosition} onChange={e=>setGroupPosition(e.target.value)}/></Field>
        </div>
        <Button type="button" variant="outline" disabled={(params.reference_groups||[]).length>=20||!Object.values(group).some(Boolean)||!groupPosition.trim()||!Number.isFinite(Number(groupPosition))||!!(group.start_date&&group.end_date&&group.start_date>group.end_date)} onClick={addGroup}>Adicionar grupo</Button>
        {(params.reference_groups||[]).map((entry:any)=><div className="permission-row" key={entry.id}><span>{[entry.platform&&`Plataforma: ${researchLabel(entry.platform)}`,entry.layer2&&`Categoria: ${researchLabel(entry.layer2)}`,entry.start_date&&`De ${displayDate(entry.start_date)}`,entry.end_date&&`Até ${displayDate(entry.end_date)}`,entry.keyword&&`Palavra: ${entry.keyword}`].filter(Boolean).join(' · ')} · posição {entry.position}{groupCounts[entry.id] ? " · "+groupCounts[entry.id].count.toLocaleString("pt-BR")+" documentos · "+groupCounts[entry.id].overlap.toLocaleString("pt-BR")+" em mais de um grupo"+(groupCounts[entry.id].short_texts? " · "+groupCounts[entry.id].short_texts.toLocaleString("pt-BR")+" com menos de 80 caracteres":"") : ""}</span><button type="button" className="text-button" onClick={()=>onChange({...params,reference_groups:(params.reference_groups||[]).filter((item:any)=>item.id!==entry.id)})}>Remover grupo</button></div>)}
        {(params.reference_groups||[]).length>0&&<small>{groupError || "As contagens consideram o recorte selecionado."} Grupos vazios ou sobrepostos com posições diferentes interrompem o cálculo.</small>}
      </div>
      {(Object.keys(references).length+(params.reference_groups||[]).length)>0&&(Object.keys(references).length+(params.reference_groups||[]).length)<3&&<Notice>Poucas referências podem deixar o posicionamento instável. Revise a cobertura dos polos antes de interpretar o resultado.</Notice>}
      {Object.values(params.reference_lengths||{}).some((length:any)=>Number(length)<80)&&<Notice>Há referência com menos de 80 caracteres; textos curtos podem produzir posições instáveis.</Notice>}
    </>:<div><p>Texto do lado negativo: {params.direction?.[0]?"ID "+params.direction[0]:"sem orientação"}. Texto do lado positivo: {params.direction?.[1]?"ID "+params.direction[1]:"sem orientação"}.</p>{!!params.direction?.length&&<Button type="button" variant="outline" onClick={()=>onChange({...params,direction:[],reference_labels:{}})}>Limpar orientação</Button>}</div>}
    {!busy&&!items.length&&<p>Nenhuma unidade encontrada para essa busca.</p>}
    <div className="inline"><Button type="button" variant="outline" disabled={busy||page===1} onClick={()=>setPage(page-1)}>Unidades anteriores</Button><span>Página {page}</span><Button type="button" variant="outline" disabled={busy||!more} onClick={()=>setPage(page+1)}>Mais unidades</Button></div>
  </section>;
}
