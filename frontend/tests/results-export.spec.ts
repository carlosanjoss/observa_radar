import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import AxeBuilder from '@axe-core/playwright';

const run = {
  id: "visual-run",
  name: "Recorte de teste — resultados",
  analysis_type: "descriptive",
  status: "completed",
  created_at: "2026-10-15T12:00:00Z",
  document_count: 300,
  execution: { snapshot_id: "snapshot-fixture" },
  has_probability: true,
  duration: 2.4,
  filters: { platform: "Teste" },
  parameters: { stopwords: ["teste"] },
  validations: [
    {
      topic_id: "0",
      human_label: "Leitura de teste",
      human_interpretation: "Interpretação <script>alert(1)</script>",
      user_id: "fixture",
      created_at: "2026-10-15",
    },
  ],
};
const data = {
  total: 300,
  counts: {
    platform: { Teste: 200, "Outra plataforma": 100 },
    layer2: { "Categoria de teste": 200 },
  },
  time_series: [
    { period: "2026-01", count: 100 },
    { period: "2026-02", count: 80 },
    { period: "2026-03", count: 120 },
  ],
  contingency: [
    { row: "=FORMULA()", column: "Outra", count: 3 },
    { row: "Teste", column: "Categoria", count: 4 },
  ],
  cross_dimensions: ["platform", "layer2"],
  notes: ["Somente fixture de teste."],
  provenance: { corpus_sha256: "fixture-hash" },
};
async function setup(page: any, result: any = data, type = "descriptive", name = run.name) {
  await page.route("**/api/**", async (route: any) => {
    const path = new URL(route.request().url()).pathname;
    let body: any = [];
    if (path === "/api/auth/me")
      body = {
        id: "fixture",
        name: "Pessoa de teste",
        role: "RESEARCHER",
        is_active: true,
      };
    if (path === "/api/analyses/visual-run")
      body = { ...run, name, analysis_type: type };
    if (path.endsWith("/results")) body = result;
    if (path.endsWith("/export"))
      body = {
        ...run,
        result: {
          ...result,
          assignments: [{ document_id: "original-fixture", topic_id: 0 }],
        },
      };
    await route.fulfill({ json: body });
  });
  await page.goto("/analyses/visual-run");
  await expect(
    page.getByRole("button", { name: "Exportar", exact: true }),
  ).toBeVisible();
}
async function exportFile(page: any, format: string) {
  await page.getByRole("button", { name: "Exportar", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: new RegExp("^" + format) })
    .click();
  return page.getByRole("dialog");
}

test('figuras do Word não exibem autor, ABSTAIN ou categorias em inglês',async({page})=>{
  await setup(page,{counts:{author:{perfil:1},layer2:{political:13,aporophobia:8,sexism:7},layer3:{'(ausente)':115,ABSTAIN:1,N1:129}},notes:[]});
  const card=page.locator('[data-chart-id="distribution"]');
  await expect(card.getByRole('button',{name:'Autor'})).toHaveCount(0);
  await expect(card.getByRole('button',{name:'Hostilidade',exact:true})).toBeVisible();
  await card.getByRole('button',{name:'Tipos de preconceito',exact:true}).click();
  await expect(card).toContainText('Ódio político');
  await expect(card).toContainText('Classismo');
  await card.getByRole('button',{name:'Hostilidade',exact:true}).click();
  await expect(card).toContainText('Preconceito implícito');
  await expect(card).not.toContainText('ABSTAIN');
  await expect(card).not.toContainText('(ausente)');
  await page.screenshot({path:'test-results/word-figures.png',fullPage:true});
});

test('textos mostram ID e classificação em português sem nome do autor',async({page})=>{
  await setup(page);
  await page.route('**/api/analyses/visual-run/documents?*',route=>route.fulfill({json:{total:1,items:[{id:'236',author:'spiderdive',platform:'instagram',text:'Texto de exemplo',layer1:'hate',layer2:['aporophobia'],hate_probability:0.82}]}}));
  await page.getByRole('button',{name:'Textos',exact:true}).click();
  await expect(page.locator('.document-card')).toContainText('Id 236');
  await expect(page.locator('.document-card')).toContainText('Classificação: Ódio');
  await expect(page.locator('.document-card')).toContainText('Classismo');
  await expect(page.locator('.document-card')).toContainText('Chance de ser ódio estimada pelo modelo: 82.0%');
  await expect(page.locator('.document-card')).not.toContainText('spiderdive');
  const sorted=page.waitForRequest(r=>r.url().includes('/documents?') && r.url().includes('order=score_desc'));
  await page.getByLabel('Ordenar textos').selectOption('score_desc');
  await sorted;
  await page.screenshot({path:'test-results/word-texts.png',fullPage:true});
});

test('resultado legado inválido mostra alerta e diagnóstico no Markdown sem gráfico enganoso',async({page})=>{
  await setup(page,{positions:[{unit:'a',position:null},{unit:'b',position:0}],notes:[]},'wordfish');
  await expect(page.getByRole('heading',{name:'Resultado numérico inválido'})).toBeVisible();
  await expect(page.locator('.result-integrity-warning')).toContainText('1 de 2 posições');
  await expect(page.locator('[data-chart-id="positions"]')).toHaveCount(0);
  const dialog=await exportFile(page,'Markdown');
  const waiting=page.waitForEvent('download');await dialog.getByRole('button',{name:'Baixar MD'}).click();
  const md=await readFile((await (await waiting).path())!,'utf8');
  expect(md).toContain('RESULTADO NUMÉRICO INVÁLIDO');expect(md).toContain('1 de 2 posições');
});

test('posição zero válida continua visível',async({page})=>{
  await setup(page,{positions:[{unit:'a',position:0},{unit:'b',position:1}],notes:[]},'wordfish');
  await expect(page.locator('[data-chart-id="positions"]')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Resultado numérico inválido'})).toHaveCount(0);
});

test('rede filtra tipos e vizinhança e preserva os filtros no SVG',async({page})=>{
  await setup(page,{directed:true,nodes:[{id:'a',label:'Alice',platform:'Teste',weighted_degree:5},{id:'b',label:'Bruno',platform:'Teste',weighted_degree:3},{id:'c',label:'Carla',platform:'Outra',weighted_degree:2}],edges:[{source:'a',target:'b',weight:3,types:{reply:3}},{source:'a',target:'c',weight:2,types:{share:2}}]},'network');
  await page.getByLabel('Tipo de interação',{exact:true}).selectOption('reply');
  await page.getByLabel('Destacar termo').selectOption('a');
  await page.getByLabel(/^Somente vizinhos/).check();
  await expect(page.getByRole('button',{name:'Destacar Bruno',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Destacar Carla',exact:true})).toHaveCount(0);
  const dialog=await exportFile(page,'SVG');
  const waiting=page.waitForEvent('download');await dialog.getByRole('button',{name:'Baixar SVG'}).click();
  const svg=await readFile((await (await waiting).path())!,'utf8');
  expect(svg).toContain('Tipo: reply');expect(svg).toContain('Vizinhança: sim');
  await page.screenshot({path:'test-results/network-filters-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.screenshot({path:'test-results/network-filters-mobile.png',fullPage:true});
});

test('edita anotação com etiquetas e exporta o texto revisado',async({page})=>{
  await setup(page);
  let note={id:'note',chart_id:'general',text:'Original',tags:[],created_at:'2026-10-18'};
  await page.route('**/api/analyses/visual-run/annotations',r=>r.fulfill({json:[note]}));
  await page.route('**/api/analyses/visual-run/annotations/note',async r=>{note={...note,...r.request().postDataJSON()};await r.fulfill({json:note});});
  await page.getByRole('button',{name:'Anotações e projeto',exact:true}).click();
  await page.getByRole('button',{name:'Editar anotação',exact:true}).click();
  await page.getByLabel('Editar texto da anotação').fill('Revisada <script>');
  await page.getByLabel('Etiquetas separadas por vírgula').fill('validar, leitura');
  await page.getByRole('button',{name:'Salvar alterações'}).click();
  await expect(page.getByText('Revisada <script>',{exact:true})).toBeVisible();
  const dialog=await exportFile(page,'Markdown');
  const waiting=page.waitForEvent('download');await dialog.getByRole('button',{name:'Baixar MD'}).click();
  const md=await readFile((await (await waiting).path())!,'utf8');
  expect(md).toContain('Revisada &lt;script&gt;');expect(md).toContain('validar, leitura');
});

test('ZIP preserva CRC, tabelas completas, imagens e atribuições',async({page})=>{
  await setup(page);
  const dialog=await exportFile(page,'Pacote ZIP');
  const waiting=page.waitForEvent('download');
  await dialog.getByRole('button',{name:'Baixar ZIP'}).click();
  const bytes=await readFile((await (await waiting).path())!);
  const files=new Map<string,Buffer>();let offset=0;
  while(bytes.readUInt32LE(offset)===0x04034b50){
    const size=bytes.readUInt32LE(offset+18),length=bytes.readUInt16LE(offset+26),extra=bytes.readUInt16LE(offset+28);
    const name=bytes.subarray(offset+30,offset+30+length).toString('utf8');
    const start=offset+30+length+extra,body=bytes.subarray(start,start+size);
    let crc=0xffffffff;for(const byte of body){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    expect((crc^0xffffffff)>>>0).toBe(bytes.readUInt32LE(offset+14));files.set(name,body);offset=start+size;
  }
  expect(bytes.readUInt32LE(offset)).toBe(0x02014b50);
  expect(files.get('relatorio.md')!.toString()).toContain('fixture-hash');
  expect(JSON.parse(files.get('resultado.json')!.toString()).result.assignments).toHaveLength(1);
  expect(files.has('imagens/temporal.svg')).toBe(true);
  expect(files.get('imagens/temporal.png')!.subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
  expect([...files.keys()].some(k=>k.startsWith('tabelas/'))).toBe(true);
});

test('visualização salva restaura dimensão e limite pela conta',async({page})=>{
  let saved:any=null;
  await setup(page);
  await page.route('**/api/workspace/state/view*',async route=>{
    if(route.request().method()==='PUT')saved=route.request().postDataJSON().value;
    await route.fulfill({json:{value:saved}});
  });
  await page.getByLabel('Itens por gráfico').selectOption('20');
  await page.locator('.dimension-tabs').getByRole('button',{name:'Tipos de preconceito'}).click();
  await page.getByRole('button',{name:'Salvar visualização',exact:true}).click();
  await expect(page.getByText('Visualização salva na sua conta.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Itens por gráfico')).toHaveValue('20');
  await expect(page.locator('.dimension-tabs').getByRole('button',{name:'Tipos de preconceito'})).toHaveAttribute('aria-pressed','true');
});

test('acessibilidade WCAG AA em resultados e exportação',async({page})=>{
  await setup(page);
  await expect(page.locator('[data-chart-id="temporal"]')).toBeVisible();
  const audit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(audit.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
  await exportFile(page,'Pacote ZIP');
  const dialogAudit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(dialogAudit.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
});

test("preferência salva para dimensão filtrada abre a primeira dimensão livre", async ({page}) => {
  await setup(page, {...data, cross_dimensions: ["layer2", "platform"]});
  await page.route("**/api/workspace/state/view*", route =>
    route.fulfill({json: {value: {dimension: "platform", limit: 20}}}));
  await page.reload();
  const tabs = page.getByLabel("Dimensão da distribuição");
  await expect(tabs.getByRole("button", {name: "Tipos de preconceito"})).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Itens por gráfico")).toHaveValue("20");
  await tabs.getByRole("button", {name: "Plataforma"}).click();
  await expect(tabs.getByRole("button", {name: "Plataforma"})).toHaveAttribute("aria-pressed", "true");
});

test("tópicos com nomes iguais abrem os textos do ID clicado na tabela com barras", async ({page}) => {
  const topics = [
    {id: 0, count: 2, proportion: 2/3, terms: [{term: "um", weight: 0.8}]},
    {id: 1, count: 1, proportion: 1/3, terms: [{term: "dois", weight: 0.7}]},
  ];
  await setup(page, {analysis_type: "lda", total: 3, topics}, "lda");
  await page.route("**/api/analyses/visual-run", route => route.fulfill({json: {
    ...run, analysis_type: "lda", validations: topics.map(t => ({
      topic_id: String(t.id), human_label: "Tema igual", created_at: run.created_at,
    })),
  }}));
  await page.route("**/api/analyses/visual-run/topics/*/documents?*", route => {
    const topic = new URL(route.request().url()).pathname.split("/").at(-2);
    return route.fulfill({json: {items: [{id: "d" + topic, text: "Texto do tópico " + topic}], total: 1}});
  });
  await page.reload();
  const card = page.locator('[data-chart-id="topics"]');
  await expect(card.locator("meter")).toHaveCount(2);
  await card.getByRole("button", {name: "Ver textos de Tema igual"}).nth(1).click();
  await expect(page.getByText("Texto do tópico 1", {exact: true})).toBeVisible();
});

test("termo único extenso tem legenda no singular e rótulo legível no celular", async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  const term = "expressão muito extensa com várias palavras de exemplo";
  await setup(page, {analysis_type: "lexical", terms: [{term, frequency: 1}]}, "lexical");
  const card = page.locator('[data-chart-id="term-frequency"]');
  await expect(card.getByText("1 termo por frequência", {exact: true})).toBeVisible();
  const tick = card.locator("svg text[aria-label]", {has: page.locator("title")});
  await expect(tick).toHaveAttribute("aria-label", term);
  expect(await tick.locator("tspan").count()).toBeGreaterThan(1);
  expect(await tick.evaluate(text => {
    const label = text.getBoundingClientRect();
    const svg = text.closest("svg")!.getBoundingClientRect();
    return label.left >= svg.left - 1 && label.right <= svg.right + 1;
  })).toBe(true);
});

test('projeto e anotações têm formulário acessível e persistência explícita',async({page})=>{
  await setup(page);
  const notes:any[]=[];const projects:any[]=[];
  await page.route('**/api/projects',async route=>{
    if(route.request().method()==='POST'){const p={id:'project',...route.request().postDataJSON()};projects.push(p);return route.fulfill({json:p});}
    await route.fulfill({json:projects});
  });
  await page.route('**/api/projects/project',route=>route.fulfill({json:{...projects[0],analyses:[]}}));
  await page.route('**/api/analyses/visual-run/annotations',async route=>{
    if(route.request().method()==='POST'){const n={id:'note',created_at:'2026-10-18',...route.request().postDataJSON()};notes.push(n);return route.fulfill({json:n});}
    await route.fulfill({json:notes});
  });
  await page.getByRole('button',{name:'Anotações e projeto',exact:true}).click();
  await page.getByLabel('Sua anotação', {exact:true}).fill('Observação humana de teste');
  await page.getByRole('button',{name:'Salvar anotação',exact:true}).click();
  await expect(page.getByText('Observação humana de teste',{exact:true})).toBeVisible();
  await page.getByRole('link',{name:'Gerenciar projetos'}).click();
  await page.getByLabel('Nome do projeto',{exact:true}).fill('Pesquisa de teste');
  await page.getByLabel('Descrição do projeto',{exact:true}).fill('Projeto sintético');
  await page.getByRole('button',{name:'Criar projeto',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Pesquisa de teste'})).toBeVisible();
  await expect(page).toHaveTitle(/Radar/);
  expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);
});

test("exporta Markdown, CSV seguro e JSON completo", async ({ page }) => {
  await setup(page);
  let dialog = await exportFile(page, "Markdown");
  await expect(
    dialog.getByRole("region", { name: "Prévia da exportação" }),
  ).toContainText("fixture-hash");
  let waiting = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Baixar MD", exact: true }).click();
  let download = await waiting;
  expect(download.suggestedFilename()).toMatch(/\.md$/);
  const markdown = await readFile((await download.path())!, "utf8");
  expect(markdown).toContain("fixture-hash");
  expect(markdown).toContain("Leitura de teste");
  expect(markdown).toContain("&lt;script&gt;");
  expect(markdown).not.toContain("<script>");
  dialog = await exportFile(page, "CSV");
  await dialog.getByRole("combobox").selectOption("contingency");
  waiting = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Baixar CSV" }).click();
  download = await waiting;
  const csv = await readFile((await download.path())!, "utf8");
  expect(csv).toContain('"\'=FORMULA()"');
  expect(csv).toContain('"3"');
  dialog = await exportFile(page, "JSON");
  waiting = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Baixar JSON" }).click();
  download = await waiting;
  const json = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(json.result.assignments[0].document_id).toBe("original-fixture");
  expect(json.validations).toHaveLength(1);
});

test("exporta SVG e PNG renderizáveis e mantém controles legíveis no celular", async ({
  page,
}) => {
  await setup(page);
  await page.getByRole("button", { name: "Ampliar Evolução no tempo" }).click();
  await expect(page.locator('[data-chart-id="temporal"]')).toHaveClass(
    /chart-expanded/,
  );
  let dialog = await exportFile(page, "SVG");
  await dialog.getByRole("combobox").selectOption("temporal");
  await expect(
    dialog.getByAltText("Prévia do gráfico que será exportado"),
  ).toBeVisible();
  let waiting = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Baixar SVG" }).click();
  let file = await waiting;
  const svg = await readFile((await file.path())!, "utf8");
  expect(svg).toContain("Evolução no tempo");
  expect(svg).toContain("3 períodos");
  expect(
    await page.evaluate(
      (s) =>
        new DOMParser()
          .parseFromString(s, "image/svg+xml")
          .querySelector("parsererror") === null,
      svg,
    ),
  ).toBe(true);
  dialog = await exportFile(page, "PNG");
  await dialog.getByRole("combobox").selectOption("temporal");
  waiting = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Baixar PNG" }).click();
  file = await waiting;
  const bytes = await readFile((await file.path())!);
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(bytes.length).toBeGreaterThan(5000);
  const rendered = await page.evaluate(async (b64) => {
    const image = new Image();
    image.src = "data:image/png;base64," + b64;
    await image.decode();
    const c = document.createElement("canvas");
    c.width = image.width;
    c.height = image.height;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
    let colored = 0;
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i] < 200 && pixels[i + 3] > 0) colored++;
    return { width: image.width, colored };
  }, bytes.toString("base64"));
  expect(rendered.width).toBeGreaterThan(800);
  expect(rendered.colored).toBeGreaterThan(1000);
  await page.screenshot({
    path: "test-results/results-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", { name: "Exportar", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/results-mobile.png",
    fullPage: true,
  });
});

test("rede permite destacar relações e exportar seu recorte visual", async ({
  page,
}) => {
  const nodes = Array.from({ length: 35 }, (_, i) => ({
    id: "n" + i,
    label: "Perfil de teste " + i,
    platform: "Teste",
    in_degree: i,
    out_degree: 2,
    weighted_degree: 40 - i,
  }));
  const edges = nodes
    .slice(1)
    .map((n, i) => ({ source: "n0", target: n.id, weight: i + 1 }));
  await setup(
    page,
    {
      nodes,
      edges,
      directed: true,
      interaction_count: 595,
      notes: ["Fixture de rede."],
    },
    "network",
  );
  await page.getByLabel("Nós exibidos").selectOption("20");
  await page
    .getByLabel("Buscar termo na rede completa")
    .fill("Perfil de teste 34");
  await page
    .getByRole("button", { name: "Perfil de teste 34 Teste", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Relações de Perfil de teste 34" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Destacar Perfil de teste 34",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByLabel("Destacar termo").selectOption("n0");
  await expect(
    page.getByRole("button", { name: "Limpar destaque" }),
  ).toBeVisible();
  const dialog = await exportFile(page, "SVG");
  await dialog.getByRole("combobox").selectOption("network");
  const waiting = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Baixar SVG" }).click();
  const svg = await readFile((await (await waiting).path())!, "utf8");
  expect(svg).toContain("20 de 35 nós");
  expect(svg).toContain("Perfil de teste");
  await page.screenshot({
    path: "test-results/results-network.png",
    fullPage: true,
  });
});

test("gráfico abre textos com seleção explícita e permite limpar", async ({
  page,
}) => {
  await setup(page);
  await page.route("**/api/analyses/visual-run/documents?*", (r) =>
    r.fulfill({
      json: {
        total: 1,
        items: [
          {
            id: "selected",
            text: "Evidência real da fixture",
            platform: "Teste",
          },
        ],
      },
    }),
  );
  const card = page.locator('[data-chart-id="distribution"]');
  await page.getByLabel("Dimensão da distribuição").getByRole("button", { name: "Plataforma", exact: true }).click();
  await card
    .getByText("Consultar valores e abrir textos", { exact: true })
    .click();
  const request = page.waitForRequest((r) => r.url().includes("/documents?"));
  await card
    .getByRole("button", { name: "Ver textos de Teste", exact: true })
    .press("Enter");
  const documentsTitle = page.getByRole("heading", { name: "Textos do corpus" });
  await expect(documentsTitle).toBeFocused();
  const url = new URL((await request).url());
  expect(url.searchParams.get("dimension")).toBe("platform");
  expect(url.searchParams.get("value")).toBe("Teste");
  await expect(
    page.getByText("Seleção adicional: Plataforma: Teste"),
  ).toBeVisible();
  await expect(page.getByText("Evidência real da fixture")).toBeVisible();
  await expect(page.getByLabel("Recorte original da análise")).toContainText(
    "300 documentos",
  );
  const clear = page.waitForRequest(
    (r) => r.url().includes("/documents?") && !r.url().includes("dimension="),
  );
  await page.getByRole("button", { name: "Limpar seleção dos textos" }).press("Enter");
  await expect(documentsTitle).toBeFocused();
  await clear;
  await expect(
    page.getByText("Seleção adicional: Plataforma: Teste"),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Visão geral", exact: true }).press("Enter");
  await page.getByLabel("Dimensão da distribuição").getByRole("button", { name: "Plataforma", exact: true }).press("Enter");
  await card.getByText("Consultar valores e abrir textos", { exact: true }).press("Enter");
  await card.getByRole("button", { name: "Ver textos de Teste", exact: true }).press("Enter");
  await page.getByRole("button", { name: "Voltar ao gráfico", exact: true }).press("Enter");
  await expect(page.getByRole("heading", { name: "Explore os resultados" })).toBeFocused();
});

test("preferências persistem e comparação destaca filtros diferentes", async ({
  page,
}) => {
  await setup(page);
  await page.getByText("Visualização", { exact: true }).click();
  await page
    .getByLabel("Tamanho do texto", { exact: true })
    .selectOption("large");
  await page
    .getByLabel("Organização dos gráficos", { exact: true })
    .selectOption("grid");
  await page.getByLabel("Contraste", { exact: true }).selectOption("high");
  await page.reload();
  await expect(page.locator(".design-refresh")).toHaveAttribute(
    "data-text",
    "large",
  );
  await expect(page.locator(".design-refresh")).toHaveAttribute(
    "data-layout",
    "grid",
  );
  await page.route("**/api/analyses/second", (r) =>
    r.fulfill({
      json: {
        ...run,
        id: "second",
        name: "Outra análise",
        filters: { platform: "Outra plataforma" },
        document_count: 150,
      },
    }),
  );
  await page.goto("/compare?ids=visual-run,second");
  await expect(
    page.getByRole("heading", { name: "Comparar análises" }),
  ).toBeVisible();
  await expect(page.locator(".comparison-difference")).toContainText(
    "Outra plataforma",
  );
  await expect(
    page.getByRole("heading", { name: "Distribuições do corpus" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/comparison-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/comparison-mobile.png",
    fullPage: true,
  });
});

test("avaliação por versão e título histórico longo cabem na tela estreita", async ({page}) => {
  await page.setViewportSize({width:320,height:800});
  await setup(page, {...data, classification_evaluation:{a:{
    documents:5, excluded:3, versions:[{model_version:"modelo-v1", paired:2, errors:1, error_rate:0.5}],
  }}}, "descriptive", "TítuloExtenso".repeat(15));
  const evaluation = page.getByRole("region", {name:"Avaliação da classificação"});
  await expect(evaluation).toContainText("50%");
  await expect(evaluation).toContainText("1 discordância em 2 pares");
  await expect(evaluation).toContainText("3 de 5 documentos");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
});

test("cruzamento alterna denominadores e respeita escala de hostilidade",async({page})=>{
  await setup(page,{...data,counts:{layer1:{hate:10},layer3:{N5:7,N1:3}},contingency:[
    {row:"A",column:"X",count:3},{row:"A",column:"Y",count:2},{row:"B",column:"X",count:5}
  ]});
  const card=page.locator('[data-chart-id="distribution"]');
  await expect(card.getByRole("button",{name:"Classificação binária"})).toHaveCount(0);
  const names=card.locator("tbody th");
  await expect(names).toHaveText(["Preconceito implícito","Extermínio"]);
  await expect(card.locator("tbody tr").first()).toContainText("30,0%");
  const cross=page.locator('[data-chart-id="crossings"]');
  const cell=cross.locator("tbody tr").first().locator("td").first();
  for(const [mode,value] of [["row","60,0%"],["column","37,5%"],["all","30,0%"]]){
    await cross.locator("select").selectOption(mode);
    await expect(cell).toHaveText(value);
  }
  await cross.getByRole("button",{name:/^X /}).click();
  await expect(cell).toHaveText("50,0%");
  const file=page.waitForEvent("download");
  await cross.getByText("CSV (tabela completa)").click();
  expect((await file).suggestedFilename()).toBe("crossings.csv");
});

test("dicionários somam termos, mostram coincidência e abrem textos destacados",async({page})=>{
  const groups=[{dimension_value:"A",frequency:0.5,total_documents:4,documents_with_term:2,count:3}];
  const dictionaries=["Cidade","País"].map((dictionary_name,i)=>({
    dictionary_name,dimension:"platform",dimension_summary:groups,total_documents:4,documents_with_term:2,
    terms:[i?"brasil":"ação","zero"],results:[{term:i?"brasil":"ação",total_count:3,by_dimension:groups},{term:"zero",total_count:0,by_dimension:[]}]
  }));
  await setup(page,{...dictionaries[0],dictionaries,shared_documents:1,analysis_type:"dictionary"},"dictionary");
  await page.route("**/api/analyses/visual-run/documents?*",r=>r.fulfill({json:{total:1,items:[
    {id:"1",text:"Uma AÇÃO.",highlights:["AÇÃO"],groups:["A"],dictionaries:["Cidade"],hit_count:1}
  ]}}));
  await expect(page.locator(".stat-card").filter({hasText:"Termos pesquisados"})).toContainText("4");
  await expect(page.locator('[data-chart-id="prevalence"]')).toContainText("ambos os dicionários");
  await page.getByLabel("Ajustar ao maior valor").check();
  await expect(page.locator(".dict-peak meter").first()).toHaveAttribute("max","0.5");
  const first=page.locator('[data-chart-id="dictionary-0"]');
  await expect(first).toContainText("Sem ocorrência: zero");
  await first.locator(".recharts-bar-rectangle path").first().click();
  await expect(page.locator(".document-card mark")).toHaveText("AÇÃO");
  await expect(page.getByRole("combobox",{name:"Dicionário",exact:true})).toHaveValue("Cidade");
  const req=page.waitForRequest(r=>r.url().includes("/documents?")&&!r.url().includes("matches"));
  await page.getByLabel("Ver todos os textos do recorte").check();
  await req;
});

test("concordância abre o documento completo e filtra a consulta",async({page})=>{
  await page.route("**/api/analyses/visual-run/occurrences?*",r=>r.fulfill({json:{total:1,items:[{document_id:"42",left:"primeira",term:"AÇÃO",right:"local"}]}}));
  await setup(page,{analysis_type:"concordance",target_term:"acao",target_terms:["acao"],categories:["racism"],window:4,total_matches:1,indexed_occurrences:true},"concordance");
  await page.route("**/api/analyses/visual-run/occurrences?*",r=>r.fulfill({json:{total:1,items:[{document_id:"42",left:"primeira",term:"AÇÃO",right:"local"}]}}));
  await page.route("**/api/analyses/visual-run/documents?*",r=>r.fulfill({json:{total:1,items:[{id:"42",text:"Documento completo",platform:"Reddit",layer2:["racism"]}]}}));
  const req=page.waitForRequest(r=>r.url().includes("category=racism"));
  await page.getByLabel("Tipo de preconceito").selectOption("racism");
  expect((await req).url()).not.toMatch(/[?&](start|end)=/);
  await page.getByRole("button",{name:"Abrir texto de AÇÃO"}).click();
  await expect(page.getByRole("dialog")).toContainText("Documento completo");
  await expect(page.getByRole("dialog")).toContainText("Racismo");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("tópicos permitem leitura, interpretação e revisão antes da fusão",async({page})=>{
  const topics=[0,1].map(id=>({id,count:2,proportion:.5,terms:[{term:"cidade",weight:.7}],frequent_terms:[{term:"cidade",count:3}],distinct_terms:[{term:"voto",count:1,weight:.15}]}));
  await setup(page,{topics,snapshot:{id:"s"},topic_crossings:{platform:[{value:"A",topic_id:0,count:2},{value:"A",topic_id:1,count:2}]},
    topic_diagnostics:{regular_topics:2,outlier_fraction:.4,outlier_documents:2,overlap_candidates:[{left:0,right:1,jaccard:1,shared_terms:["cidade"]}]}},"bertopic");
  await expect(page.locator(".topic-warning")).toBeVisible();
  await expect(page.locator('[data-chart-id="topic-platform"] tbody tr').first()).toContainText("50,0%");
  page.once("dialog",dialog=>dialog.dismiss());
  await page.getByText("Fundir estes dois").click();
  await page.route("**/api/analyses/visual-run/topics/1/documents?*",r=>r.fulfill({json:{total:1,items:[{id:"a",topic_score:.7,text:"Teste"}]}}));
  await page.locator(".topic-review-grid button").nth(1).click();
  await expect(page.getByLabel("Nome do tópico")).toBeVisible();
  await page.getByLabel("Ordem das palavras").selectOption("distinct");
  await expect(page.locator(".word-weight")).toContainText("voto");
  await expect(page.locator(".document-card")).toContainText("0,7");
  await page.getByLabel("Marcar para leitura qualitativa").check();
  await page.getByLabel("Nome do tópico").fill("Eleições");
  await page.getByLabel("Minha interpretação").fill("Discussão sobre o voto");
  const req=page.waitForRequest(r=>r.url().endsWith("/topics/1/validation"));
  await page.getByRole("button",{name:"Salvar interpretação"}).click();
  expect((await req).postDataJSON().human_label).toBe("Eleições");
});

test("CSV inclui todas as páginas da distribuição",async({page})=>{
  const platform=Object.fromEntries(Array.from({length:42},(_,i)=>["canal-"+i,42-i]));
  await setup(page,{analysis_type:"descriptive",counts:{platform}});
  const panel=page.locator("[data-chart-id]").filter({hasText:"canal-0"}).first();
  const file=page.waitForEvent("download");
  await panel.getByText("CSV (tabela completa)").click();
  const csv=await readFile(await (await file).path(),"utf8");
  expect(csv).toContain("canal-41");
  expect(csv.match(/canal-/g)).toHaveLength(42);
});

test("legenda, escala diária e exclusão de sem tópico",async({page})=>{
  const topics=[{id:-1,count:4573},{id:0,count:4626,topic_name:"Debate eleitoral"}];
  const group=(value:string)=>topics.map(t=>({topic_id:t.id,value,count:t.count}));
  await setup(page,{topics,topic_crossings:{platform:group("A"),day:group("2026-10-01"),layer2:group("racism")}},"bertopic");
  await expect(page.locator(".topic-review-grid button").first()).toContainText("4.626");
  await expect(page.locator(".topic-key")).toHaveCount(2);
  await expect(page.locator(".topic-key").first()).toContainText("Leitura de teste");
  await page.getByLabel(/Ocultar “Sem tópico”/).check();
  await expect(page.locator(".topic-key").first()).not.toContainText("Sem tópico");
  await page.getByLabel("Unidade por dia").selectOption("percent");
  await expect(page.locator('[data-chart-id="topic-day"] .recharts-wrapper > svg')).toContainText("Percentual");
  await expect(page.locator('[data-chart-id="topic-day"] tbody')).toContainText("100,0%");
});

test("expressão mostra formas e gráficos do recorte",async({page})=>{
  await setup(page,{analysis_type:"concordance",target_term:"pobre de direita",window:4,total_matches:3,documents_with_target:2,
    occurrence_summary:{forms:{"pobre de direita":2,"pobres de direita":1},day:{"2026-10-01":3},platform:{A:3},layer2:{racism:2}}},"concordance");
  await expect(page.getByText(/3 ocorrências em 2 textos · janela/)).toBeVisible();
  await expect(page.getByText(/pobres de direita: 1/)).toBeVisible();
  await expect(page.locator('[data-chart-id^="occ-"]')).toHaveCount(3);
});

test("formas originais no gráfico de frequência e na nuvem",async({page})=>{
  await setup(page,{analysis_type:"lexical",terms:[{term:"direito",frequency:3,forms:{direito:1,direita:1,direitos:1}}]},"lexical");
  await expect(page.locator("svg title").filter({hasText:"direita (1)"})).toHaveCount(2);
});
