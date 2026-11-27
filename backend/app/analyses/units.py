"""Stable unit contract shared by the no-code picker and scaling engine."""
import json

def author_key(platform,author):
    if not platform or not author or not str(author).strip():return None
    return json.dumps([str(platform),str(author)],ensure_ascii=False,separators=(',',':'))

def unit_key(record,unit,identity='legacy_author'):
    if unit=='document':return str(record['id']) if record.get('id') is not None else None
    if identity=='platform_author':return author_key(record.get('platform'),record.get('author'))
    return str(record['author']) if record.get('author') is not None else None
