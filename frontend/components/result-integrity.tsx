import {scalingQuality} from '@/lib/result-quality';
export default function ResultIntegrity({data}:{data:any}){
 const quality=scalingQuality(data);
 if(!quality || quality.status!=='invalid')return null;
 return <section className="result-integrity-warning" role="alert"><h3>Resultado numérico inválido</h3><p>A execução terminou, mas suas posições não podem ser interpretadas. O gráfico foi ocultado para evitar apresentar valores ausentes como zero.</p><ul>{quality.issues.map((s:string,i:number)=><li key={i}>{s}</li>)}</ul><p>Consulte os textos, revise o vocabulário e as unidades de referência ou orientação antes de criar outra análise. Os dados originais são preservados; as exportações incluem este diagnóstico.</p></section>;
}
