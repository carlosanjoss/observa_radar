"use client";
import {useEffect,useState} from 'react';
import {post} from '@/lib/api';
import {Button} from './ui/button';
import {Field,Notice} from './shared';
import {researchLabel} from '@/lib/research-labels';

export function ScalingParameters({dataset,filters,method,params,metadata,onChange}:{dataset:string;filters:any;method:string;params:any;metadata?:any;onChange:(value:any)=>void}){
  const [items,setItems]=useState<any[]>([]);const [search,setSearch]=useState('');const [page,setPage]=useState(1);const [more,setMore]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const [chosen,setChosen]=useState('');const [position,setPosition]=useState('');
  const [group,setGroup]=useState({platform:'',layer2:'',start_date:'',end_date:'',keyword:''});
  const [groupPosition,setGroupPosition]=useState('');
  const unit=params.unit||'document';
  async function load(p=1){setBusy(true);setError('');try{const r=await post('/corpus/units',{dataset_id:dataset,filters,unit,search,page:p,page_size:20});setItems(r.items||[]);setMore(!!r.has_more);setPage(p);}catch(e:any){setError(e.message)}finally{setBusy(false)}}
  useEffect(()=>{setChosen('');load();},[unit,dataset]);
  const references=params.references||{};
  const labels=params.reference_labels||{};
  function addReference(){const item=items.find(i=>i.id===chosen);if(!item||!position.trim()||!Number.isFinite(Number(position)))return;onChange({...params,unit_identity:'platform_author',references:{...references,[chosen]:Number(position)},reference_labels:{...labels,[chosen]:item.label},reference_lengths:{...(params.reference_lengths||{}),[chosen]:String(item.text||'').length}});setChosen('');setPosition('');}
  function addGroup(){if((params.reference_groups||[]).length>=20||!Object.values(group).some(Boolean)||!groupPosition.trim()||!Number.isFinite(Number(groupPosition))||((group.start_date&&group.end_date)&&group.start_date>group.end_date))return;onChange({...params,reference_groups:[...(params.reference_groups||[]),{...Object.fromEntries(Object.entries(group).filter(([,value])=>value)),id:crypto.randomUUID(),position:Number(groupPosition)}]});setGroup({platform:'',layer2:'',start_date:'',end_date:'',keyword:''});setGroupPosition('');}
  return <section className="scaling-picker"><h3>{method==='wordscores'?'Textos de referência':'Orientação da escala'}</h3>
    <p>{method==='wordscores'?'Selecione pelo menos duas unidades do seu recorte e atribua posições distintas.':'Escolha duas unidades do recorte para orientar os extremos. O Wordfish estima as posições; esta escolha define apenas o sentido da escala.'}</p>
    {unit==='author'&&<p>Autores são agrupados por plataforma e nome armazenado. Homônimos e variações do nome exigem revisão do pesquisador.</p>}
    <div className="inline"><Field label="Buscar unidades no recorte"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={unit==='author'?'Nome do autor':'ID ou trecho do texto'}/></Field><Button type="button" variant="outline" disabled={busy} onClick={()=>load()}>Buscar unidades</Button></div>
    {error&&<Notice>{error}</Notice>}
    {method==='wordscores'?<>
      <div className="form-grid"><Field label="Unidade de referência"><select value={chosen} onChange={e=>setChosen(e.target.value)}><option value="">Selecione uma unidade</option>{items.map(i=><option key={i.id} value={i.id}>{i.label}</option>)}</select></Field>
      <Field label="Posição da referência"><input type="number" step="any" value={position} onChange={e=>setPosition(e.target.value)}/></Field></div>
      {chosen&&<p>{items.find(i=>i.id===chosen)?.text}</p>}
      <Button type="button" variant="outline" disabled={!chosen||!position.trim()||!Number.isFinite(Number(position))} onClick={addReference}>Adicionar referência</Button>
      {Object.entries(references).map(([id,value])=><div className="permission-row" key={id}><span>{labels[id]||id} · posição {String(value)}</span><button type="button" className="text-button" onClick={()=>{const next={...references};const names={...labels};const lengths={...(params.reference_lengths||{})};delete next[id];delete names[id];delete lengths[id];onChange({...params,references:next,reference_labels:names,reference_lengths:lengths})}}>Remover referência</button></div>)}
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
        {(params.reference_groups||[]).map((entry:any)=><div className="permission-row" key={entry.id}><span>{[entry.platform&&`Plataforma: ${researchLabel(entry.platform)}`,entry.layer2&&`Categoria: ${researchLabel(entry.layer2)}`,entry.start_date&&`De ${entry.start_date}`,entry.end_date&&`Até ${entry.end_date}`,entry.keyword&&`Palavra: ${entry.keyword}`].filter(Boolean).join(' · ')} · posição {entry.position}</span><button type="button" className="text-button" onClick={()=>onChange({...params,reference_groups:(params.reference_groups||[]).filter((item:any)=>item.id!==entry.id)})}>Remover grupo</button></div>)}
        {(params.reference_groups||[]).length>0&&<small>A quantidade de documentos por grupo será registrada após a execução. Grupos vazios ou sobrepostos com posições diferentes interrompem o cálculo.</small>}
      </div>
      {(Object.keys(references).length+(params.reference_groups||[]).length)>0&&(Object.keys(references).length+(params.reference_groups||[]).length)<3&&<Notice>Poucas referências podem deixar o posicionamento instável. Revise a cobertura dos polos antes de interpretar o resultado.</Notice>}
      {Object.values(params.reference_lengths||{}).some((length:any)=>Number(length)<80)&&<Notice>Há referência com menos de 80 caracteres; textos curtos podem produzir posições instáveis.</Notice>}
    </>:<div className="form-grid">{[0,1].map(index=><Field key={index} label={index===0?'Unidade do extremo inicial':'Unidade do extremo final'}><select value={params.direction?.[index]||''} onChange={e=>{const direction=[...(params.direction||['',''])];direction[index]=e.target.value;const item=items.find(i=>i.id===e.target.value);onChange({...params,unit_identity:'platform_author',direction,reference_labels:{...labels,[e.target.value]:item?.label||e.target.value}})}}><option value="">Selecione uma unidade</option>{params.direction?.[index]&&!items.some(i=>i.id===params.direction[index])&&<option value={params.direction[index]}>{labels[params.direction[index]]||params.direction[index]}</option>}{items.map(i=><option key={i.id} value={i.id}>{i.label}</option>)}</select></Field>)}</div>}
    {!busy&&!items.length&&<p>Nenhuma unidade encontrada para essa busca.</p>}
    <div className="inline"><Button type="button" variant="outline" disabled={busy||page===1} onClick={()=>load(page-1)}>Unidades anteriores</Button><span>Página {page}</span><Button type="button" variant="outline" disabled={busy||!more} onClick={()=>load(page+1)}>Mais unidades</Button></div>
  </section>;
}
