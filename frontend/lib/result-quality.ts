export function scalingQuality(data:any){
 if(data?.integrity?.status)return data.integrity;
 if(!Array.isArray(data?.positions))return null;
 const rows=data.positions;
 const finite=rows.filter((r:any)=>typeof r?.position==='number'&&Number.isFinite(r.position)).length;
 const ids=rows.filter((r:any)=>r?.unit!=null).map((r:any)=>String(r.unit));
 const issues:string[]=[];
 if(!rows.length)issues.push('Nenhuma posição foi produzida.');
 if(finite<rows.length)issues.push(`${rows.length-finite} de ${rows.length} posições estão ausentes ou não são finitas.`);
 if(ids.length!==rows.length||new Set(ids).size!==rows.length)issues.push('As unidades das posições estão ausentes ou duplicadas.');
 return {status:issues.length?'invalid':'valid',total_positions:rows.length,finite_positions:finite,issues};
}
