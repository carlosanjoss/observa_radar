"use client";
import {useEffect,useState} from 'react';
import {api} from '@/lib/api';
import {Button} from './ui/button';
import {Field,Notice,date} from './shared';

export function AccessPolicyNotice(){
  const [policy,setPolicy]=useState<any>(null);
  useEffect(()=>{api('/access-policy').then(setPolicy).catch(()=>{});},[]);
  return <div className="access-note"><p>Acesso de pesquisadores mediante autorização do Comitê Gestor e da Coordenação do Radar.</p>
    {policy?.url ? <a href={policy.url} target="_blank" rel="noopener noreferrer">Consultar norma de uso dos dados</a> : <small>O link da norma de uso dos dados ainda não foi informado pela administração.</small>}
  </div>;
}

export function PolicyAdmin(){
  const [url,setUrl]=useState('');const [message,setMessage]=useState('');
  useEffect(()=>{api('/access-policy').then(p=>setUrl(p.url||'')).catch(e=>setMessage(e.message));},[]);
  return <form className="panel detail-panel" onSubmit={async e=>{e.preventDefault();try{await api('/admin/access-policy',{method:'PUT',body:JSON.stringify({url:url||null})});setMessage('Norma atualizada.');}catch(e:any){setMessage(e.message)}}}>
    <h2>Norma de uso dos dados</h2><Field label="Link oficial da norma"><input type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://…"/></Field>
    <p>Use somente o endereço oficial fornecido pelo Radar. A plataforma não cria nem aprova uma norma.</p>
    <Button type="submit">Salvar link da norma</Button>{message&&<Notice>{message}</Notice>}
  </form>;
}

export function AuthorizationAdmin({userId,role}:{userId:string;role:string}){
  const [record,setRecord]=useState<any>(null);const [committee,setCommittee]=useState('');const [coordination,setCoordination]=useState('');const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
  useEffect(()=>{let active=true;setMessage('');api(`/admin/users/${userId}/authorization`).then(r=>{if(active){setRecord(r);setCommittee(r?.committee_reference||'');setCoordination(r?.coordination_reference||'');}}).catch(e=>{if(active)setMessage(e.message)});return()=>{active=false}},[userId]);
  return <section><h3>Autorização institucional</h3><p>{role==='ADMIN'?'Conta administrativa: o acesso operacional é controlado pelo papel de administrador.':'O login do pesquisador exige o registro das duas autorizações. Permissões de datasets são concedidas separadamente.'}</p>
    <p>{record&&!record.revoked_at?`Autorização registrada em ${date(record.registered_at)}.`: 'Sem autorização institucional vigente.'}</p>
    <form onSubmit={async e=>{e.preventDefault();setBusy(true);try{const r=await api(`/admin/users/${userId}/authorization`,{method:'PUT',body:JSON.stringify({committee_reference:committee,coordination_reference:coordination})});setRecord(r);setMessage('Autorizações registradas com autoria e data.');}catch(e:any){setMessage(e.message)}finally{setBusy(false)}}}>
      <Field label="Referência da autorização do Comitê Gestor"><input required maxLength={2000} value={committee} onChange={e=>setCommittee(e.target.value)} placeholder="Número do documento, ata ou protocolo aprovado"/></Field>
      <Field label="Referência da autorização da Coordenação"><input required maxLength={2000} value={coordination} onChange={e=>setCoordination(e.target.value)} placeholder="Número do documento, ata ou protocolo aprovado"/></Field>
      <p>Registre decisões já emitidas pelas instâncias responsáveis. Este formulário não substitui a aprovação institucional.</p>
      <Button type="submit" disabled={busy||!committee.trim()||!coordination.trim()}>Registrar autorizações</Button>
      {record&&!record.revoked_at&&role!=='ADMIN'&&<Button type="button" variant="outline" disabled={busy} onClick={async()=>{setBusy(true);try{await api(`/admin/users/${userId}/authorization`,{method:'DELETE'});setRecord({...record,revoked_at:new Date().toISOString()});setMessage('Autorização revogada e sessões encerradas.');}catch(e:any){setMessage(e.message)}finally{setBusy(false)}}}>Revogar autorização institucional</Button>}
    </form>{message&&<Notice>{message}</Notice>}
  </section>;
}
