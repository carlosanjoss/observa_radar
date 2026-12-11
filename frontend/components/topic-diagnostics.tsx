import { ScrollableRegion } from "./scrollable-region";
import {FieldTable} from "./field-table";
import {formatNumber} from "@/lib/result-export";

export function TopicDiagnostics({quality,onInspect}:{quality:any;onInspect?:(id:number)=>void}) {
  const pairs = quality.overlap_candidates || [];
  const small = quality.small_topics || [];
  return <div className="topic-diagnostics">
    <FieldTable caption="Indicadores do diagnóstico" rows={[
      ["Tópicos regulares",formatNumber(quality.regular_topics)],
      ["Documentos em outliers",formatNumber(quality.outlier_documents)+" ("+formatNumber(100*quality.outlier_fraction)+"%)"],
      ["Tópicos pequenos (menos de 5 documentos)",small.map((value:number)=>value+1).join(", ") || "Nenhum"],
    ]}/>
    <h3>Sobreposições com Jaccard ≥ 0,25</h3>
    <ScrollableRegion className="result-table-scroll" label="Sobreposições entre tópicos"><table className="topic-overlaps">
      <caption className="visually-hidden">Sobreposições entre tópicos</caption>
      <thead><tr><th scope="col">Par de tópicos</th><th scope="col">Jaccard</th><th scope="col">Termos compartilhados</th></tr></thead>
      <tbody>{pairs.length ? pairs.map((pair:any)=><tr key={pair.left+":"+pair.right}>
        <th scope="row">{onInspect ? <button type="button" className="text-button" onClick={()=>onInspect(pair.left)}>{Number(pair.left)+1} × {Number(pair.right)+1}</button> : <>{Number(pair.left)+1} × {Number(pair.right)+1}</>}</th>
        <td>{Number(pair.jaccard).toLocaleString("pt-BR",{maximumFractionDigits:4})}</td>
        <td>{pair.shared_terms.join(", ")}</td>
      </tr>) : <tr><td colSpan={3}>Nenhum par atingiu o limiar de 0,25.</td></tr>}</tbody>
    </table></ScrollableRegion>
    {quality.definition && <p className="chart-caption">{quality.definition}</p>}
    {pairs.length > 0 && <p className="scientific-note">Considere reduzir o número de tópicos ou avaliar a fusão dos sobrepostos antes de interpretar.</p>}
  </div>;
}
