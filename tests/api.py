from db import workspace
from accounts import fixtures,Client
import concurrent.futures
import contextlib
import json
import os
from pathlib import Path
import subprocess
from urllib import request, error

os.chdir(Path(__file__).resolve().parent.parent)
base = 'http://127.0.0.1:3102/'
def call(role, user, revision=None, action=None, payload=None, expect=200):
    body=dict(revision=revision+offset,action=action,payload=payload) if action else None
    return users[(role,user)].state(body,expect)
@contextlib.contextmanager
def run(db):
    env = dict(db, PORT='3102')
    proc = subprocess.Popen(['node','server.cjs'],env=env,stdout=subprocess.PIPE)
    try:
        assert proc.stdout.readline().strip()==b'EV GO ready'
        yield
    finally:
        proc.terminate()
        proc.wait()

def race(user):
    payload = dict(trip=902,owner='Sample',phone=user,riders=[dict(seat='B1',name='Min Thu',
                   phone=user,pickup='City A',drop='City B')],parcels=0,total=50000)
    return call('passenger',user,1,'book',payload,expect=(200,409))

with workspace() as db:
    with run(db):
        accounts=fixtures(3102)
        o=accounts['office']
        p2=Client(3102,'passenger')
        p2.signup('09900000002')
        users={('office',1):o,('office',2):o.activate('office',2),('office',3):o.activate('office',3),
               ('driver',1):accounts['driver'],('driver',2):o.activate('driver',2),
               ('passenger','09900000000'):accounts['passenger'],('passenger','09900000002'):p2}
        offset=o.state()['revision']-1
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            results = list(pool.map(race,['09900000000','09900000002']))
        success, = [r for r in results if 'result' in r]
        conflict, = [r for r in results if 'error' in r]
        bid = success['result']
        assert 'Seat B1' in conflict['error']
        assert not call('driver',1)['model']['trips'][0]['riders']
        call('driver',1,2,'goPick',dict(trip=902),422)
        call('office',3,2,'accept',dict(ref=bid),403)
        call('office',2,2,'accept',dict(ref=bid))
        call('office',1,3,'settleYes',dict(ids=[902],net=-5000,advanceIds=[]),422)
        call('driver',2,3,'goPick',dict(trip=902),422)
        msg = dict(trip=902,booking=bid,seat='B1',amount=50000)
        for i,action in enumerate(['goPick','arrive','board','lock']):
            call('driver',1,i+3,action,msg)
        call('driver',1,7,'lock',msg,422)
        for i,action in enumerate(['start','dropYes','finishYes']):
            call('driver',1,i+7,action,msg)
        call('office',1,10,'settleYes',dict(ids=[902],net=-5000,advanceIds=[]))
        call('office',1,11,'saveCash',dict(ref=str(bid)+'-B1',amount=20,reason='correction'),422)
    with run(db):
        snapshot = call('driver',1)
        assert snapshot['revision']==11+offset
        trip=snapshot['model']['trips'][0]
        assert trip['batch'] and trip['riders'][0]['cash']==50000
        call('office',1,11,'reopenYes',dict(ref=trip['batch'],reason='Reconcile'))
        assert call('driver',1)['model']['trips'][0]['batch']==0
        print('Passed concurrency, permissions, locked cash, settlement, restart and reopen.')
