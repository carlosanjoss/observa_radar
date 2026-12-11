import type {ReactNode} from "react";

export function FieldTable({caption, rows}:{caption:string;rows:[string,ReactNode][]}) {
  return <table className="field-table">
    <caption className="visually-hidden">{caption}</caption>
    <thead className="visually-hidden"><tr><th scope="col">Campo</th><th scope="col">Valor</th></tr></thead>
    <tbody>{rows.map(([label,value],index)=><tr key={index}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody>
  </table>;
}
