import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import {resolve} from "node:path";

const phase = process.env.RADAR_CAPTURE;
const url = "/analyses/design-run";
const result = {
  total: 110000,
  counts: {layer2: {"(ausente)":106391, political:3112, aporophobia:345}},
  time_series: [{period:"2026-10-04",count:110000},{period:"2026-10-05",count:2200}],
  time_breakdown: [
    ...Object.entries({"(ausente)":106391, political:3112, aporophobia:345}).map(([value,count])=>({period:"2026-10-04",dimension:"layer2",value,count})),
    {period:"2026-10-05",dimension:"layer2",value:"political",count:1800}
  ],
  snapshot: {id:"synthetic"}, notes:["Contagens não estabelecem causalidade."],
};
for (const [name,width] of [["celular",390],["desktop",1440]] as const) {
  test("captura da interface de pesquisa em "+name, async ({page})=>{
    test.skip(!phase,"Captura sob demanda");
    await page.setViewportSize({width,height:1020});
    const folder=resolve("../artifacts/rebranding-radar",phase!);
    await mkdir(folder,{recursive:true});
    const capture=(screen:string)=>page.screenshot({path:resolve(folder,name+"-"+screen+".png"),fullPage:true,animations:"disabled"});
    await page.route("**/api/**",async route=>{
      const p=new URL(route.request().url()).pathname;
      let json:any=[];
      if(p.endsWith("/auth/me"))json={id:"designer",name:"Pesquisadora de teste",role:"RESEARCHER",is_active:true};
      if(p==="/api/datasets")json=[{id:"design",display_name:"Corpus acadêmico sintético",is_active:true}];
      if(p.endsWith("/metadata"))json={fields:["id","text","platform","layer1","layer2","created_at"],values:{platform:["Reddit"],layer1:[true,false],layer2:["political","aporophobia"]},capabilities:{}};
      if(p.endsWith("/summary"))json={total:6858};
      if(p.endsWith("/preview"))json={total:6858,items:[{id:"42",text:"Texto sintético para demonstração",platform:"Reddit"}]};
      if(p.endsWith("/design-run"))json={id:"design-run",name:"Análise descritiva · corpus acadêmico sintético",status:"completed",analysis_type:"descriptive",created_at:"2026-10-11T12:30:00Z",duration:1.1,document_count:110000,has_probability:true,execution:{snapshot_id:"synthetic"},filters:{layer2:["political","aporophobia"]},parameters:{period:"day",cross_dimensions:["layer2","layer1"]}};
      if(p.endsWith("/results"))json=result;
      if(p.endsWith("/documents"))json={items:[{id:"42",text:"Texto sintético para demonstração de consulta e paginação.",platform:"Reddit",hate_probability:.12}],total:42};
      await route.fulfill({json});
    });
    await page.goto("/analyses/new");
    await page.getByLabel("Dataset",{exact:true}).selectOption("design");
    await page.getByRole("button",{name:"Atualizar prévia"}).click();
    for(let i=0;i<3;i++) await page.getByRole("button",{name:"Próximo",exact:true}).click();
    await expect(page.getByRole("button",{name:"Executar análise"})).toBeVisible();
    await capture("revisao");
    await page.goto(url);
    await expect(page.getByText("Série temporal por grupo")).toBeVisible();
    await capture("resultados");
    await page.getByRole("button",{name:"Textos",exact:true}).click();
    await expect(page.getByText(/Texto sintético para demonstração de consulta/)).toBeVisible();
    await capture("textos");
    await page.goto("/documentation");
    await expect(page.getByRole("heading",{name:"Documentação",exact:true})).toBeVisible();
    await capture("documentacao");
  });
}

test("série exclui ausentes, recalcula a escala e volta à escala inicial",async({page})=>{
  await resultsFixture(page,result);
  const chart=page.locator('[data-chart-id="time-breakdown"]');
  const legend=chart.getByRole("list",{name:"Legenda da série temporal"});
  await expect(legend).not.toContainText("(ausente)");
  await expect(chart.getByRole("group",{name:"Gráfico da série temporal por grupo"})).toHaveAttribute("data-visible-max","3112");
  const missing=page.getByRole("checkbox",{name:"Incluir valores ausentes"});
  await missing.check();
  await expect(legend).toContainText("(ausente)");
  await expect(chart.getByRole("group",{name:"Gráfico da série temporal por grupo"})).toHaveAttribute("data-visible-max","106391");
  await missing.uncheck();
  await expect(legend).not.toContainText("(ausente)");
  await expect(chart.getByRole("group",{name:"Gráfico da série temporal por grupo"})).toHaveAttribute("data-visible-max","3112");
});

test("série só com ausentes oferece estado vazio até ativar a opção",async({page})=>{
  await resultsFixture(page,{...result,time_breakdown:result.time_breakdown.filter(r=>r.value==="(ausente)")});
  const chart=page.locator('[data-chart-id="time-breakdown"]');
  await expect(chart.getByText(/Nenhuma categoria visível/)).toBeVisible();
  await page.getByRole("checkbox",{name:"Incluir valores ausentes"}).check();
  await expect(chart.getByRole("list",{name:"Legenda da série temporal"})).toContainText("(ausente)");
});

test("ordenação mantém a seleção ao repetir uma requisição e distingue lista vazia",async({page})=>{
  let attempts=0;
  await resultsFixture(page,result,"descriptive",async route=>{
    const query=new URL(route.request().url()).searchParams;
    if(query.get("order")==="score_asc" && ++attempts===1){
      return route.fulfill({status:504,body:"upstream timed out"});
    }
    return route.fulfill({json:{items:[],total:0}});
  });
  await page.getByRole("button",{name:"Textos",exact:true}).click();
  await page.getByLabel("Ordenar textos").selectOption("score_asc");
  await expect(page.locator(".inline-error")).toContainText("Serviço indisponível");
  await expect(page.getByText("0 documentos · página 1")).toHaveCount(0);
  await page.getByRole("button",{name:"Tentar novamente"}).click();
  await expect(page.getByText("0 documentos · página 1")).toBeVisible();
  await expect(page.getByLabel("Ordenar textos")).toHaveValue("score_asc");
  expect(attempts).toBe(2);
});

test("diagnóstico de tópicos usa duas tabelas mesmo sem sobreposição",async({page})=>{
  await resultsFixture(page,{total:8,topics:[{id:0,count:8,proportion:1,terms:[{term:"pesquisa",weight:1}]}],
    topic_diagnostics:{regular_topics:1,small_topics:[],outlier_documents:0,outlier_fraction:0,overlap_candidates:[]}},"lda");
  const card=page.locator('[data-chart-id="topic-diagnostics"]');
  await expect(card.getByRole("table",{name:"Indicadores do diagnóstico"})).toContainText("Tópicos regulares");
  await expect(card.getByRole("table",{name:"Sobreposições entre tópicos"})).toContainText("Nenhum par atingiu o limiar de 0,25.");
});

test("repetir configuração envia uma execução por vez e recupera após falha", async ({ page }) => {
  let requests = 0;
  let releaseFirstRequest: () => void = () => {};
  const firstResponse = new Promise<void>(resolve => { releaseFirstRequest = resolve; });
  await resultsFixture(page, result);
  await page.route("**/api/analyses/design-run/reproduce", async route => {
    requests += 1;
    if (requests === 1) {
      await firstResponse;
      return route.fulfill({ status: 409, json: { detail: "Conflito de execução de teste." } });
    }
    return route.fulfill({ json: { id: "design-replay" } });
  });

  await page.getByText("Opções de análise", {exact:true}).click();
  const repeat = page.getByRole("button", { name: "Repetir configuração original" });
  await repeat.evaluate(button => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  try {
    await expect(repeat).toBeDisabled();
    await expect(page.getByRole("button", { name: "Salvar visualização" })).toBeDisabled();
  } finally {
    releaseFirstRequest();
  }
  await expect(page.getByText("Conflito de execução de teste.")).toBeVisible();
  expect(requests).toBe(1);
  await repeat.click();
  await expect(page).toHaveURL(/\/analyses\/design-replay$/);
  expect(requests).toBe(2);
});

async function resultsFixture(page:import("@playwright/test").Page, data:object, type="descriptive", documents?:(route:import("@playwright/test").Route)=>Promise<void>){
  await page.route("**/api/**",async route=>{
    const name=new URL(route.request().url()).pathname;
    if(name.endsWith("/documents") && documents)return documents(route);
    if(name.endsWith("/auth/me"))return route.fulfill({json:{id:"design",name:"QA",role:"RESEARCHER",is_active:true}});
    if(name.endsWith("/design-run"))return route.fulfill({json:{id:"design-run",name:"Análise de teste",status:"completed",analysis_type:type,document_count:110000,has_probability:true,execution:{snapshot_id:"synthetic"}}});
    if(name.endsWith("/results"))return route.fulfill({json:data});
    return route.fulfill({json:[]});
  });
  await page.goto(url);
  await expect(page.getByRole("heading",{name:"Análise de teste"})).toBeVisible();
}
