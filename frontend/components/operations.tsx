"use client";
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {api} from '@/lib/api';
const bytes=(n:any)=>n==null?'Indisponível':(n/1024/1024).toLocaleString('pt-BR',{maximumFractionDigits:1})+' MiB';
export default function Operations(){
 const [data,setData]=useState<any>(null),[error,setError]=useState('');
 useEffect(()=>{let active=true;const load=()=>api('/admin/operations').then(v=>{if(active){setData(v);setError('');}}).catch(e=>{if(active)setError(e.message);});load();const timer=setInterval(load,15000);return()=>{active=false;clearInterval(timer);};},[]);
 return <section className="panel detail-panel"><h2>Operação e backups</h2>{error&&<p role="alert">{error}</p>}{!data?<p>Consultando operação…</p>:<><dl className="review"><dt>Workers respondendo</dt><dd>{data.workers_responding}</dd><dt>Banco da aplicação</dt><dd>{bytes(data.database_bytes)}</dd><dt>Corpus preservados</dt><dd>{bytes(data.snapshot_storage_bytes)}</dd><dt>Disco temporário livre</dt><dd>{bytes(data.temporary_disk_free_bytes)}</dd><dt>Backup diário</dt><dd>{data.backup.ok&&!data.backup.overdue?'Concluído e restauração verificada':'Pendente, atrasado ou com falha — verificar serviço de backup'}</dd><dt>Última verificação</dt><dd>{data.backup.completed_at?new Date(data.backup.completed_at).toLocaleString('pt-BR'):'Ainda não disponível'}</dd></dl><p>{data.limits_note}</p>{data.jobs.map((j:any)=><p key={j.id}><Link href={'/analyses/'+j.id}>{j.name}</Link> · {j.stage} · {j.metrics.processed_documents??0} documentos na etapa · pico observado {j.metrics.peak_memory_mb??'—'} MiB</p>)}<p>Backups ficam no volume persistente app_backups; retenção de sete cópias verificadas. A restauração de teste usa um banco temporário isolado.</p></>}</section>;
}
