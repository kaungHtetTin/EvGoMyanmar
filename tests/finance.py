"""EV GO finance regression. Disposable MySQL, real HTTP accounts and encrypted proof storage."""
import base64
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path

from accounts import fixtures, Client
from db import workspace

os.chdir(Path(__file__).resolve().parent.parent)
port = 3136

@contextmanager
def server(env):
    proc = subprocess.Popen(['node','server.js'], env={**env,'PORT':str(port)},stdout=subprocess.PIPE)
    try:
        assert proc.stdout.readline().strip() == b'EV GO ready'
        yield
    finally:
        proc.terminate()
        proc.wait()

def png(name):
    raw = Path('assets/leaflet/images/'+name+'.png').read_bytes()
    return 'data:image/png;base64,' + base64.b64encode(raw).decode()

def model(client):
    return client.state()['model']

def model_phone(user):
    return user.state()['me']['phone']

def booking(trip, seat='B1', user=None):
    user = user or p
    rider = dict(seat=seat, name='Min Thu', phone='09900000000', pickup='A', drop='B')
    return user.send('book',dict(trip=trip,phone=model_phone(user),riders=[rider],parcels=0,total=50000))['result']

def row(bid):
    return next(x for x in model(o)['bookings'] if x['id']==bid)['riders'][0]

def transfer(bid, img, amount, user=None, status=200):
    result=(user or p).send('transfer',dict(booking=bid,provider=1,amount=amount,proof=img),status)
    if status==200:
        return result['model']['slips'][-1]['id']

def verify(sid, ref, expected_amount, status=200, **overrides):
    data=dict(ref=sid,reference=ref,amount=expected_amount,matched=True,account='09000000300',provider=1)
    return o.send('verify',{**data,**overrides},status)

def race(action,payload):
    rev=o.state()['revision']
    def post(_):
        return o.state(dict(action=action,revision=rev,payload=payload),(200,409))
    with ThreadPoolExecutor(2) as pool:
        pair=list(pool.map(post,range(2)))
    assert len([r for r in pair if 'error' in r])==1
    assert o.state()['revision']==rev+1

with workspace() as env:
    with server(env):
        users=fixtures(port)
        o,d,p=users['office'],users['driver'],users['passenger']
        clerk=o.activate('office',2)
        other=Client(port,'passenger')
        other.signup('09999999111')
        bid=booking(902)
        o.send('accept',dict(ref=bid))
        ref=str(bid)+'-B1'
        alt=booking(899,'B2',other)
        first=png('marker-icon')
        sid=transfer(bid,first,4000)
        rev=o.state()['revision']
        transfer(alt,first,4000,other,422)
        o.send('send',dict(ref=alt,slip=dict(provider=1,amount=4000,image=first)),422)
        verify(sid,'',4000,422)
        verify(sid,'TX-001',4000,422,matched=False)
        verify(sid,'TX-001',4000,422,account='other')
        verify(sid,'TX-001',4000,422,provider=2)
        verify(sid,'TX-001',4000,422,amount=4001)
        assert rev==o.state()['revision']
        verify(sid,'TX-001',4000)
        verify(sid,'TX-001',4000,422)
        transfer(bid,first,4000,status=422)
        saved=o.fetch('/api/proofs/'+str(sid))
        transfer(bid,'data:image/webp;base64,'+base64.b64encode(saved).decode(),4000,status=422)
        sid2=transfer(bid,png('marker-icon-2x'),36000)
        rev=o.state()['revision']
        verify(sid2,' tx ၀၀၁ ',36000,422)
        assert rev==o.state()['revision'] and row(bid)['paid']==4000
        o.send('retrySlip',dict(ref=sid2))
        sid3=transfer(bid,png('marker-icon-2x'),36000)
        verify(sid3,'TX-002',36000)
        assert row(bid)['paid']==40000
        print('Proof ownership, download replay, receiver, normalized reference, failed transaction rollback and retry passed')
        msg=dict(trip=902,booking=bid,seat='B1',amount=10000)
        for a in ['goPick','arrive','board','lock','start','dropYes','finishYes']:
            d.send(a,msg)
        clerk.send('saveCash',dict(ref=ref,amount=9000,reason='test'),403)
        o.send('saveCash',dict(ref=ref,amount=9000,reason=''),422)
        o.send('saveCash',dict(ref=ref,amount=9000,reason='Correction 8123'))
        audit=model(o)['logs'][0]
        assert audit['actorId']==o.state()['me']['id'] and audit['details']==dict(trip=902,booking=bid,seat='B1',before=10000,after=9000,reason='Correction 8123')
        assert 'logs' not in model(d) and not model(clerk)['logs']
        assert model(d)['wallet']['available']==35100
        d.send('request',dict(amount=30000))
        assert model(d)['wallet']['available']==5100
        clerk.send('payOutYes',dict(ref=1),403)
        o.send('payOutYes',dict(ref=1,changes=dict(payouts=[])))
        o.send('payOutYes',dict(ref=1),422)
        d.send('request',dict(amount=30000),422)
        assert model(d)['wallet']['available']==5100
        d.send('request',dict(amount=5100))
        d.send('request',dict(amount=1),422)
        o.send('rejectPayout',dict(ref=2))
        assert 'passenger' in o.send('settleYes',dict(ids=[902],net=35100,advanceIds=[]),422)['error']
        o.send('saveCash',dict(ref=ref,amount=10000,reason='Collected remaining 1000'))
        assert 'reserved' in o.send('settleYes',dict(ids=[902],net=35000,advanceIds=[]),422)['error']
        o.send('payOutPaid',dict(ref=1,reference=''),422)
        race('payOutPaid',dict(ref=1,reference='CASH-071'))
        assert model(d)['wallet']['available']==5000
        assert d.fetch('/api/notifications?role=driver')['items'][0]['code']=='payoutPaid'
        o.send('settleYes',dict(ids=[902],net=35000,advanceIds=[]),422)
        o.send('settleYes',dict(ids=[902,902],net=5000,advanceIds=[1]),422)
        race('settleYes',dict(ids=[902],net=5000,advanceIds=[1]))
        batch=model(o)['batches'][-1]
        assert batch['amount']==5000 and batch['paid']==30000 and batch['advanceIds']==[1]
        assert model(o)['payouts'][0]['batch']==batch['id']
        o.send('payOutPaid',dict(ref=1,reference='CASH-072'),422)
        o.send('reopenYes',dict(ref=batch['id'],reason='Review 001'))
        assert model(d)['wallet']['available']==0
        d.send('request',dict(amount=1),422)
        o.send('settleYes',dict(ids=[902],net=35000,advanceIds=[]),422)
        o.send('settleYes',dict(ids=[902],net=0,advanceIds=[]))
        assert model(o)['batches'][-1]['amount']==0
        print('35,100 - 30,000 = 5,100, unpaid hold, final 5,000, concurrent approval/payment, reopen and audit passed')
        alt2=booking(899)
        verify(transfer(alt2,png('layers'),12000),'TX-003',12000)
        verify(transfer(alt,png('layers-2x'),8000,other),'TX-004',8000)
        r2=str(alt2)+'-B1'
        r3=str(alt)+'-B2'
        o.send('cancelYes',dict(ref=r3,source='Driver',deduction=2000,reason='Policy'),422)
        o.send('cancelYes',dict(ref=r3,source='Passenger',deduction=2000,reason='Policy'))
        assert row(alt)['refundTarget']==6000
        o.send('cancelTripYes',dict(ref=899,source='Driver',reason='Breakdown'))
        assert row(alt2)['refundTarget']==12000 and row(alt2)['cancelSource']=='Driver'
        for n in [0,-1,12001,1.5]:
            o.send('saveRefund',dict(ref=r2,amount=n,reference='R-010'),422)
        race('saveRefund',dict(ref=r2,amount=5000,reference='R-010'))
        assert not row(alt2)['refundDone'] and row(alt2)['refund']==5000
        o.send('saveRefund',dict(ref=r2,amount=5000,reference='r 010'),422)
        o.send('saveRefund',dict(ref=r2,amount=7001,reference='R-011'),422)
    with server(env):
        assert not row(alt2)['refundDone'] and row(alt2)['refund']==5000
        o.send('saveRefund',dict(ref=r2,amount=7000,reference='R-011'))
        assert row(alt2)['refundDone'] and row(alt2)['refund']==12000
        assert len(row(alt2)['refunds'])==2
        assert model(o)['logs'][0]['details']['remaining']==0
        o.send('saveRefund',dict(ref=r2,amount=1,reference='R-012'),422)
        assert [x['details']['amount'] for x in p.fetch('/api/notifications?role=passenger')['items'] if x['code']=='refund']==[7000,5000]
        assert any(x.get('details',{}).get('reason')=='Correction 8123' for x in model(o)['logs'])
        print('12,000 = 5,000 + 7,000, refund history, policy, restart and private notifications passed')
        trips=[x['id'] for x in model(o)['trips'] if x['driver']==2 and x['status']=='Completed' and not x['batch']]
        assert len(trips)>1
        otherDriver=o.activate('driver',2)
        net=model(otherDriver)['wallet']['net']
        o.send('settleYes',dict(ids=trips,advanceIds=[],net=net))
        assert model(otherDriver)['wallet']['net']==0
        print('Grouped settlement passed',len(trips))
