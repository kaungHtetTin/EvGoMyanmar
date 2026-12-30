"""Run only against disposable MySQL. Compare warm reads, projections and transfer size."""
from db import workspace
from accounts import fixtures
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import Request
import os, subprocess, time, statistics, json
from contextlib import contextmanager

PORT=3217
root=Path(__file__).resolve().parent.parent
os.chdir(root)
@contextmanager
def server(cwd,env):
    p=subprocess.Popen(['node','server.js'],cwd=cwd,env={**env,'PORT':str(PORT)},stdout=subprocess.PIPE)
    try:
        assert p.stdout.readline().strip()==b'EV GO ready'
        yield p
    finally:
        p.terminate()
        p.wait(timeout=10)

def inject(env):
    subprocess.run(['node','-e',"""
const {open}=require('./backend/mysql.cjs')
;(async()=>{const store=await open()
try{const {revision}=await store.current()
await store.change(revision,s=>{
  const d=s.trips.find(t=>t.id===902)
  for(let i=0;i<Number(process.env.TEST_SIZE);i++){
    const id=100000+i
    s.trips.push({...d,id,status:'Completed',date:'2024-01-01',driver:2,car:2})
    s.bookings.push({id,trip:id,owner:'Benchmark '+i,phone:'09910000000',source:'Office',date:'2024-01-01',status:'Confirmed',token:'fixture-'+id,riders:[{seat:'B1',name:'Passenger '+i,phone:'09910000000',pickup:'Market',drop:'Station',price:50000,discount:0,extra:0,paid:50000,cash:0,state:'dropped',refund:0}]})
    s.logs.unshift({text:'Archive row '+i,user:'Fixture',at:'2024-01-01'})
  }
})}finally{await store.close()}})()
"""],env={**env,'TEST_SIZE':os.getenv('TEST_SIZE','2000')},check=True)

def benchmark(cwd,env):
    with server(cwd,env):
        users=fixtures(PORT)
        o=users['office']
        def get(suffix='',token=''):
            r=Request(o.base+'/api/state?role=office'+suffix,headers={'X-EVGO-Sync':'1','X-EVGO-Pages':'1','X-EVGO-Base':token,'Accept-Encoding':'gzip'})
            with o.opener.open(r,timeout=20) as res:
                data=res.read()
                if res.headers.get('Content-Encoding')=='gzip':
                    import gzip
                    model=json.loads(gzip.decompress(data))
                else:model=json.loads(data)
                return len(data),model
        size,v=get()
        def poll(i):
            start=time.perf_counter()
            c=users[('office','passenger','driver')[i%3]]
            with c.opener.open(c.base+'/api/state?role='+c.role+'&since='+str(v['revision']),timeout=20) as r:
                assert r.status==204
            return round((time.perf_counter()-start)*1000,2)
        with ThreadPoolExecutor(12) as pool:
            samples=list(pool.map(poll,range(180)))
        wall=time.perf_counter()
        users['passenger'].send('book',dict(trip=902,phone='09900000000',riders=[dict(seat='B1',name='Min',phone='09900000000',pickup='A',drop='B')],parcels=0,total=50000))
        ms=round(1000*(time.perf_counter()-wall))
        size2,v2=get('&since='+str(v['revision']),v.get('ticket',''))
        print(dict(build=cwd,initial=size,update=size2,p95=sorted(samples)[170],booking_ms=ms,patch='patch' in v2,requests=len(samples)),flush=True)
        if cwd=='.':
            assert 'patch' in v2 and size2<size*.35
            assert len(o.fetch('/api/directory?kind=bookings&q=Bench&role=office')['items'])==20

if __name__ == '__main__':
    with workspace() as env:
        inject(env)
        benchmark(os.getenv('TEST_BUILD','.'),env)
