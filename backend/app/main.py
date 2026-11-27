from app.api.common import *
import logging
import time
logging.basicConfig(level=logging.INFO)
from app.auth.routes import router as auth_router
from app.auth.governance import router as governance_router
from app.api.workspace import router as workspace_router
from app.api.operations import router as operations_router
from app.datasets.routes import router as datasets_router
from app.analyses.routes import router as analyses_router
from app.admin.routes import router as admin_router
from app.api.researcher import router as researcher_router
from app.core.config import effective_allowed_origins

app = FastAPI(title='Radar API', version=settings.app_version)


@app.middleware('http')
async def boundaries(request, call_next):
    request_id = str(uuid.uuid4())
    request.state.request_id=request_id
    started=time.monotonic()
    if request.method not in {'GET','HEAD','OPTIONS'} and request.headers.get('origin') and request.headers['origin'] not in effective_allowed_origins():
        return JSONResponse({'detail': 'Origem não autorizada.'}, 403)
    try:
        response = await call_next(request)
    except Exception as error:
        logging.getLogger('radar.errors').error(json.dumps({'request_id':request_id,'error_type':type(error).__name__}))
        response = JSONResponse({'detail':'Erro interno. Informe o identificador da requisição ao administrador.','request_id':request_id},500)
    response.headers['X-Request-ID'] = request_id
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['Cache-Control'] = 'no-store'
    logging.getLogger('radar.requests').info(json.dumps({'request_id':request_id,'method':request.method,'status':response.status_code,'elapsed_ms':round((time.monotonic()-started)*1000),'user_id':getattr(request.state,'user_id',None)}))
    return response


@app.exception_handler(ValueError)
async def invalid(_, error): return JSONResponse({'detail': str(error)}, 422)


@app.exception_handler(SQLAlchemyError)
async def database_error(request, error):
    logging.getLogger('radar.errors').error(json.dumps({'request_id':getattr(request.state,'request_id',None),'error_type':type(error).__name__}))
    return JSONResponse({'detail': 'Banco indisponível ou configuração incompatível. Consulte a administração.'}, 503)


@app.get('/api/health')
def health(): return {'status':'ok','version':settings.app_version}


for router in (auth_router,governance_router,datasets_router,analyses_router,admin_router,researcher_router,workspace_router,operations_router):
    app.include_router(router)
