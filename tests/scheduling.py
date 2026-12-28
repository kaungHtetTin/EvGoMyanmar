"""Two Node workers with one disposable MySQL database, real sessions and command receipts."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
import os, subprocess
from accounts import Client, fixtures
from db import workspace

os.chdir(Path(__file__).resolve().parent.parent)
today = datetime.now(timezone(timedelta(hours=6, minutes=30))).date()

def day(n):
    return (today+timedelta(days=n)).isoformat()

@contextmanager
def workers(env):
    children = []
    try:
        for port in (3141,3142):
            proc = subprocess.Popen(['node','server.js'],env={**env,'PORT':str(port)},stdout=subprocess.PIPE)
            children.append(proc)
            assert proc.stdout.readline().strip()==b'EV GO ready'
        yield
    finally:
        for proc in children:
            proc.terminate()
            proc.wait()

def model(key):
    return o.state()['model'][key]

def version():
    return o.state()['revision']

def race(*requests):
    with ThreadPoolExecutor(len(requests)) as workers:
        return list(workers.map(lambda pair:pair[0].state(pair[1],(200,409,422)),requests))

def booking(client,tid,seats,rev,request_id):
    phone='09900000000' if client==p else '09900000111'
    rows=[dict(name='Guest',phone=phone,seat=seat,pickup='One',drop='Two') for seat in seats]
    return dict(revision=rev,requestId=request_id,action='book',
        payload=dict(trip=tid,phone=phone,riders=rows,total=len(rows)*50000,parcels=0))

def phone_booking(tid,seat,rev,key,link=False):
    row=dict(name='Guest',phone='09900000000',seat=seat,pickup='A',drop='B',extra=0,canceled=False)
    return dict(revision=rev,action='saveBooking',requestId=key,payload=dict(total=50000,
        item=dict(id=0,trip=tid,riders=[row],owner='Phone sale',phone=row['phone'],linkBuyer=link)))

def publish(*trips,expected=200):
    result=o.send('publish',dict(trips=trips),expected)
    if expected==200:
        return result['result']

def new(tid=902,offset=5,time='23:00',duration=120):
    trip=next(x for x in model('trips') if x['id']==tid)
    return {**trip,'id':0,'date':day(offset),'time':time,'durationMinutes':duration}

def get(tid):
    return next(t for t in model('trips') if t['id']==tid)

def records(tid):
    return [b for b in model('bookings') if b['trip']==tid]

def feed():
    return p.fetch('/api/notifications?role=passenger')['items']

with workspace() as env:
    with workers(env):
        u=fixtures(3141)
        o,d,p=u['office'],u['driver'],u['passenger']
        q=Client(3142,'passenger')
        q.signup('09900000111')
        staff=Client(3142,'office')
        staff.login('admin@example.test')
        s=new()
        orig=version()
        for invalid in [dict(date=day(0),time='00:00'),dict(date='2029-02-29'),dict(time='24:00'),
                        dict(durationMinutes=-5),dict(durationMinutes=0),dict(durationMinutes=1.2)]:
            publish({**s,**invalid},expected=422)
        assert orig==version()
        tid=publish(s)
        publish(s,expected=422)
        publish(new(offset=6,time='00:59'),expected=422)
        adjacent=publish(new(offset=6,time='01:00'))
        publish({**get(adjacent),'time':'00:59'},expected=422)
        assert get(adjacent)['time']=='01:00'
        same_time=publish(new(900))
        publish({**get(same_time),'driver':1,'car':1},expected=422)
        publish({**new(900,9),'car':1},expected=422)
        assert get(same_time)['driver']==2
        count=len(model('trips'))
        publish(new(offset=4),s,expected=422)
        assert len(model('trips'))==count
        draft={**new(offset=4),'closed':[],'repeat':3}
        d.send('submit',draft,422)
        assert len(model('trips'))==count
        request=d.send('submit',{**draft,'repeat':1})['result']
        publish(new(offset=4),expected=422)
        publish({**get(request),'date':s['date']},expected=422)
        assert get(request)['status']=='Pending'
        publish(get(request))
        assert get(request)['status']=='Scheduled'
        o.send('cancelTripYes',dict(ref=request))
        publish(new(offset=4))
        print('Passed overnight, exact boundary, reassign, approval, cancellation, vehicle assignment and atomic repetitions.')

        rev=version()
        t=new(offset=8)
        results=race(*[(who,dict(revision=rev,requestId='publish-%s'%n,action='publish',payload=dict(trips=[t]))) for n,who in enumerate([staff,o])])
        assert sum('result' in x for x in results)==1
        rev=version()
        a=booking(p,tid,['B1'],rev,'booking-B1')
        b=booking(q,tid,['B2'],rev,'booking-B2')
        res=race((p,a),(q,b))
        assert all('result' in x for x in res), [x.get('error') for x in res]
        assert len(records(tid))==2 and version()==rev+2
        bid=res[0]['result']
        rev=version()
        assert p.state(a)['result']==bid and version()==rev
        p.state({**a,'payload':{**a['payload'],'total':999}},409)
        assert version()==rev and len(feed())==1
        res=race((p,booking(p,tid,['C1'],rev,'same-p-01')),(q,booking(q,tid,['C1'],rev,'same-q-01')))
        assert sum('result' in x for x in res)==1
        assert 'Seat C1' in next(x['error'] for x in res if 'error' in x)
        assert len(records(tid))==3
        p.state(booking(p,tid,['C2','B1'],version(),'multi-001'),409)
        assert len(records(tid))==3
        rev=version()
        res=race((p,booking(p,tid,['C2'],rev,'C2-person')),(staff,phone_booking(tid,'C3',rev,'C3-office',True)))
        assert all('result' in x for x in res)
        assert len(records(tid))==5
        linked=next(x for x in records(tid) if x['id']==res[1]['result'])
        assert linked['source']=='Office' and linked['accountId']==p.state()['me']['id']
        assert sum(b['id']==linked['id'] for b in p.state()['model']['bookings'])==1
        print('Passed different seats 2/2, same seat 1/2, no partial reservation, concurrent linked Office booking.')
        rev=version()
        res=race((q,booking(q,adjacent,['B2'],rev,'passenger-B2')),(o,phone_booking(adjacent,'B2',rev,'office-B2')))
        assert len(records(adjacent))==1 and sum('result' in x for x in res)==1
        rev=version()
        res=race((staff,phone_booking(adjacent,'C1',rev,'office-C1')),(o,phone_booking(adjacent,'C2',rev,'office-C2')))
        assert len({x['result'] for x in res})==2
        rev=version()
        retry=booking(p,adjacent,['B1'],rev,'retry-00001')
        first,second=race((p,retry),(p,retry))
        assert first['result']==second['result'] and version()==rev+1
        assert len(records(adjacent))==4
        o.send('rejectBook',dict(ref=bid))
        assert p.state(a)['result']==bid and len(records(tid))==5
        new_b=p.state(booking(p,tid,['B1'],version(),'fresh-00001'))['result']
        assert new_b!=bid
        o.send('accept',dict(ref=new_b))
        o.send('cancelYes',dict(ref=str(new_b)+'-B1'))
        o.state(phone_booking(tid,'B1',version(),'replacement-B1'))
        publish({**get(tid),'prices':{**s['prices'],'B1':0}},expected=422)
        reprice=get(adjacent)
        rev=version()
        stale=booking(q,adjacent,['C3'],rev,'stale-0001')
        publish({**reprice,'prices':{**reprice['prices'],'C3':60000}})
        q.state(stale,409)
        q.state({**stale,'revision':version()},409)
        assert len(records(adjacent))==4
        print('Passed office races, retry, rejection and cancellation release, pending lock, stale fare and closed seats.')
        transfer=dict(revision=version(),requestId='office-cash-01',action='saveCash',payload={})
        cash_bid=first['result']
        o.send('accept',dict(ref=cash_bid))
        transfer.update(revision=version(),payload=dict(ref=str(cash_bid)+'-B1',amount=4000,reason='Received once'))
        o.state(transfer)
        saved=version()
        logs=len(model('logs'))
        notices=len(feed())
    with workers(env):
        assert p.state(retry)['result']==cash_bid
        o.state(transfer)
        assert version()==saved and len(model('logs'))==logs and len(feed())==notices
        assert len(records(adjacent))==4
        print('Persisted booking and cash receipts across restart. No duplicate writes, activity or notifications.')
