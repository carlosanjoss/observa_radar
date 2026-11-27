import {api} from './api';
const queues=new Map<string,Promise<any>>();
export function saveAccountState(key:string,value:any){
 const previous=queues.get(key)||Promise.resolve();
 const next=previous.catch(()=>{}).then(()=>api('/workspace/state/'+encodeURIComponent(key),value===null?{method:'DELETE'}:{method:'PUT',body:JSON.stringify({value})}));
 queues.set(key,next);return next;
}
export async function loadAccountState(key:string){return (await api('/workspace/state/'+encodeURIComponent(key))).value;}
