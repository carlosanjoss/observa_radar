import {spawnSync} from 'node:child_process';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const suite=JSON.parse(await readFile('../docs/evaluation-suite-2026-10-19.json','utf8'));
function python(code,input=''){
 const r=spawnSync('docker',['compose','exec','-T','backend','python','-c',code],{cwd:'..',input,encoding:'utf8'});
 if(r.status!==0)throw Error('Verification helper failed; sensitive output withheld');return r.stdout.trim();
}
const token=python(`import secrets
from datetime import timedelta
from sqlalchemy import select
from app.db.session import SessionLocal
from app.models.entities import User,UserSession,now
from app.auth.security import token_hash
with SessionLocal() as db:
 user=db.scalar(select(User).where(User.email=='admin@admin.com.br',User.is_active==True))
 token=secrets.token_urlsafe(48)
 db.add(UserSession(token_hash=token_hash(token),user_id=user.id,expires_at=now()+timedelta(minutes=5)));db.commit()
 print(token)`);
let browser;
try{
 browser=await chromium.launch();const context=await browser.newContext({viewport:{width:1440,height:1000}});
 await context.addCookies([{name:'radar_session',value:token,url:'http://localhost:3000',httpOnly:true,sameSite:'Lax'}]);
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.name));
 const response=await context.request.get('http://localhost:3000/api/projects/'+suite.project_id);
 assert.equal(response.status(),200);assert.equal((await response.json()).analyses.length,suite.runs.length);
 await page.goto('http://localhost:3000/projects');
 await page.getByRole('button',{name:'Avaliações técnicas — 19/10/2026',exact:true}).click();
 await page.getByRole('heading',{name:'Avaliações técnicas — 19/10/2026',exact:true}).waitFor();
 assert.equal(await page.locator('.project-run').count(),suite.runs.length);
 await mkdir('test-results',{recursive:true});await page.screenshot({path:'test-results/evaluation-suite-project.png',fullPage:true});
 const invalid=suite.runs.find(r=>r.method==='wordfish' && !r.expected_status);
 await page.goto('http://localhost:3000/analyses/'+invalid.id);
 await page.getByRole('heading',{name:'Resultado numérico inválido',exact:true}).waitFor();
 assert.equal(await page.locator('[data-chart-id="positions"]').count(),0);
 const result=await (await context.request.get('http://localhost:3000/api/analyses/'+invalid.id+'/results')).json();
 assert.equal(result.integrity.status,'invalid');assert.equal(result.integrity.finite_positions,0);
 await page.screenshot({path:'test-results/evaluation-invalid-result-warning.png',fullPage:true});
 await page.getByRole('button',{name:'Exportar',exact:true}).click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Baixar MD',exact:true}).click();
 assert((await readFile(await (await download).path(),'utf8')).includes('RESULTADO NUMÉRICO INVÁLIDO'));
 const failed=suite.runs.find(r=>r.expected_status==='failed');
 await page.goto('http://localhost:3000/analyses/'+failed.id);
 await page.getByRole('link',{name:'Criar análise com outro recorte ou parâmetros →'}).waitFor();
 assert.equal(errors.length,0);console.log('PASS: '+suite.runs.length+' retained analyses; legacy invalid result flagged, misleading chart hidden, Markdown warning and failure guidance verified; no browser errors.');
}finally{
 if(browser)await browser.close();
 python(`import sys
from sqlalchemy import delete
from app.db.session import SessionLocal
from app.models.entities import UserSession
from app.auth.security import token_hash
with SessionLocal() as db:
 db.execute(delete(UserSession).where(UserSession.token_hash==token_hash(sys.stdin.read().strip())));db.commit()`,token);
}
