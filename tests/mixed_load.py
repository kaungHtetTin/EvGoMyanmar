"""Mixed read/write load only on a disposable loopback MySQL database, never the live domain."""
from accounts import fixtures,Client
from db import workspace
import base64,os,time,scale
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Event

scale.PORT=3235
os.environ.setdefault('TEST_SIZE','2000')
clients=int(os.getenv('TEST_CLIENTS','30'))
duration=int(os.getenv('TEST_SECONDS','60'))
headers={'X-EVGO-Sync':'1','X-EVGO-Pages':'1'}
with workspace() as env:
    scale.inject(env)
    with scale.server('.',env):
        users=fixtures(scale.PORT)
        o,d,p=[users[k] for k in ['office','driver','passenger']]
        initial=o.fetch('/api/operations')['dbMB']
        print('Local MySQL MB',initial,'extra bookings',os.environ['TEST_SIZE'],'clients',clients)
        done=Event()
        def worker(i):
            source=list(users.values())[i%3]
            c=Client(scale.PORT,source.role)
            for cookie in source.jar:c.jar.set_cookie(cookie)
            times=[]
            counter=0
            latest=o.state()['revision'] if i==0 else None
            token=''
            while not done.is_set():
                now=time.monotonic()
                if counter%5==1:
                    c.fetch('/api/notifications?role='+c.role)
                elif i==0 and latest and counter%3==2:
                    c.fetch('/api/reports?kind=commission&start=2020-01-01&end=2099-01-01&revision='+str(latest),status=(200,409))
                else:
                    path='/api/state?role='+c.role
                    if latest:path+='&since='+str(latest)
                    data=c.fetch(path,headers={**headers,'X-EVGO-Base':token},status=(200,204))
                    if data:
                        latest=data['revision']
                        token=data.get('ticket','')
                times.append(1000*(time.monotonic()-now))
                counter+=1
                done.wait(3+i*.012)
            return times
        with ThreadPoolExecutor(clients) as pool:
            jobs=[pool.submit(worker,i) for i in range(clients)]
            start=time.monotonic()
            try:
                time.sleep(1)
                rider=dict(seat='B1',name='Test',phone='09900000000',pickup='A',drop='B')
                bid=p.send('book',dict(trip=902,phone=rider['phone'],riders=[rider],parcels=0,total=50000))['result']
                o.send('accept',dict(ref=bid))
                img='data:image/png;base64,'+base64.b64encode(Path('assets/leaflet/images/marker-icon.png').read_bytes()).decode()
                sid=p.send('transfer',dict(booking=bid,provider=1,amount=40000,proof=img))['model']['slips'][-1]['id']
                o.send('verify',dict(ref=sid,reference='MIX-001',amount=40000,matched=True,account='09000000300',provider=1))
                msg=dict(trip=902,booking=bid,seat='B1',amount=10000)
                session=d.send('goPick',msg)['result']['session']
                d.fetch('/api/location',dict(driver=1,trip=902,sequence=1,lat=16.84,lng=96.18,age=0,accuracy=5),headers={'X-EVGO-Session':session})
                for action in ['arrive','board','lock','start','dropYes','finishYes']:
                    time.sleep(.6)
                    d.send(action,msg)
                o.send('settleYes',dict(ids=[902],net=35000,advanceIds=[]))
                assert d.state()['model']['wallet']['net']==0
                time.sleep(max(0,duration-time.monotonic()+start))
            finally:done.set()
            times=sorted(t for job in jobs for t in job.result())
        health=o.fetch('/api/operations')
        print('Mixed workload seconds',round(time.monotonic()-start),'background requests',len(times),'p95 ms',round(times[int(.95*len(times))],1),{k:health[k] for k in ['requests','errors','limited','conflicts','queued','p95','rssMB']})
        assert health['ok'] and health['errors']==0 and health['limited']==0
