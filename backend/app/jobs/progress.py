import json,os,time,resource

class Reporter:
    def __init__(self,path):self.path=path;self.start=time.monotonic();self.last=0
    def __call__(self,stage,percent,metrics=None):
        now=time.monotonic()
        if now-self.last<.3 and percent<100:return
        self.last=now
        metrics={**(metrics or {}),'compute_elapsed_seconds':round(now-self.start,2),'peak_memory_mb':round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,1)}
        temporary=self.path+'.tmp'
        with open(temporary,'w',encoding='utf8') as f:json.dump({'stage':stage,'progress':percent,'metrics':metrics},f)
        os.replace(temporary,self.path)
