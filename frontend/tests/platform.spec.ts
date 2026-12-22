import { test, expect } from "@playwright/test";
const user = {
  id: "test-user",
  name: "Pesquisadora de teste",
  email: "fixture@example.invalid",
  role: "RESEARCHER",
  is_active: true,
};
// Fixtures exist only in intercepted test requests; never seed production.
async function authenticated(page: any, admin = false) {
  await page.route("**/api/**", async (route: any) => {
    const path = new URL(route.request().url()).pathname;
    let body: any = [];
    if (path === "/api/auth/me")
      body = { ...user, role: admin ? "ADMIN" : "RESEARCHER" };
    if (path === "/api/dashboard") body = { analyses: 0, statuses: {} };
    if (path === "/api/datasets")
      body = [
        {
          id: "test-dataset",
          display_name: "Dataset exclusivo de teste",
          is_active: true,
        },
        {
          id: "election-dataset",
          display_name: "Eleições 2026",
          is_active: true,
        },
      ];
    if (path.endsWith("/metadata"))
      body = {
        fields: ["id", "text", "platform", "created_at", "layer1", "layer2"],
        values: {
          platform: ["Plataforma de teste"],
          layer1: [true, false],
          layer2: ["racism", "sexism", "political"],
        },
        study_periods:[{id:'eleitoral_2026',label:'Período eleitoral de 2026',start_date:'2026-09-30',end_date:'2026-10-31'}],
        default_filters:path.includes('election-dataset')?{start_date:'2026-09-30',end_date:'2026-10-31'}:{},
        capabilities: {
          descriptive: { available: true },
          network: { available: false, reason: "Relações indisponíveis" },
        },
      };
    if (path === "/api/corpus/preview")
      body = {
        total: 2,
        items: [
          { id: "test-document", text: "Texto artificial exclusivo do teste" },
        ],
      };
    if (path === "/api/corpus/units")
      body = {
        items: [
          { id: "unit-a", label: "Referência A", text: "Texto artificial A" },
          { id: "unit-b", label: "Referência B", text: "Texto artificial B" },
          { id: "unit-c", label: "Referência C", text: "Texto artificial C" },
        ],
        has_more: false,
      };
    if (path === "/api/analyses" && route.request().method() === "POST")
      body = { id: "test-run" };
    if (path === "/api/analyses/test-run")
      body = {
        id: "test-run",
        name: "Análise de teste",
        analysis_type: "descriptive",
        status: "completed",
        document_count: 2,
      };
    if (path === "/api/analyses/test-run/results")
      body = { counts: { platform: { teste: 2 } } };
    if (path === "/api/admin/users") body = [{ ...user, role: "RESEARCHER" }];
    await route.fulfill({ json: body });
  });
}
for (const width of [1440, 390]) {
  test(`CSV largo mantém amostra e seletores no painel a ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 940 });
    await authenticated(page);
    const columns = ["id", "texto", "plataforma", "data_publicacao", "classificacao",
      ...Array.from({ length: 25 }, (_, i) => `resultado_modelo_${i}`), "campo_" + "longo_".repeat(14)];
    const rows = Array.from({ length: 2000 }, (_, i) => [
      String(i + 1), "Texto sintético sobre a pesquisa e os resultados da análise. ".repeat(10),
      "exemplo", "2026-10-01", "categoria", ...columns.slice(5).map(() => "0.78"),
    ]);
    const file = Buffer.from([columns, ...rows].map(row => row.join(",")).join("\n"));
    let imported: Buffer | null = null;
    let mapping;
    await page.route("**/api/datasets/csv?*", async route => {
      const request = route.request();
      expect(new URL(request.url()).searchParams.get("separator")).toBe("comma");
      const header = request.headers()["x-csv-mapping"];
      if (header) {
        imported = request.postDataBuffer();
        mapping = JSON.parse(header);
        return route.fulfill({ json: { dataset: { id: "csv-test", display_name: "CSV de teste" } } });
      }
      const [names, ...records] = request.postData()!.split("\n", 4);
      return route.fulfill({ json: { columns: names.split(","),
        samples: records.map(row => row.split(",").map(cell => cell.slice(0, 160))) } });
    });
    await page.goto("/analyses/new");
    await page.getByRole("button", { name: "Anexar CSV" }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: "amostra_bert_2000_modelo.csv", mimeType: "text/csv", buffer: file,
    });
    await page.getByRole("button", { name: "Ler colunas" }).click();
    const controls = page.locator(".csv-group select");
    await expect(controls).toHaveCount(13);
    for (const [name, count] of [["Conteúdo e metadados", 5], ["Classificação", 6], ["Interações", 2]] as const) {
      await expect(page.getByRole("group", { name, exact: true }).getByRole("combobox")).toHaveCount(count);
    }
    await expect(page.getByLabel("Classificação (Camada 1)", { exact: true })).toHaveAccessibleDescription(/modelo/);
    const human = page.getByLabel("Rótulo humano (Camada 1)", { exact: true });
    await expect(human).toHaveAccessibleDescription(/referência/);
    await human.selectOption("4");
    await expect(page.getByText(/use três colunas distintas/)).toBeVisible();
    await human.selectOption("");
    const bounds = () => controls.evaluateAll(items => items.map(el => {
      const { left, right } = el.getBoundingClientRect();
      return [left, right];
    }));
    const closed = await bounds();
    await page.getByText("Ver amostra do arquivo").click();
    const preview = page.getByRole("region", { name: "Amostra do CSV" });
    await expect(preview.locator("tbody tr")).toHaveCount(3);
    if (process.env.CSV_SCREENSHOT) {
      await page.locator(".csv-source").evaluate(el => el.scrollIntoView());
      await page.screenshot({ path: `../artifacts/csv/${process.env.CSV_SCREENSHOT}-${width}.png` });
      await page.locator(".csv-source").screenshot({ path: `../artifacts/csv/${process.env.CSV_SCREENSHOT}-campos-${width}.png` });
    }
    expect(await bounds()).toEqual(closed);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await preview.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
    const textCell = preview.locator("tbody tr").first().locator("td").nth(1);
    expect((await textCell.boundingBox())!.width).toBeGreaterThan(240);
    const compactHeight = (await textCell.boundingBox())!.height;
    expect(compactHeight).toBeLessThan(90);
    await page.getByRole("button", { name: "Expandir textos da amostra" }).click();
    await expect(textCell).toHaveText(rows[0][1].slice(0, 160));
    expect((await textCell.boundingBox())!.height).toBeGreaterThan(compactHeight);
    expect((await preview.boundingBox())!.height).toBeLessThanOrEqual(256);
    await preview.scrollIntoViewIfNeeded();
    await preview.evaluate(el => { el.scrollLeft = el.scrollWidth; });
    await expect(preview.locator("th").last()).toBeInViewport();
    await page.getByRole("button", { name: "Compactar amostra" }).click();
    expect(await bounds()).toEqual(closed);
    for (const select of await controls.all()) {
      await expect(select).toHaveAccessibleName(/\S/);
      await expect(select).toHaveAccessibleDescription(/\S/);
      await expect(select).toHaveValue("");
      await expect(select.locator("option")).toHaveCount(columns.length + 1);
    }
    await controls.first().selectOption({ label: "texto" });
    await controls.nth(2).selectOption({ label: "plataforma" });
    await controls.last().selectOption("30");
    await expect(page.getByRole("button", { name: "Importar e usar na análise" })).toBeDisabled();
    await controls.last().selectOption("");
    await page.getByRole("button", { name: "Importar e usar na análise" }).click();
    await expect(page.getByLabel("Dataset", { exact: true })).toHaveValue("csv-test");
    expect(mapping).toEqual({ text: 1, platform: 2 });
    expect(imported !== null && file.equals(imported)).toBe(true);
    await page.getByRole("button", { name: "Próximo", exact: true }).click();
    await expect(page.getByRole("button", { name: /Rede de interação social/ })).toBeVisible();
  });
}

test("login mostra erro e não autentica sem sessão", async ({ page }) => {
  await page.route("**/api/**", (r) =>
    r.fulfill({ status: 401, json: { detail: "E-mail ou senha inválidos." } }),
  );
  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: "Bem-vindo ao Radar" }),
  ).toBeVisible();
  await page.getByLabel("E-mail institucional").fill("fixture@example.invalid");
  await page.getByLabel("Senha", { exact: true }).fill("invalid-fixture");
  await page.getByRole("button", { name: "Entrar na plataforma" }).click();
  await expect(page.getByRole("status")).toContainText(
    "E-mail ou senha inválidos.",
  );
  await page.screenshot({ path: "test-results/login.png", fullPage: true });
});
test("pesquisador define corpus e executa análise", async ({ page }) => {
  await authenticated(page);
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "Olá, Pesquisadora!" }),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/dashboard.png", fullPage: true });
  await page
    .getByRole("link", { name: "Nova análise", exact: true })
    .first()
    .click();
  await page
    .getByLabel("Dataset", { exact: true })
    .selectOption("test-dataset");
  await page.getByLabel("Data inicial").fill("2026-01-01");
  await page
    .getByText("3. Filtros opcionais · plataformas, categorias e palavras", {
      exact: true,
    })
    .click();
  await page.getByRole("checkbox",{name:"Não ódio",exact:true}).check();
  await page.getByRole("checkbox", { name: "Racismo", exact: true }).check();
  await page.getByRole("checkbox", { name: "Sexismo", exact: true }).check();
  const req = page.waitForRequest((r) =>
    r.url().endsWith("/api/corpus/preview"),
  );
  await page.getByRole("button", { name: "Atualizar prévia" }).click();
  expect((await req).postDataJSON().filters).toEqual({
    start_date: "2026-01-01",
    layer1: [false],
    layer2: ["racism", "sexism"],
  });
  await expect(page.getByText("2 documentos encontrados")).toBeVisible();
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Análise de sentimento/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Extração de entidades/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Rede de interação social/ }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByLabel("Nome da análise").fill("Análise de teste");
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await expect(
    page.getByText("Revise sua análise", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Editar recorte", exact: true })
    .click();
  await expect(page.getByLabel("Data inicial")).toHaveValue("2026-01-01");
  await expect(
    page.getByRole("checkbox", { name: "Sexismo", exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("heading", { name: "Defina seu corpus" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await expect(page.getByLabel("Nome da análise")).toHaveValue(
    "Análise de teste",
  );
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByRole("button", { name: "Executar análise" }).click();
  await expect(
    page.getByRole("heading", { name: "Análise de teste" }),
  ).toBeVisible();
});
test('atalho eleitoral aplica as duas datas inclusivas ao recorte',async({page})=>{
  await authenticated(page);
  await page.goto('/analyses/new');
  await page.getByLabel('Dataset',{exact:true}).selectOption('test-dataset');
  await page.getByRole('button',{name:'Usar Período eleitoral de 2026: 30/09/2026 a 31/10/2026'}).click();
  await expect(page.getByLabel('Data inicial')).toHaveValue('2026-09-30');
  await expect(page.getByLabel('Data final')).toHaveValue('2026-10-31');
  const request=page.waitForRequest(r=>r.url().endsWith('/api/corpus/preview'));
  await page.getByRole('button',{name:'Atualizar prévia'}).click();
  expect((await request).postDataJSON().filters).toMatchObject({start_date:'2026-09-30',end_date:'2026-10-31'});
});
test('base eleitoral aparece e aplica o recorte por padrão',async({page})=>{
  await authenticated(page);
  await page.goto('/analyses/new');
  await expect(page.getByRole('option',{name:'Eleições 2026'})).toBeAttached();
  await page.getByLabel('Dataset',{exact:true}).selectOption('election-dataset');
  await expect(page.getByLabel('Data inicial')).toHaveValue('2026-09-30');
  await expect(page.getByLabel('Data final')).toHaveValue('2026-10-31');
  const request=page.waitForRequest(r=>r.url().endsWith('/api/corpus/preview'));
  await page.getByRole('button',{name:'Atualizar prévia'}).click();
  expect((await request).postDataJSON()).toMatchObject({dataset_id:'election-dataset',filters:{start_date:'2026-09-30',end_date:'2026-10-31'}});
});
test('Wordscores aceita grupos filtrados e mostra ajuda contextual',async({page})=>{
  await authenticated(page);
  await page.goto('/analyses/new');
  await page.getByLabel('Dataset',{exact:true}).selectOption('test-dataset');
  await page.getByRole('button',{name:'Atualizar prévia'}).click();
  await expect(page.getByText('2 documentos encontrados')).toBeVisible();
  await page.getByRole('button',{name:'Próximo',exact:true}).click();
  await page.getByRole('button',{name:/Posicionamento de textos/}).click();
  await page.getByRole('button',{name:'Próximo',exact:true}).click();
  const summary=page.getByRole('complementary',{name:'Resumo do recorte e ajuda dos parâmetros'});
  await expect(summary).toContainText('2 no recorte');
  await page.getByLabel('Nome da análise').focus();
  await expect(summary).toContainText('Identifica a análise na lista');
  await page.getByLabel('Plataforma do grupo').selectOption('Plataforma de teste');
  await page.getByLabel('Posição do grupo').fill('-1');
  await page.getByRole('button',{name:'Adicionar grupo'}).click();
  await page.getByLabel('Categoria do grupo').selectOption('racism');
  await page.getByLabel('Posição do grupo').fill('1');
  await page.getByRole('button',{name:'Adicionar grupo'}).click();
  await expect(summary).toContainText('2 grupos de referência');
  await page.screenshot({path:'test-results/wordscores-groups.png',fullPage:true});
  await page.getByRole('button',{name:'Próximo',exact:true}).click();
  const request=page.waitForRequest(r=>r.url().endsWith('/api/analyses')&&r.method()==='POST');
  await page.getByRole('button',{name:'Executar análise'}).click();
  const sent=(await request).postDataJSON();
  expect(sent.parameters.reference_groups).toHaveLength(2);
  expect(sent.parameters.reference_groups[0]).toMatchObject({platform:'Plataforma de teste',position:-1});
  expect(sent.parameters.reference_groups[1]).toMatchObject({layer2:'racism',position:1});
});
test("Camada 2 permite remover filtros e escolher todos os tipos", async ({
  page,
}) => {
  await authenticated(page);
  await page.goto("/analyses/new");
  await page
    .getByLabel("Dataset", { exact: true })
    .selectOption("test-dataset");
  await page
    .getByText("3. Filtros opcionais · plataformas, categorias e palavras", {
      exact: true,
    })
    .click();
  await page.getByRole("checkbox", { name: "Racismo", exact: true }).check();
  await page.getByRole("checkbox", { name: "Ódio político", exact: true }).check();
  await page.getByRole("checkbox", { name: "Racismo", exact: true }).uncheck();
  await expect(
    page.getByRole("checkbox", { name: "Ódio político", exact: true }),
  ).toBeChecked();
  await page
    .getByRole("group",{name:"Camada 2 · Categoria"}).getByRole("button", { name: "Limpar", exact: true })
    .click();
  await expect(
    page.getByRole("checkbox", { name: "Ódio político", exact: true }),
  ).not.toBeChecked();
  const req = page.waitForRequest((r) =>
    r.url().endsWith("/api/corpus/preview"),
  );
  await page.getByRole("button", { name: "Atualizar prévia" }).click();
  expect((await req).postDataJSON().filters).toEqual({});
});
test('Camada 2 pode excluir textos com categorias adicionais',async({page})=>{
  await authenticated(page);
  await page.goto('/analyses/new');
  await page.getByLabel('Dataset',{exact:true}).selectOption('test-dataset');
  await page.getByText('3. Filtros opcionais · plataformas, categorias e palavras',{exact:true}).click();
  await page.getByRole('checkbox',{name:'Racismo',exact:true}).check();
  await page.getByRole('checkbox',{name:'Somente textos sem outros tipos de preconceito'}).check();
  const request=page.waitForRequest(r=>r.url().endsWith('/api/corpus/preview'));
  await page.getByRole('button',{name:'Atualizar prévia'}).click();
  expect((await request).postDataJSON().filters).toMatchObject({layer2:['racism'],layer2_exclusive:true});
  await page.getByRole('checkbox',{name:'Racismo',exact:true}).uncheck();
  await expect(page.getByRole('checkbox',{name:'Somente textos sem outros tipos de preconceito'})).toHaveCount(0);
});
test("área administrativa é negada ao pesquisador", async ({ page }) => {
  await authenticated(page);
  await page.goto("/admin/users");
  await expect(page.getByRole("heading", { name: "Acesso restrito a administradores" })).toBeVisible();
});
test("administrador vê gestão de usuários e formulário", async ({ page }) => {
  await authenticated(page, true);
  await page.goto("/admin/users");
  await page.getByRole("button", { name: "Novo usuário" }).click();
  await expect(page.getByLabel("Senha inicial")).toHaveAttribute(
    "minlength",
    "12",
  );
  await expect(
    page.getByRole("button", { name: "Criar usuário" }),
  ).toBeVisible();
});

test("Wordscores recebe referências visuais e stopwords sem JSON", async ({
  page,
}) => {
  await authenticated(page);
  await page.goto("/analyses/new");
  await page
    .getByLabel("Dataset", { exact: true })
    .selectOption("test-dataset");
  await page.getByRole("button", { name: "Atualizar prévia" }).click();
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByRole("button", { name: /Posicionamento de textos/ }).click();
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Próximo", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button",{name:"Selecionar ID unit-a",exact:true}).click();
  await page.getByLabel("Posição da referência").fill("-1");
  await page.getByRole("button", { name: "Adicionar referência" }).click();
  await page.getByRole("button",{name:"Selecionar ID unit-b",exact:true}).click();
  await page.getByLabel("Posição da referência").fill("1");
  await page.getByRole("button", { name: "Adicionar referência" }).click();
  await page.locator("summary").filter({hasText:"Palavras ignoradas"}).click();
  await page.getByLabel("Adicionar palavras").fill("palavraexcluida");
  await page.getByRole("button", { name: "Adicionar", exact: true }).click();
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  const req = page.waitForRequest(
    (r) => r.url().endsWith("/api/analyses") && r.method() === "POST",
  );
  await page.getByRole("button", { name: "Executar análise" }).click();
  const payload = (await req).postDataJSON();
  expect(payload.parameters.references).toEqual({ "unit-a": -1, "unit-b": 1 });
  expect(payload.stopwords).toContain("palavraexcluida");
  expect(payload.parameters.unit_identity).toBe("platform_author");
});

test("Wordfish escolhe orientação sem escrever identificadores", async ({
  page,
}) => {
  await authenticated(page);
  await page.goto("/analyses/new");
  await page
    .getByLabel("Dataset", { exact: true })
    .selectOption("test-dataset");
  await page.getByRole("button", { name: "Atualizar prévia" }).click();
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByRole("button", { name: /Posicionamento de textos/ }).click();
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByLabel("Método de posicionamento").selectOption("wordfish");
  await expect(page.getByRole("button",{name:"Próximo",exact:true})).toBeEnabled();
  await page.getByRole("button",{name:"Selecionar ID unit-a",exact:true}).click();
  await expect(page.getByRole("button",{name:"Selecionado ID unit-a",exact:true})).toHaveAttribute("aria-pressed","true");
  await page.getByLabel("Polo a selecionar").selectOption("1");
  await expect(page.getByRole("button",{name:"No outro polo ID unit-a",exact:true})).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Próximo", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button",{name:"Selecionar ID unit-b",exact:true}).click();
  await expect(
    page.getByRole("button", { name: "Próximo", exact: true }),
  ).toBeEnabled();
});

test("textos de tópico têm paginação independente do corpus", async ({
  page,
}) => {
  await authenticated(page);
  await page.route("**/api/analyses/topic-run**", async (route) => {
    const url = new URL(route.request().url());
    let body: any = {
      id: "topic-run",
      name: "Validação de teste",
      analysis_type: "lda",
      status: "completed",
      document_count: 21,
      validations: [],
    };
    if (url.pathname.endsWith("/results"))
      body = {
        topics: [{ id: 0, count: 21, terms: [{ term: "teste", weight: 1 }] }],
      };
    else if (url.pathname.includes("/topics/0/documents"))
      body = {
        total: 21,
        items: [
          {
            id:
              url.searchParams.get("page") === "2"
                ? "topic-second"
                : "topic-first",
            text:
              url.searchParams.get("page") === "2"
                ? "Texto da segunda página"
                : "Texto da primeira página",
          },
        ],
      };
    else if (url.pathname.endsWith("/documents"))
      body = {
        total: 21,
        items: [{ id: "corpus", text: "Texto geral do corpus" }],
      };
    await route.fulfill({ json: body });
  });
  await page.goto("/analyses/topic-run");
  await page.getByRole("button", { name: "Tópicos", exact: true }).click();
  await page.getByRole("button", { name: /^Tópico 1\b/ }).press("Enter");
  await expect(page.getByRole("heading", { name: "Tópico 1 · teste", exact: true })).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: "documentos atribuídos a este tópico" })).toBeVisible();
  await expect(
    page.getByText("Texto da primeira página", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Próxima", exact: true }).click();
  await expect(
    page.getByText("Texto da segunda página", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Textos", exact: true }).click();
  await expect(
    page.getByText("Texto geral do corpus", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Validação", exact: true }).click();
  await expect(
    page.getByText("Texto da segunda página", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Texto geral do corpus", { exact: true }),
  ).toHaveCount(0);
});

test("busca por método, filtro de status e recuperação de busca vazia", async ({
  page,
}) => {
  await authenticated(page);
  await page.route("**/api/analyses?*", (r) => {
    const p = new URL(r.request().url()).searchParams;
    let items = [
      {
        id: "one",
        name: "Pesquisa A",
        analysis_type: "network",
        status: "completed",
      },
      {
        id: "two",
        name: "Pesquisa B",
        analysis_type: "descriptive",
        status: "failed",
      },
    ];
    if (p.get("search") === "rede")
      items = items.filter((i) => i.analysis_type === "network");
    if (p.get("status"))
      items = items.filter((i) => i.status === p.get("status"));
    return r.fulfill({ json: { items, total: items.length } });
  });
  await page.goto("/analyses");
  await page.getByLabel("Buscar em todas as análises").fill("rede");
  await expect(page.getByRole("link", { name: /Pesquisa A/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Pesquisa B/ })).toHaveCount(0);
  await page
    .getByLabel("Filtrar por status", { exact: true })
    .selectOption("failed");
  await expect(
    page.getByText("Nenhuma análise corresponde aos filtros"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Limpar busca e filtros" }).click();
  await expect(page.getByRole("link", { name: /Pesquisa B/ })).toBeVisible();
  await page.getByRole("checkbox",{name:"Comparar Pesquisa A",exact:true}).check();
  await page.getByRole("checkbox",{name:"Comparar Pesquisa B",exact:true}).check();
  await expect(page.getByRole("link",{name:"Comparar selecionadas"})).toHaveAttribute("href","/compare?ids=one,two");
});

test("rascunho recupera filtros e nome sem reutilizar prévia antiga", async ({
  page,
}) => {
  await authenticated(page);
  await page.goto("/analyses/new");
  await page
    .getByLabel("Dataset", { exact: true })
    .selectOption("test-dataset");
  await page.getByLabel("Data inicial").fill("2026-03-01");
  await page
    .getByText("3. Filtros opcionais · plataformas, categorias e palavras", {
      exact: true,
    })
    .click();
  await page.getByRole("checkbox", { name: "Racismo", exact: true }).check();
  await page.getByRole("button", { name: "Atualizar prévia" }).click();
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByLabel("Nome da análise").fill("Rascunho recuperável");
  await page.reload();
  await page.getByRole("button", { name: "Retomar rascunho" }).click();
  await expect(page.getByLabel("Data inicial")).toHaveValue("2026-03-01");
  await expect(
    page.getByRole("checkbox", { name: "Racismo", exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("button", { name: "Próximo", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Atualizar prévia" }).click();
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await expect(page.getByLabel("Nome da análise")).toHaveValue(
    "Rascunho recuperável",
  );
  await page.getByRole("button", { name: "Descartar rascunho" }).click();
  await expect(page.getByLabel("Dataset", { exact: true })).toHaveValue("");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Retomar rascunho" }),
  ).toHaveCount(0);
});

test("nome sugerido é editável e enviado quando nome fica vazio", async ({
  page,
}) => {
  await authenticated(page);
  await page.goto("/analyses/new");
  await page
    .getByLabel("Dataset", { exact: true })
    .selectOption("test-dataset");
  await page.getByRole("button", { name: "Atualizar prévia" }).click();
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByRole("button", { name: "Usar nome sugerido" }).click();
  await expect(page.getByLabel("Nome da análise")).toHaveValue(
    /Análise descritiva/,
  );
  await page.getByLabel("Nome da análise").fill("");
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  const req = page.waitForRequest(
    (r) => r.url().endsWith("/api/analyses") && r.method() === "POST",
  );
  await page.getByRole("button", { name: "Executar análise" }).click();
  expect((await req).postDataJSON().name).toContain("Análise descritiva");
  await expect(page).toHaveURL(/\/analyses\/test-run$/);
  expect(
    await page.evaluate(() => localStorage.getItem("radar:draft:v1:test-user")),
  ).toBeNull();
});

test("início atualizado e navegação móvel com fechamento por Escape", async ({
  page,
}) => {
  await authenticated(page);
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "Suas bases de dados" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "O que você quer investigar?" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/dashboard-redesign-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", { name: "Abrir menu", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Abrir menu", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Base de dados", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Abrir menu", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/dashboard-redesign-mobile.png",
    fullPage: true,
  });
});

test("prévia atrasada não substitui o corpus escolhido por último", async ({page}) => {
  await authenticated(page);
  let liberar!:()=>void;
  const bloqueio=new Promise<void>(resolve=>{liberar=resolve;});
  await page.route("**/api/corpus/preview",async route=>{
    const id=route.request().postDataJSON().dataset_id;
    if(id==="test-dataset") await bloqueio;
    await route.fulfill({json:{total:id==="test-dataset"?15:1,items:[{text:id}]}});
  });
  await page.goto("/analyses/new");
  const pendente=page.waitForRequest(r=>r.url().endsWith("/corpus/preview") && r.postDataJSON().dataset_id==="test-dataset");
  await page.getByLabel("Dataset",{exact:true}).selectOption("test-dataset");
  await pendente;
  await page.getByLabel("Dataset",{exact:true}).selectOption("election-dataset");
  await expect(page.getByRole("cell",{name:"election-dataset"})).toBeVisible();
  const antiga=page.waitForResponse(r=>r.url().endsWith("/corpus/preview") && r.request().postDataJSON().dataset_id==="test-dataset");
  liberar();await antiga;
  await expect(page.getByRole("cell",{name:"election-dataset"})).toBeVisible();
  await expect(page.getByText("15 documentos encontrados")).toHaveCount(0);
});

test("dicionários preservam quebras de linha, distinguem grupos e deduplicam termos", async ({page})=>{
  await authenticated(page);
  await page.goto("/analyses/new?method=dictionary");
  await page.getByLabel("Dataset",{exact:true}).selectOption("test-dataset");
  const next=page.getByRole("button",{name:"Próximo",exact:true});
  await next.click();await next.click();
  const first=page.getByLabel("Termos do dicionário").first();
  await first.fill("pobre");
  await first.press("End");await first.press("Enter");
  await expect(first).toHaveValue("pobre\n");
  await first.fill("pobre\nclasse social;pobre");
  await page.getByRole("button",{name:"Adicionar dicionário"}).click();
  await page.getByLabel("Termos do dicionário").nth(1).fill("racismo, RACISMO");
  await next.click();
  const sent=page.waitForRequest(r=>r.url().endsWith("/api/analyses") && r.method()==="POST");
  await page.getByRole("button",{name:"Executar análise"}).click();
  expect((await sent).postDataJSON().parameters.dictionaries.map((d:any)=>d.terms)).toEqual([["pobre","classe social"],["racismo"]]);
});

test("reconfigurar restaura parâmetros e usa o corpus preservado",async({page})=>{
  await authenticated(page);
  await page.route("**/api/analyses/preservado",r=>r.fulfill({json:{
    id:"preservado", dataset_id:"test-dataset", analysis_type:"lexical", status:"completed",
    execution:{snapshot_id:"snap"},filters:{layer2:["racism"]},
    parameters:{min_frequency:7, max_terms:25, window:4,stopwords:["de"]}
  }}));
  await page.route("**/api/analyses/preservado/documents?*",r=>r.fulfill({json:{total:12,items:[{id:"f",text:"Amostra preservada"}]}}));
  await page.goto("/analyses/new?reconfigure=preservado&ignore=exemplo");
  await expect(page.getByLabel("Frequência mínima")).toHaveValue("7");
  await page.getByRole("button",{name:"Próximo",exact:true}).click();
  const req=page.waitForRequest(r=>r.url().endsWith("/api/analyses")&&r.method()==="POST");
  await page.getByRole("button",{name:"Executar análise"}).click();
  const sent=(await req).postDataJSON();
  expect(sent.source_analysis_id).toBe("preservado");
  expect(sent.filters.layer2).toEqual(["racism"]);
  expect(sent.stopwords).toEqual(["de","exemplo"]);
});

test("cliques repetidos enviam uma análise e é possível tentar outra vez após erro", async ({page}) => {
  await authenticated(page);
  let submissions = 0;
  await page.route("**/api/analyses", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    const attempt = ++submissions;
    await route.fulfill(attempt === 1
      ? {status: 503, json: {detail: "Fila temporariamente indisponível"}}
      : {status: 201, json: {id: "test-run"}});
  });
  await page.goto("/analyses/new");
  await page.getByLabel("Dataset", {exact:true}).selectOption("test-dataset");
  await page.getByRole("button", {name:"Atualizar prévia"}).click();
  for (let step = 0; step < 3; step++) {
    await page.getByRole("button", {name:"Próximo",exact:true}).click();
  }
  const execute = page.getByRole("button", {name:"Executar análise"});
  await execute.evaluate(button => {
    (button as HTMLButtonElement).click();
    (button as HTMLButtonElement).click();
  });
  await expect(page.getByText("Fila temporariamente indisponível")).toBeVisible();
  expect(submissions).toBe(1);
  await execute.click();
  await expect(page).toHaveURL(/\/analyses\/test-run$/);
  expect(submissions).toBe(2);
});

test("importa dicionário TXT e seleciona coluna do CSV sem perder a lista",async({page})=>{
  await authenticated(page);
  await page.goto("/analyses/new?method=dictionary");
  await page.getByLabel("Dataset",{exact:true}).selectOption("test-dataset");
  const next=page.getByRole("button",{name:"Próximo",exact:true});
  await next.click();await next.click();
  const file=page.getByLabel("Importar lista (TXT ou CSV)");
  await file.setInputFiles({name:"lista.txt",mimeType:"text/plain",buffer:Buffer.from("ação\ncidade")});
  await page.getByText("Adicionar à lista sem duplicar").click();
  await file.setInputFiles({name:"lista.csv",mimeType:"text/csv",buffer:Buffer.from('id;termo\r\n1;"classe social"\r\n2;Cidade')});
  await expect(page.getByLabel("Coluna de termos")).toHaveValue("1");
  await page.getByText("Adicionar à lista sem duplicar").click();
  await expect(page.getByLabel("Termos do dicionário")).toHaveValue("ação\ncidade\nclasse social");
});

for(const method of ["lexical","concordance","bertopic"]){
  test("parâmetros acessíveis de "+method,async({page})=>{
    await authenticated(page);
    await page.goto("/analyses/new?method="+method);
    await page.getByLabel("Dataset",{exact:true}).selectOption("test-dataset");
    const next=page.getByRole("button",{name:"Próximo",exact:true});
    await next.click();await next.click();
    if(method==="bertopic"){
      const field=page.getByLabel("Revisão exata do modelo de embeddings");
      await expect(field).toBeHidden();
      await page.getByText("Avançado (reprodutibilidade)").click();
      await expect(field).toHaveAttribute("readonly","");
      return;
    }
    if(method==="lexical"){
      await expect(page.locator(".sample-vocabulary")).toHaveCount(0);
      await page.locator("details").filter({hasText:"Sugerir palavras do recorte"}).last().locator("summary").first().click();
      await expect(page.getByLabel("Palavras para copiar")).toBeVisible();
    }
    for(const width of [1440,390]){
      await page.setViewportSize({width,height:900});
      const checks=page.locator("label.radar-check:visible");
      expect(await checks.count()).toBeGreaterThanOrEqual(method==="lexical"?2:1);
      for(const check of await checks.all()){
        const delta=await check.evaluate(el=>{
          const a=el.getBoundingClientRect(),b=el.querySelector("input")!.getBoundingClientRect();
          return Math.abs(a.top+a.height/2-b.top-b.height/2);
        });
        expect(delta).toBeLessThan(3);
      }
    }
  });
}
