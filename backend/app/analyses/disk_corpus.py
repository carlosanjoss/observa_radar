"""Reiterable corpus on disk: only the current row/batch is decoded in memory."""
import json,sqlite3
from collections.abc import Sequence

class DiskCorpus(Sequence):
    def __init__(self,path):
        self.connection=sqlite3.connect(f'file:{path}?mode=ro',uri=True)
        self.count=self.connection.execute('SELECT count(*) FROM documents').fetchone()[0]
    def __len__(self):return self.count
    def __iter__(self):
        for row in self.connection.execute('SELECT payload FROM documents ORDER BY position'):yield json.loads(row[0])
    def __getitem__(self,index):
        if isinstance(index,slice):return [self[i] for i in range(*index.indices(self.count))]
        if index<0:index+=self.count
        row=self.connection.execute('SELECT payload FROM documents WHERE position=?',(index,)).fetchone()
        if row is None:raise IndexError(index)
        return json.loads(row[0])
    def close(self):self.connection.close()

def spool(path,records,checkpoint):
    with sqlite3.connect(path) as db:
        db.execute('CREATE TABLE documents(position INTEGER PRIMARY KEY,payload TEXT NOT NULL)')
        batch=[];count=0
        for record in records:
            batch.append((count,json.dumps(record,ensure_ascii=False,default=str)));count+=1
            if len(batch)>=1000:
                db.executemany('INSERT INTO documents VALUES(?,?)',batch);db.commit();batch=[]
                checkpoint('Preparando corpus em disco',35,{'processed_documents':count,'phase':'spool'})
        if batch:db.executemany('INSERT INTO documents VALUES(?,?)',batch)
    checkpoint('Corpus em disco pronto',40,{'processed_documents':count,'phase':'spool'})
    return count
