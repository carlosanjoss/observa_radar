"""Executable integration check. Artificial corpus is isolated to this process."""
import math
import sys
from pathlib import Path
if '__file__' in globals() and __file__!='<stdin>':sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from app.analyses.engine import run_analysis
records=[
 {'id':'a','text':'saude saude hospital escola ensino ensino cuidado'},
 {'id':'b','text':'saude escola escola cuidado hospital ensino'},
 {'id':'c','text':'ensino escola cuidado economia emprego hospital'},
 {'id':'d','text':'economia emprego mercado cuidado ensino mercado'},
 {'id':'e','text':'economia mercado mercado emprego renda renda'},
 {'id':'f','text':'emprego emprego economia renda mercado mercado'},
]
for method,params in [('wordscores',{'references':{'a':-1,'f':1}}),('wordfish',{'direction':['a','f']})]:
    result=run_analysis(records,method,{'stopwords':[],**params})
    assert len(result['positions'])==len(records)
    assert all(math.isfinite(row['position']) for row in result['positions'])
    print(method+': PASS; '+str(len(result['positions']))+' finite positions on isolated synthetic fixture')
