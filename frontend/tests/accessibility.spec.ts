import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const scope = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const real = process.env.RADAR_ACCESSIBILITY_URL;
const screens = [
  '/dashboard', '/analyses', '/analyses/new', '/projects', '/datasets', '/activity',
  '/documentation', '/profile', '/compare', '/admin', '/admin/analyses', '/admin/datasets',
  '/admin/users', '/admin/jobs', '/admin/audit', '/admin/system',
];

async function scan(page: Page, name: string) {
  const result = await new AxeBuilder({ page }).withTags(scope).analyze();
  const simplify = (rules: typeof result.violations) => rules.map(rule => ({
    rule: rule.id,
    nodes: rule.nodes.map(node => ({
      target: node.target,
      summary: node.failureSummary,
    })),
  }));
  return { name, violations: simplify(result.violations), needsReview: simplify(result.incomplete) };
}

async function layout(page: Page, name: string) {
  return {
    name,
    viewport: page.viewportSize()?.width,
    documentWidth: await page.locator('html').evaluate(html => html.scrollWidth),
  };
}

async function mockResearcher(page: Page) {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id:'qa',name:'Pessoa de teste',role:'RESEARCHER',is_active:true } });
    if (path.endsWith('/dashboard')) return route.fulfill({ json: { analyses:0,statuses:{} } });
    return route.fulfill({ json: [] });
  });
}

test('login e redefinição de senha atendem às regras automatizáveis A e AA', async ({ page }, testInfo) => {
  await page.route('**/api/auth/me', route => route.fulfill({ status: 401, json: { detail: 'Sessão ausente' } }));
  await page.route("**/api/access-policy",route=>route.fulfill({json:{}}));
  const checks = [];
  for (const path of ['/', '/login', '/reset-password']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('main')).toBeVisible();
    if (path === '/reset-password') await expect(page).toHaveTitle(/Redefinir senha/);
    else await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bem-vindo ao Radar');
    checks.push(await scan(page, `${path} desktop`));
    await page.setViewportSize({ width: 320, height: 850 });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    checks.push(await scan(page, `${path} 320px`));
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  await testInfo.attach('axe-publico', { body: JSON.stringify(checks, null, 2), contentType: 'application/json' });
  expect(checks.filter(check => check.violations.length)).toEqual([]);
});

test('telas de pesquisa e administração com backend real', async ({ page }, testInfo) => {
  test.skip(!real, 'Requer instância local isolada e dados sintéticos');
  test.setTimeout(240_000);
  const base = new URL(real!);
  expect(['localhost', '127.0.0.1']).toContain(base.hostname);
  await page.goto(new URL('/login', base).href);
  await page.getByLabel('E-mail institucional').fill(process.env.RADAR_ACCESSIBILITY_EMAIL || 'qa@example.invalid');
  await page.getByLabel('Senha', { exact: true }).fill(process.env.RADAR_ACCESSIBILITY_PASSWORD || 'local-fixture-password-32');
  await page.getByRole('button', { name: 'Entrar na plataforma' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const runsPath = process.env.RADAR_ACCESSIBILITY_RUNS;
  const runs = runsPath ? Object.values(JSON.parse(await readFile(runsPath, 'utf8'))) as { id: string, method: string, status: string }[] : [];
  const completed = runs.filter(run => run.status === 'completed');
  const checks: Awaited<ReturnType<typeof scan>>[] = [];
  const layouts: Awaited<ReturnType<typeof layout>>[] = [];
  async function audit(name: string) {
    const check = await scan(page, name);
    checks.push(check);
    layouts.push(await layout(page, name));
    await testInfo.attach(name, { body: JSON.stringify(check), contentType: 'application/json' });
  }
  async function go(route: string) {
    await page.goto(new URL(route, base).href);
    await expect(page.locator('main h1').first()).toBeVisible();
  }
  async function auditResponsive(name: string) {
    await audit(`${name} desktop`);
    await page.setViewportSize({ width: 320, height: 850 });
    await audit(`${name} 320px`);
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  for (const route of screens) {
    await go(route);
    await auditResponsive(route);
  }

  const seed = completed.find(run => run.method === 'descriptive');
  if (seed) {
    await go(`/studies/${seed.id}`);
    await auditResponsive('Finalização do estudo');
    await go(`/admin/analyses/${seed.id}`);
    await auditResponsive('Visualização administrativa');
    await go(`/analyses/${seed.id}`);
    await page.getByRole('button', { name: 'Textos', exact: true }).click();
    await expect(page.getByLabel('Ordenar textos')).toBeVisible();
    await expect(page.locator('.document-card').first()).toBeVisible({ timeout: 15000 });
    await auditResponsive('Textos do corpus');
    const exportButton = page.getByRole('button', { name: 'Exportar', exact: true });
    await exportButton.click();
    await auditResponsive('Painel de exportação');
    await page.keyboard.press('Escape');
    await expect(exportButton).toBeFocused();
    for (const name of ['Configuração', 'Metodologia', 'Anotações e projeto']) {
      const toggle = page.getByRole('button', { name, exact: true });
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
      await auditResponsive(name);
    }
  }
  for (const run of completed.filter((run, index) => completed.findIndex(other => other.method === run.method) === index)) {
    await go(`/analyses/${run.id}`);
    await expect(page.getByRole('button', { name: 'Exportar', exact: true })).toBeVisible();
    await auditResponsive(`Resultados ${run.method}`);
    if (run.method === 'lda') {
      for (const name of ['Tópicos', 'Validação']) {
        await page.getByRole('button', { name, exact: true }).click();
        await auditResponsive(name);
      }
    }
  }
  await go('/analyses/new');
  await expect(page.locator('.wizard-panel')).toHaveAttribute('aria-busy', 'false');
  const savedDraft = page.getByRole('heading', { name: 'Continuar uma análise não enviada?' });
  if (await savedDraft.isVisible()) {
    await auditResponsive('Restauração de rascunho');
    await page.getByRole('button', { name: 'Descartar rascunho', exact: true }).click();
  }
  await page.getByLabel('Dataset', { exact: true }).selectOption('qa-aa-volume');
  await page.getByRole('button', { name: 'Atualizar prévia' }).click({ timeout:10000 });
  await auditResponsive('Etapa 1 com recorte e prévia');
  for (const stage of [2, 3, 4]) {
    const next = page.getByRole('button', { name: 'Próximo', exact: true });
    await expect(next).toBeEnabled({ timeout: 10000 });
    await next.click();
    await auditResponsive(`Etapa ${stage}`);
  }
  await page.setViewportSize({ width: 320, height: 850 });
  await page.addStyleTag({ content: 'main * { line-height:1.5 !important; letter-spacing:.12em !important; word-spacing:.16em !important } main p { margin-bottom:2em !important }' });
  const execute = page.getByRole('button', { name: 'Executar análise' });
  await execute.scrollIntoViewIfNeeded();
  await expect(execute).toBeInViewport();
  await audit('Revisão a 320px com espaçamento de texto aumentado');
  await testInfo.attach('axe-rotas', { body: JSON.stringify(checks, null, 2), contentType: 'application/json' });
  await testInfo.attach('larguras', { body: JSON.stringify(layouts, null, 2), contentType: 'application/json' });
  expect.soft(layouts.filter(item => item.viewport && item.documentWidth > item.viewport)).toEqual([]);
  expect(checks.filter(check => check.violations.length)).toEqual([]);
});

test('atalho para conteúdo, teclado e retorno de foco no menu móvel', async ({ page }) => {
  await mockResearcher(page);
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto('/documentation');
  await expect(page.getByRole('heading', { name: 'Documentação', level: 1 })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Ir para o conteúdo' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  const trigger = page.getByRole('button', { name: 'Abrir menu' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Navegação principal' });
  const close = dialog.getByRole('button', { name: 'Fechar menu lateral' });
  await expect(close).toBeFocused();
  await expect(page.locator('.skip-link')).toHaveAttribute('inert', '');
  await expect(page.locator('.workspace')).toHaveAttribute('inert', '');
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Sair da plataforma' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('navegar por teclado leva o foco ao conteúdo da nova tela', async ({ page }) => {
  await mockResearcher(page);
  await page.goto('/dashboard');
  await page.getByRole('link', { name: 'Documentação', exact: true }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Documentação', level: 1 })).toBeVisible();
  await expect(page.locator('main')).toBeFocused();

  await page.setViewportSize({ width: 390, height: 850 });
  await page.getByRole('button', { name: 'Abrir menu' }).press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Navegação principal' });
  await dialog.getByRole('link', { name: 'Nova análise', exact: true }).press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Nova análise' })).toBeVisible();
  await expect(page.locator('main')).toBeFocused();
});

test('índice da documentação leva o foco aos cinco títulos também no celular', async ({ page }) => {
  await mockResearcher(page);
  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto('/documentation');
  const index = page.getByRole('navigation', { name: 'Índice da documentação' });
  const sections = [
    ['acesso', 'Acesso e uso dos dados'], ['fluxo', 'Da fonte à interpretação'],
    ['dimensoes', 'Dimensões do corpus'], ['metodos', 'Escolhas metodológicas'],
    ['limites', 'Autoria, reprodutibilidade e limites'],
  ];
  for (const [id, heading] of sections) {
    await index.getByRole('link', { name: heading }).press('Enter');
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeFocused();
  }
  await expect(page.getByText(/não treina, recalibra nem reexecuta BERT ou NLI/)).toBeVisible();
  const reflow = await layout(page, 'Documentação');
  expect(reflow.documentWidth).toBeLessThanOrEqual(320);
  expect((await scan(page, 'Documentação com índice')).violations).toEqual([]);
});

test('rede informa o destaque ao teclado e a tabela pode rolar com foco', async ({ page }) => {
  await mockResearcher(page);
  const nodes = [
    { id: 'a', label: 'Autora de teste A', platform: 'Fórum', weighted_degree: 1, in_degree: 0, out_degree: 1 },
    { id: 'b', label: 'Autor de teste B', platform: 'Fórum', weighted_degree: 1, in_degree: 1, out_degree: 0 },
  ];
  await page.route('**/api/analyses/qa-network*', async route => route.fulfill({ json: {
    id: 'qa-network', name: 'Rede de QA', analysis_type: 'network', status: 'completed', document_count: 2,
    execution: { snapshot_id: 'synthetic' },
  } }));
  await page.route('**/api/analyses/qa-network/results', route => route.fulfill({ json: {
    directed: true, nodes, edges: [{ source: 'a', target: 'b', weight: 1, types: { reply: 1 } }],
  } }));
  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto('/analyses/qa-network');
  const graph = page.getByRole('group', { name: 'Rede de interações entre autores' });
  const node = graph.getByRole('button', { name: 'Destacar Autora de teste A' });
  await node.focus();
  await page.keyboard.press('Space');
  await expect(node).toHaveAttribute('aria-pressed', 'true');
  const relations = page.getByRole('region', { name: 'Relações do nó' });
  await expect(relations).toBeVisible();
  await relations.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => relations.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
});

test('estados de execução, falha e acesso restrito expõem títulos e mensagens', async ({ page }, testInfo) => {
  await mockResearcher(page);
  const states = ['queued', 'running', 'failed'];
  await page.route('**/api/analyses/qa-*', route => {
    const state = new URL(route.request().url()).pathname.split('qa-')[1];
    return route.fulfill({ json: {
      id: `qa-${state}`, name: `Análise ${state}`, analysis_type: 'descriptive', status: state,
      document_count: 100, progress: state === 'running' ? 36 : 0, error: 'Erro sintético de processamento.',
      execution: { stage: 'Consultando fonte', heartbeat_at: new Date().toISOString() },
    } });
  });
  const checks = [];
  for (const state of states) {
    await page.goto(`/analyses/qa-${state}`);
    await expect(page.getByRole('heading', { name: `Análise ${state}` })).toBeVisible();
    if (state === 'failed') await expect(page.locator('main').getByRole('alert')).toHaveText('Erro sintético de processamento.');
    else await expect(page.getByRole('progressbar', { name: 'Etapas da execução' })).toBeVisible();
    checks.push(await scan(page, state));
  }
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Acesso restrito a administradores' })).toBeVisible();
  checks.push(await scan(page, 'restricted'));
  await testInfo.attach('axe-estados', { body: JSON.stringify(checks, null, 2), contentType: 'application/json' });
  expect(checks.filter(check => check.violations.length)).toEqual([]);
});

test('parâmetros dos dez métodos e entrada de CSV podem ser lidos a 320 px', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await mockResearcher(page);
  await page.route('**/api/datasets', route => route.fulfill({ json: [{ id:'a11y-corpus',display_name:'Corpus de teste',is_active:true }] }));
  await page.route('**/api/datasets/a11y-corpus/metadata', route => route.fulfill({ json: {
    fields:['id','text','platform','layer1','layer2','created_at'],
    values:{platform:['Fórum de teste'],layer1:[true],layer2:['political']},
    capabilities:{}, defaults:{wordfish_sparse:true},
  } }));
  await page.route('**/api/corpus/preview', route => route.fulfill({ json: { total:100,items:[{id:'a',text:'Texto de teste'}] } }));
  await page.route('**/api/corpus/units', route => route.fulfill({ json: {
    items:[{id:'a',platform:'Fórum de teste',text:'Texto de teste para o primeiro polo'},{id:'b',platform:'Fórum de teste',text:'Texto de teste para o segundo polo'}],
    has_more:false,
  } }));
  await page.setViewportSize({ width:320,height:850 });
  await page.goto('/analyses/new');
  await expect(page.locator('.wizard-panel')).toHaveAttribute('aria-busy','false');
  const safe = [];
  await page.getByRole('button',{name:'Anexar CSV'}).click();
  await expect(page.getByLabel('Arquivo CSV')).toBeVisible();
  safe.push(await scan(page,'Anexar CSV'));
  await page.getByRole('button',{name:'Voltar às bases disponíveis'}).click();
  await page.getByLabel('Dataset',{exact:true}).selectOption('a11y-corpus');
  await page.getByRole('button',{name:'Atualizar prévia'}).click();
  const next = page.getByRole('button',{name:'Próximo',exact:true});
  await next.click();

  const labels = ['Análises descritivas','Exploração lexical','Modelagem de tópicos','Rede de interação social','Posicionamento de textos','Concordância e colocações','Dicionários temáticos','Comparação de recortes'];
  const layouts = [];
  for (const label of labels) {
    await page.getByRole('button',{ name:new RegExp('^'+label) }).click();
    await next.click();
    safe.push(await scan(page,label));
    layouts.push(await layout(page,label));
    if (label==='Exploração lexical') {
      await page.getByText(/^Palavras ignoradas ·/).click();
      safe.push(await scan(page,'Editor de palavras ignoradas'));
      layouts.push(await layout(page,'Editor de palavras ignoradas'));
    }
    if (label==='Modelagem de tópicos') {
      await page.getByLabel('Algoritmo de tópicos').selectOption('bertopic');
      safe.push(await scan(page,'BERTopic'));
      layouts.push(await layout(page,'BERTopic'));
    }
    if (label==='Posicionamento de textos') {
      await page.getByLabel('Método de posicionamento').selectOption('wordfish');
      await page.getByRole('button',{name:'Selecionar ID a',exact:true}).click();
      safe.push(await scan(page,'Wordfish com documento selecionado'));
      layouts.push(await layout(page,'Wordfish com documento selecionado'));
    }
    await page.getByRole('button',{name:'Voltar para Tipo de análise'}).click();
  }
  await testInfo.attach('axe-parametros', { body: JSON.stringify(safe, null, 2), contentType: 'application/json' });
  expect.soft(layouts.filter(item=>item.viewport && item.documentWidth>item.viewport)).toEqual([]);
  expect(safe.filter(check=>check.violations.length)).toEqual([]);
});
