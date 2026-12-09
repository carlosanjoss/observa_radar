"""A disposable child process allows cancellation without terminating a Celery worker."""
def compute(records,method,parameters,metadata,checkpoint,contrast_records=None):
    # Celery's prefork workers are daemon processes; subprocess isolation uses a standalone interpreter instead.
    import subprocess,tempfile,json,sys,os,time
    with tempfile.TemporaryDirectory(prefix='radar-job-') as folder:
        from app.analyses.disk_corpus import spool
        corpus=os.path.join(folder,'corpus.sqlite');spool(corpus,records,checkpoint)
        source=os.path.join(folder,'input.json');output=os.path.join(folder,'output.json');progress=os.path.join(folder,'progress.json')
        second_corpus=None
        if contrast_records is not None:
            second_corpus=os.path.join(folder,'contrast.sqlite')
            spool(second_corpus,contrast_records,checkpoint)
        with open(source,'w',encoding='utf8') as f:json.dump([corpus,method,parameters,metadata,progress,second_corpus],f,ensure_ascii=False,default=str)
        process=subprocess.Popen([sys.executable,'-m','app.jobs.isolated',source,output],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=os.name!='nt',env={**os.environ,'RADAR_PARENT_PID':str(os.getpid())})
        try:
            while process.poll() is None:
                try:
                    with open(progress,encoding='utf8') as f:event=json.load(f)
                except (FileNotFoundError,json.JSONDecodeError):event={'stage':'Iniciando método','progress':45,'metrics':{}}
                checkpoint(event['stage'],event['progress'],event['metrics'])
                time.sleep(.5)
            checkpoint('Conferindo resultados',85)
            if process.returncode or not os.path.exists(output):raise ValueError('Runtime do método interrompido ou sem memória suficiente.')
            with open(output,encoding='utf8') as f:status,result=json.load(f)
            if status!='ok':raise ValueError(result)
            return result
        finally:
            if process.poll() is None:
                if os.name!='nt':
                    import signal
                    os.killpg(process.pid,signal.SIGTERM)
                else:process.terminate()
                try:process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    if os.name!='nt':os.killpg(process.pid,signal.SIGKILL)
                    else:process.kill()
                    process.wait()

if __name__=='__main__':
    import sys,json,os
    if sys.platform=='linux':
        import ctypes,signal
        ctypes.CDLL(None).prctl(1,signal.SIGKILL)
        if str(os.getppid())!=os.getenv('RADAR_PARENT_PID'):sys.exit(1)
    from app.analyses.engine import run_analysis
    with open(sys.argv[1],encoding='utf8') as f:args=json.load(f)
    from app.analyses.disk_corpus import DiskCorpus
    from app.jobs.progress import Reporter
    records=DiskCorpus(args[0]);report=Reporter(args[4])
    cr=DiskCorpus(args[5]) if args[5] else None
    try:
        result=['ok',run_analysis(records,*args[1:4],progress=report, contrast_records=cr)]
    except MemoryError:result=['error','Runtime sem memória suficiente para o método e corpus selecionados.']
    except ValueError as exc:result=['error',str(exc)]
    except Exception:result=['error','Runtime do método falhou. Verifique as dependências e a configuração do método.']
    finally:
        records.close()
        if cr is not None:cr.close()
    with open(sys.argv[2],'w',encoding='utf8') as f:json.dump(result,f,ensure_ascii=False,default=str)
