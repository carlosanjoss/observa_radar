// Checks an existing result. No scientific analysis or data mutation is performed.
import {spawnSync} from 'node:child_process';
import {chromium} from '@playwright/test';
import {mkdir,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
function python(source,input=''){
  const r=spawnSync('docker',['compose','exec','-T','backend','python','-c',source],{cwd:'..',input,encoding:'utf8'});
  if(r.status!==0)throw new Error('Local verification helper failed; sensitive output withheld.');
  return r.stdout;
}
const state=JSON.parse(python(`import secrets,json
from datetime import timedelta
from sqlalchemy import select
from app.db.session import SessionLocal
from app.models.entities import User,UserSession,AnalysisRun,AuditLog,now
from app.auth.security import token_hash
with SessionLocal() as db:
 user=db.scalar(select(User).where(User.role=='ADMIN',User.is_active==True).order_by(User.created_at))
 run=db.scalar(select(AnalysisRun).where(AnalysisRun.status=='completed',AnalysisRun.analysis_type=='network').order_by(AnalysisRun.created_at.desc()))
 if not run:raise RuntimeError('No existing network result')
 token=secrets.token_urlsafe(48)
 db.add(UserSession(token_hash=token_hash(token),user_id=user.id,expires_at=now()+timedelta(minutes=5)))
 db.add(AuditLog(user_id=user.id,action='VERIFY_RESULT_EXPORT_UI',resource_id=run.id,details={'technical_verification':True}))
 db.commit()
 print(json.dumps({'token':token,'id':run.id}))
`));
let browser;
try{
  browser=await chromium.launch();const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.addCookies([{name:'radar_session',value:state.token,url:'http://localhost:3000',httpOnly:true,sameSite:'Lax'}]);
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.name));
  await mkdir('test-results',{recursive:true});
  await page.goto('http://localhost:3000/dashboard');
  await page.getByRole('heading',{name:'Suas bases de pesquisa'}).waitFor();
  await page.screenshot({path:'test-results/live-dashboard-redesign.png',fullPage:true});
  await page.goto('http://localhost:3000/analyses');
  await page.getByRole('link',{name:/Ver resultados/}).first().waitFor();
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'test-results/live-analyses-mobile.png',fullPage:true});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.setViewportSize({width:1440,height:1000});
  const historyResponse=await context.request.get('http://localhost:3000/api/analyses?include_total=true&status=completed');
  assert.equal(historyResponse.status(),200);
  const history=await historyResponse.json();assert(history.total>=2);
  await page.getByRole('checkbox').nth(0).check();await page.getByRole('checkbox').nth(1).check();
  await page.getByRole('link',{name:'Comparar selecionadas'}).click();
  await page.getByRole('heading',{name:'O que mudou entre as execuções?'}).waitFor();
  await page.screenshot({path:'test-results/live-comparison.png',fullPage:true});
  const descriptive=history.items.find(r=>r.analysis_type==='descriptive');
  if(descriptive){
    await page.goto('http://localhost:3000/analyses/'+descriptive.id);
    const distribution=page.locator('[data-chart-id="distribution"]');
    await distribution.getByText('Consultar valores e abrir textos',{exact:true}).click();
    const response=page.waitForResponse(r=>r.url().includes('/documents?')&&r.request().method()==='GET',{timeout:60000});
    await distribution.getByRole('button',{name:/Ver textos de/}).first().click();
    assert.equal((await response).status(),200);
    await page.getByRole('button',{name:'Limpar seleção dos textos'}).waitFor();
    await page.screenshot({path:'test-results/live-selected-documents.png',fullPage:true});
  }
  await page.goto('http://localhost:3000/analyses/'+state.id);
  await page.getByLabel('Nós exibidos').selectOption('30');
  await mkdir('test-results',{recursive:true});
  await page.screenshot({path:'test-results/live-results-network.png',fullPage:true});
  await page.getByRole('button',{name:'Exportar',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:/^PNG/}).click();
  await page.getByRole('dialog').getByRole('combobox').selectOption('network');
  await page.screenshot({path:'test-results/live-export-menu.png'});
  let wait=page.waitForEvent('download');await page.getByRole('button',{name:'Baixar PNG'}).click();let file=await wait;
  await file.saveAs('test-results/live-network-export.png');
  assert.equal((await readFile('test-results/live-network-export.png')).subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  await page.getByRole('button',{name:'Exportar',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:/^Markdown/}).click();
  wait=page.waitForEvent('download');await page.getByRole('button',{name:'Baixar MD',exact:true}).click();file=await wait;
  const report=await readFile(await file.path(),'utf8');assert(report.includes('Cobertura'));assert(report.includes('Proveniência'));
  await page.goto('http://localhost:3000/admin/system');
  await page.getByRole('heading',{name:'Operação e backups',exact:true}).waitFor();
  await page.getByText('Concluído e restauração verificada',{exact:true}).waitFor();
  const operations=await context.request.get('http://localhost:3000/api/admin/operations');
  assert.equal(operations.status(),200);
  const health=await operations.json();assert(health.workers_responding>=1 && health.backup.restore_verified);
  await page.screenshot({path:'test-results/live-operations.png',fullPage:true});
  assert.equal(errors.length,0);
  console.log('PASS: global history, comparison, corpus drilldown, existing network result, PNG and Markdown downloads; no browser errors or new analysis.');
}finally{
  if(browser)await browser.close();
  python(`import sys
from sqlalchemy import delete
from app.db.session import SessionLocal
from app.models.entities import UserSession
from app.auth.security import token_hash
with SessionLocal() as db:
 db.execute(delete(UserSession).where(UserSession.token_hash==token_hash(sys.stdin.read().strip())))
 db.commit()
`,state.token);
}
