"""Run two Node processes against a single temporary MySQL database."""
import os
from pathlib import Path
import subprocess
import base64
import json
from urllib import request,error
from db import workspace
from accounts import fixtures

os.chdir(Path(__file__).resolve().parent.parent)
def start(port):
    child=subprocess.Popen(['node','server.js'],env={**env,'PORT':str(port)},stdout=subprocess.PIPE)
    children.append(child)
    assert child.stdout.readline().strip()==b'EV GO ready'
    return child

def fetch(path,port=3111,data=None,headers=None,status=200):
    if not path.startswith('/api/track'):
        cookie='; '.join(x.name+'='+x.value for client in accounts.values() for x in client.jar)
        headers={**(headers or {}),'Cookie':cookie}
    req=request.Request('http://127.0.0.1:'+str(port)+path,
        data=json.dumps(data).encode() if data else None, headers={'Content-Type':'application/json',**(headers or {})})
    try: resp=request.urlopen(req,timeout=8)
    except error.HTTPError as e: resp=e
    with resp:
        raw=resp.read()
        assert resp.status==status,(path,resp.status,raw[:100])
        return json.loads(raw) if resp.headers.get_content_type()=='application/json' else raw

def post(user,action,payload,port=3111):
    global rev
    r=fetch('/api/state?role='+user,port,dict(revision=rev,action=action,payload=payload))
    assert r['revision']==rev+1
    rev=r['revision']
    return r

children=[]
with workspace() as env:
    try:
        a=start(3111)
        b=start(3112)
        accounts=fixtures(3111)
        office='office&user=1'
        driver='driver&user=1'
        rider='passenger&user=09900000000'
        rev=fetch('/api/state?role='+office,3112)['revision']
        fetch('/package.json',status=404)
        fetch('/server.js',status=404)
        fetch('/.env',status=404)
        fetch('/backend/schema.sql',status=404)
        bid=post(rider,'book',dict(trip=902,owner='မောင်မောင်',phone='09900000000',
            riders=[dict(seat='B1',name='မောင်မောင်',phone='09900000000',pickup='ရန်ကုန်',drop='မန္တလေး')],parcels=0,total=50000))['result']
        booking=post(office,'accept',dict(ref=bid),3112)['model']['bookings'][-1]
        assert booking['riders'][0]['name']=='မောင်မောင်'
        token=booking['trackingLinks']['B1']
        picture=base64.b64encode(Path('assets/leaflet/images/marker-icon.png').read_bytes()).decode()
        post(rider,'transfer',dict(booking=bid,amount=5000,provider=1,proof='data:image/png;base64,'+picture))
        url=fetch('/api/state?role='+office,3112)['model']['slips'][-1]['image']
        clean=fetch(url,3112)
        assert url.startswith('/api/proofs/') and clean.startswith(b'RIFF') and clean[8:12]==b'WEBP'
        session=post(driver,'goPick',dict(trip=902))['result']['session']
        fix=dict(driver=1,trip=902,sequence=1,lat=16.84,lng=96.18,age=0,accuracy=5)
        fetch('/api/location',data=fix,headers={'X-EVGO-Session':session})
        a.terminate()
        a.wait()
        b.terminate()
        b.wait()
        start(3111)
        assert fetch('/api/track',headers={'X-EVGO-Link':token})['location']['lat']==16.84
        assert fetch(url)==clean
        fetch('/api/location',data=fix,headers={'X-EVGO-Session':session},status=409)
        post(driver,'gps',dict(trip=902,enabled=False))
        assert fetch('/api/track',headers={'X-EVGO-Link':token})['location']=={'state':'off'}
        print('Passed parallel workers, Burmese names, private proof storage, restart and GPS session checks.')
    finally:
        for child in children:
            if child.poll() is None:
                child.terminate()
                child.wait()
