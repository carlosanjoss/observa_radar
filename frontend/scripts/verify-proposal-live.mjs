// Technical local verification. Temporary admin session is never logged or saved.
import {spawnSync} from 'node:child_process';
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
function python(source,input=''){
 const result=spawnSync('docker',['compose','exec','-T','backend','python','-c',source],{cwd:'..',input,encoding:'utf8'});
 if(result.status!==0)throw new Error('Local verification helper failed; no sensitive output displayed.');
 return result.stdout;
}
const token=python(`import secrets
from datetime import timedelta
from sqlalchemy import select
from app.db.session import SessionLocal
from app.models.entities import User,UserSession,AuditLog,now
from app.auth.security import token_hash
with SessionLocal() as db:
 user=db.scalar(select(User).where(User.role=='ADMIN',User.is_active==True).order_by(User.created_at))
 token=secrets.token_urlsafe(48)
 db.add(UserSession(token_hash=token_hash(token),user_id=user.id,expires_at=now()+timedelta(minutes=5)))
 db.add(AuditLog(user_id=user.id,action='VERIFY_PROPOSAL_UI',details={'technical_verification':True}))
 db.commit()
 print(token)
`).trim();
let browser;
try{
 browser=await chromium.launch();
 const context=await browser.newContext({viewport:{width:1440,height:1100}});
 await context.addCookies([{name:'radar_session',value:token,url:'http://localhost:3000',httpOnly:true,sameSite:'Lax'}]);
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.name));
 await page.goto('http://localhost:3000/analyses/new');
 await page.getByLabel('Dataset',{exact:true}).selectOption({index:1});
 await page.getByLabel('Plataforma',{exact:true}).selectOption('facebook',{timeout:45000});
 await page.getByRole('checkbox').first().check();
 await page.getByRole('button',{name:'Pré-visualizar corpus'}).click();
 await page.getByText(/documentos encontrados/).waitFor({timeout:45000});
 await page.getByRole('button',{name:'Próximo',exact:true}).click();
 await page.getByRole('button',{name:/Escalonamento/}).click();
 await page.getByRole('button',{name:'Próximo',exact:true}).click();
 const picker=page.getByLabel('Unidade de referência',{exact:true});
 await picker.locator('option').nth(2).waitFor({state:'attached',timeout:45000});
 await picker.selectOption({index:1});await page.getByLabel('Posição da referência').fill('-1');
 await page.getByRole('button',{name:'Adicionar referência'}).click();
 await picker.selectOption({index:2});await page.getByLabel('Posição da referência').fill('1');
 await page.getByRole('button',{name:'Adicionar referência'}).click();
 await mkdir('test-results',{recursive:true});
 await page.screenshot({path:'test-results/proposal-live-scaling.png',fullPage:true});
 await page.goto('http://localhost:3000/admin/users');
 await page.getByRole('button',{name:'Admin',exact:true}).click();
 await page.getByRole('heading',{name:'Autorização institucional',exact:true}).waitFor();
 await page.goto('http://localhost:3000/admin/system');
 await page.getByLabel('Link oficial da norma').waitFor();
 if(errors.length)throw new Error('Browser runtime errors: '+errors.join(','));
 console.log('PASS: real source preview, no-code Wordscores references, authorization form and policy configuration. No analysis or approval submitted.');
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
`,token);
}
