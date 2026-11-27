"""Apply the authorized unlimited document configuration without exposing secrets."""
from pathlib import Path
import re

root=Path(__file__).resolve().parents[1]
env=root/'.env'
value=env.read_text(encoding='utf-8')
for key in ('MAX_CORPUS_DOCUMENTS','MAX_DESCRIPTIVE_DOCUMENTS'):
    if re.search(rf'^{key}=',value,re.M):value=re.sub(rf'^{key}=.*$',f'{key}=0',value,flags=re.M)
    else:value+='\n'+key+'=0\n'
env.write_text(value,encoding='utf-8')
ui=root/'frontend/components/admin-pages.tsx'
text=ui.read_text(encoding='utf-8')
text=text.replace("{readiness.max_descriptive_documents?.toLocaleString('pt-BR')} documentos", "{readiness.max_descriptive_documents > 0 ? readiness.max_descriptive_documents.toLocaleString('pt-BR')+' documentos' : 'Sem limite de documentos'}")
text=text.replace("{readiness.max_other_documents?.toLocaleString('pt-BR')}", "{readiness.max_other_documents > 0 ? readiness.max_other_documents.toLocaleString('pt-BR')+' documentos' : 'Sem limite de documentos'}")
ui.write_text(text,encoding='utf-8')
print('Document caps disabled; environment secrets not displayed.')
