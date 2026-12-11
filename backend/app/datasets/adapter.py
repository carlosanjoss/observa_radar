"""Reflect only actual columns; source engine sessions enforce PostgreSQL read-only."""
from datetime import date,datetime,time,timedelta
from zoneinfo import ZoneInfo
from functools import lru_cache
from sqlalchemy import create_engine, event, inspect, MetaData, Table, select, func, cast, String, ARRAY, literal_column
from app.core.config import settings

FIELDS = {'id','text','text_normalized','platform','created_at','author','profile','collection','url','parent_id','reply_to','mention','source_id','target_id','interaction_type','layer1','layer2','layer3','layer4','human_layer1','model_version','kind','native_source_id','external_id','post_external_id','parent_external_id','root_post_id','hierarchy_depth','hate_probability'}

def date_boundary(value,end=False,timezone=None):
    try:
        if not isinstance(value, str):
            raise ValueError
        parsed = date.fromisoformat(value)
        if parsed.isoformat() != value:
            raise ValueError
        if end:
            parsed += timedelta(days=1)
    except (ValueError, OverflowError):
        raise ValueError('Data inválida ou fora do intervalo. Use AAAA-MM-DD.') from None
    return datetime.combine(parsed,time.min,tzinfo=ZoneInfo(timezone)) if timezone else parsed

@lru_cache
def source_engine():
    if not settings.source_database_url:
        raise ValueError('Banco científico não configurado. Defina SOURCE_DATABASE_URL.')
    if not settings.source_database_url.startswith(('postgresql:', 'postgresql+psycopg:')):
        raise ValueError('A fonte científica deve ser PostgreSQL com credencial somente leitura.')
    engine = create_engine(settings.source_database_url.replace('postgresql://','postgresql+psycopg://',1), pool_pre_ping=True)
    @event.listens_for(engine, 'connect')
    def read_only(connection, _):
        with connection.cursor() as cursor:
            cursor.execute('SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY')
            cursor.execute("SET statement_timeout = '30000'")
        connection.commit()
    return engine

def discover():
    inspector = inspect(source_engine())
    found = []
    for schema in inspector.get_schema_names():
        if schema in {'information_schema','radar_app'} or schema.startswith('pg_'): continue
        for table in sorted(set(inspector.get_table_names(schema)) | set(inspector.get_view_names(schema))):
            columns = inspector.get_columns(table, schema)
            found.append({'source_schema': schema, 'source_table': table,
                'columns': [{'name': c['name'], 'type': str(c['type']), 'nullable': c.get('nullable')} for c in columns],
                'primary_key': inspector.get_pk_constraint(table, schema),
                'foreign_keys': inspector.get_foreign_keys(table, schema),
                'indexes': inspector.get_indexes(table, schema)})
    return found

class DatasetAdapter:
    def __init__(self, dataset, engine=None, anonymize=None):
        is_csv = dataset.adapter_config.get('source_kind') == 'csv'
        if engine is None and is_csv:
            from app.db.session import engine as app_engine
            engine = app_engine
        self.engine = engine or source_engine()
        self.connection = None
        schema = None if is_csv and self.engine.dialect.name == 'sqlite' else dataset.source_schema or None
        self.table = Table(dataset.source_table, MetaData(), schema=schema, autoload_with=self.engine)
        self.mapping = dataset.adapter_config.get('fields', dataset.adapter_config)
        if not self.mapping or 'id' not in self.mapping:
            raise ValueError('Configure e confirme o mapeamento do identificador do dataset.')
        if set(self.mapping) - FIELDS:
            raise ValueError('Mapeamento contém campos não reconhecidos.')
        # Campos calculados (expressão SQL bruta) começam com 'expr:'
        self.expr_fields = {}
        self.real_columns = {}
        for key, value in self.mapping.items():
            if isinstance(value, str) and value.startswith('expr:'):
                self.expr_fields[key] = value[5:]
            else:
                if value not in self.table.c:
                    raise ValueError(f'Coluna inexistente no mapeamento: {key} -> {value}')
                self.real_columns[key] = self.table.c[value]
        self.columns = {**self.real_columns}
        self.config=dataset.adapter_config
        self.from_clause=self.table
        self.classification_table=None
        self.classification_tables = []
        # Sobrescreve anonimização se informado explicitamente
        if anonymize is not None:
            self.anonymize = bool(anonymize)
        else:
            self.anonymize = bool(self.config.get('anonymize', False))
        self._anon_counter = 0
        self._anon_map = {}
        
        # Suporta tanto classification_join (único, legado) quanto classification_joins (lista)
        joins = self.config.get('classification_joins')
        if joins is None:
            single = self.config.get('classification_join')
            if single:
                joins = [single]
        if joins:
            for join in joins:
                if set(join)-{'schema','table','source_key','target_key','fields'}:raise ValueError('Configuração de classificação inválida.')
                target=Table(join['table'],MetaData(),schema=join.get('schema'),autoload_with=self.engine)
                source_key=join['source_key'];target_key=join['target_key'];fields=join['fields']
                if source_key not in self.table.c or target_key not in target.c or set(fields)-FIELDS or set(fields)&set(self.columns) or any(v not in target.c for v in fields.values()):raise ValueError('Mapeamento da classificação contém colunas inválidas.')
                inspector=inspect(self.engine)
                unique=[c['column_names'] for c in inspector.get_unique_constraints(target.name,target.schema)]
                unique += [c['column_names'] for c in inspector.get_indexes(target.name,target.schema) if c.get('unique')]
                unique += [inspector.get_pk_constraint(target.name,target.schema).get('constrained_columns',[])]
                if [target_key] not in unique:raise ValueError('A junção da classificação deve ter uma chave única para não duplicar documentos.')
                self.from_clause=self.from_clause.outerjoin(target,self.table.c[source_key]==target.c[target_key])
                self.columns.update({key:target.c[value] for key,value in fields.items()})
                self.classification_tables.append(target)
                self.classification_table=target

    @property
    def supports_network(self):
        if {'source_id','target_id'}<=self.columns.keys():return True
        return self.config.get('network',{}).get('resolver')=='source_hierarchy' and {'id','platform','author','kind','native_source_id','external_id','parent_id','parent_external_id','post_external_id'}<=self.columns.keys()

    def query(self, filters, fields=None):
        selected=self.columns.copy() if fields is None else {key:self.columns[key] for key in fields if key in self.columns}
        # Project expressions configured in the registry, never in request filters.
        if fields is None:
            for key, expr in self.expr_fields.items():
                selected[key] = literal_column(expr)
        elif any(k in self.expr_fields for k in fields):
            for key in fields:
                if key in self.expr_fields:
                    selected[key] = literal_column(self.expr_fields[key])
        query = select(*(column.label(key) for key, column in selected.items())).select_from(self.from_clause)
        for key, value in filters.items():
            if value is None or value == '' or value == []: continue
            if key == 'layer2_exclusive':
                categories=filters.get('layer2') or []
                if not isinstance(categories,list):
                    categories=[categories]
                if value and categories and 'layer2' in self.columns and isinstance(self.columns['layer2'].type,ARRAY):
                    from sqlalchemy.dialects.postgresql import array
                    query=query.where(self.columns['layer2'].contained_by(cast(array(categories),self.columns['layer2'].type)))
                continue
            if key in {'start_date','end_date'}:
                if 'created_at' not in self.columns: raise ValueError('Data indisponível neste dataset.')
                boundary=date_boundary(value,key=='end_date',self.config.get('date_timezone'))
                query = query.where(self.columns['created_at'] >= boundary if key == 'start_date' else self.columns['created_at'] < boundary)
            elif key == 'keyword':
                if 'text' not in self.columns: raise ValueError('Texto indisponível neste dataset.')
                query = query.where(cast(self.columns['text'], String).icontains(str(value), autoescape=True))
            elif key in self.columns:
                column=self.columns[key]
                if isinstance(column.type,ARRAY):
                    from sqlalchemy import or_
                    values=value if isinstance(value,list) else [value]
                    query=query.where(or_(*(column.any(v) for v in values)))
                else: query = query.where(column.in_(value) if isinstance(value, list) else column == value)
            else: raise ValueError(f'Filtro não disponível: {key}')
        if filters.get('start_date') and filters.get('end_date') and filters['start_date'] > filters['end_date']:
            raise ValueError('O início do período deve preceder o fim.')
        return query

    def _anon(self, key: str, value) -> str:
        if not self.anonymize or value is None:
            return value
        map_key = f'{key}:{value}'
        if map_key not in self._anon_map:
            self._anon_counter += 1
            self._anon_map[map_key] = f'Id {self._anon_counter:03d}'
        return self._anon_map[map_key]

    def _anonymize_row(self, row: dict) -> dict:
        if not self.anonymize:
            return row
        out = dict(row)
        for field in ('author', 'profile', 'external_id', 'native_source_id', 'url'):
            if field in out:
                out[field] = self._anon(field, out[field])
        return out

    def count(self, filters):
        with self.read_connection() as connection:
            return connection.scalar(select(func.count()).select_from(self.query(filters).subquery()))

    def records(self, filters, limit=100000, offset=0, fields=None):
        with self.read_connection() as connection:
            rows = [dict(row) for row in connection.execute(self.query(filters,fields).order_by(self.columns['id']).limit(limit).offset(offset)).mappings()]
            return [self._anonymize_row(r) for r in rows]

    def read_connection(self):
        from contextlib import nullcontext
        return nullcontext(self.connection) if self.connection is not None else self.engine.connect()

    def batches(self,filters,limit,batch_size=2000):
        with self.read_connection() as connection:
            result=connection.execution_options(stream_results=True).execute(self.query(filters).order_by(self.columns['id']).limit(limit)).mappings()
            try:
                for batch in result.partitions(batch_size):yield [dict(row) for row in batch]
            finally:result.close()

    def network_records(self,filters,limit):
        if self.config.get('network',{}).get('resolver')!='source_hierarchy':return self.records(filters,limit)
        from app.datasets.hierarchy import resolve_network
        return resolve_network(self,filters,limit)

    def units(self,filters,unit='document',search='',page=1,page_size=20):
        from app.analyses.units import author_key, text_preview
        if unit not in ('document','author'):raise ValueError('Unidade de escalonamento inválida.')
        if unit=='author' and not {'author','platform'}<=self.columns.keys():raise ValueError('Unidade de autor exige nome e plataforma disponíveis.')
        corpus=self.query(filters,fields=['id','text','platform','author']).subquery()
        if unit=='document':
            query=select(corpus)
            if search:
                from sqlalchemy import or_
                query=query.where(or_(cast(corpus.c.id,String).icontains(search,autoescape=True),cast(corpus.c.text,String).icontains(search,autoescape=True)))
            query=query.order_by(corpus.c.id)
        else:
            query=select(corpus.c.platform,corpus.c.author,func.count().label('document_count'),func.min(func.substr(corpus.c.text,1,301)).label('text')).where(corpus.c.author.is_not(None),func.trim(corpus.c.author)!='',corpus.c.platform.is_not(None)).group_by(corpus.c.platform,corpus.c.author).order_by(corpus.c.platform,corpus.c.author)
            if search:
                pending = select(corpus.c.platform,corpus.c.author).where(cast(corpus.c.text,String).icontains(search,autoescape=True)).distinct().subquery()
                query=query.join(pending,(corpus.c.platform==pending.c.platform)&(corpus.c.author==pending.c.author))
        with self.engine.connect() as c:
            rows=[dict(r) for r in c.execute(query.limit(page_size+1).offset((page-1)*page_size)).mappings()]
        more=len(rows)>page_size
        items=[]
        for row in rows[:page_size]:
            key=str(row['id']) if unit=='document' else author_key(row['platform'],row['author'])
            label = f"{key if unit=='author' else 'ID '+key} · {row.get('platform') or 'Sem plataforma'}"
            items.append({'id':key,'label':label,'platform':row.get('platform'),'text':text_preview(row.get('text')), 'document_count':row.get('document_count',1)})
        return {'items':items,'has_more':more,'page':page,'unit_identity':'platform_author'}

    def metadata(self):
        values = {}
        with self.engine.connect() as connection:
            for key in ('platform','collection','layer1','layer2','layer3','layer4'):
                if key in self.columns:
                    column=self.columns[key]
                    if isinstance(column.type,ARRAY):
                        expanded=select(func.unnest(column).label('value')).subquery()
                        values[key]=list(connection.scalars(select(expanded.c.value).distinct().where(expanded.c.value.is_not(None)).limit(200)))
                    else: values[key] = list(connection.scalars(select(column).distinct().where(column.is_not(None)).limit(200)))
        import importlib.util
        import shutil
        text = 'text' in self.columns
        def capability(available,reason): return {'available':bool(available),'reason':None if available else reason}
        return {'defaults':{'wordfish_sparse':bool(settings.wordfish_sparse_r_library),'embedding_model':settings.bertopic_embedding_model,'embedding_revision':settings.bertopic_embedding_revision},'study_periods':self.config.get('study_periods',[]),'default_filters':self.config.get('default_filters',{}),'fields': list(self.columns), 'values': values, 'layer2_multilabel': 'layer2' in self.columns and isinstance(self.columns['layer2'].type, ARRAY), 'unavailable_dimensions':[k for k in ('collection','layer1','layer2','layer3','layer4') if k not in self.columns], 'capabilities': {
            'descriptive': capability(True,''),
            'lexical': capability(text,'Texto indisponível neste dataset.'),
            'lda': capability(text,'Texto indisponível neste dataset.'),
            'bertopic': capability(text and importlib.util.find_spec('bertopic'),'BERTopic requer texto e dependências NLP instaladas.'),
            'wordscores': capability(text and shutil.which('Rscript'),'Escalonamento requer texto e runtime R/quanteda.'),
            'wordfish': capability(text and shutil.which('Rscript'),'Escalonamento requer texto e runtime R/quanteda.'),
            'sentiment': capability(text and settings.sentiment_provider and settings.sentiment_model,'Modelo de sentimento não configurado.'),
            'ner': capability(text and settings.ner_provider and settings.ner_model,'Modelo de entidades não configurado.'),
            'network': capability(self.supports_network,'Este dataset não possui metadados suficientes para análise de rede.')},
            'network_methodology': 'Arestas dirigidas do autor do documento selecionado ao autor do registro-pai. Pais podem estar fora do recorte; vínculos conflitantes ou autores ausentes são excluídos e contabilizados.' if self.supports_network else None}
