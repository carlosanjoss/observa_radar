"use client";
import {useState} from 'react';
import {api} from '@/lib/api';
import {Field,Notice} from './shared';
import {Button} from './ui/button';
export const parseTags=(value:string)=>[...new Set(value.split(',').map(t=>t.trim()).filter(Boolean))];
export default function ResearchEdit({item,url,onSaved,project=false}:{item:any;url:string;onSaved:(v:any)=>void;project?:boolean}){
 const [open,setOpen]=useState(false),[name,setName]=useState(item.name||''),[text,setText]=useState(project?item.description:item.text),[tags,setTags]=useState((item.tags||[]).join(', ')),[busy,setBusy]=useState(false),[error,setError]=useState('');
 return <><button className="text-button" onClick={()=>{setName(item.name||'');setText(project?item.description:item.text);setTags((item.tags||[]).join(', '));setOpen(!open);}}>{open?'Cancelar edição':project?'Editar projeto':'Editar anotação'}</button>{open&&<section className="project-form" aria-label={project?'Editar projeto':'Editar anotação'}>{project&&<Field label="Editar nome do projeto"><input maxLength={150} value={name} onChange={e=>setName(e.target.value)}/></Field>}<Field label={project?'Editar descrição':'Editar texto da anotação'}><textarea maxLength={project?4000:10000} value={text} onChange={e=>setText(e.target.value)}/></Field><Field label="Etiquetas separadas por vírgula"><input value={tags} onChange={e=>setTags(e.target.value)}/></Field><small>Até 20 etiquetas de 40 caracteres cada.</small><Button disabled={busy || !(project?name:text)?.trim()} onClick={async()=>{setBusy(true);setError('');try{const v=await api(url,{method:'PATCH',body:JSON.stringify(project?{name,description:text,tags:parseTags(tags)}:{chart_id:item.chart_id,text,tags:parseTags(tags)})});onSaved(v);setOpen(false);}catch(e:any){setError(e.message);}finally{setBusy(false);}}}>Salvar alterações</Button>{error&&<Notice>{error}</Notice>}</section>}</>;
}
