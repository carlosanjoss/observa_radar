"""Create only local infrastructure credentials; never create a default user."""
from pathlib import Path
import secrets
p=Path('.env')
if not p.exists():
    template=Path('.env.example').read_text(encoding='utf-8')
    p.write_text(template.replace('APP_DB_PASSWORD=\n','APP_DB_PASSWORD='+secrets.token_urlsafe(36)+'\n'),encoding='utf-8')
    print('Local infrastructure configuration created; no user or source configured.')
else:
    print('Existing configuration preserved.')
