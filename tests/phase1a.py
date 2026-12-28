"""Clean MySQL and three Chromium roles. No external payments or GPS needed."""
import os,subprocess,datetime,base64,shutil
from pathlib import Path
os.chdir(Path(__file__).resolve().parent.parent)
from db import workspace
from accounts import Client
from playwright.sync_api import sync_playwright
def model(c): return c.state()['model']
def photo(name):return 'data:image/png;base64,'+base64.b64encode(Path('assets/leaflet/images/'+name+'.png').read_bytes()).decode()
def signup(o,d,p,env):
 o.login(env['EVGO_ADMIN_EMAIL'])
 d.signup('09977111111','Check driver')
 p.signup('09977772222','Check passenger')
 for cat in ['licence','nrc']:
  d.send('uploadFile',dict(category=cat,owner=1,image=photo('marker-icon')))
  doc=next(x for x in model(o)['files'] if x['category']==cat)
  o.send('reviewFile',dict(id=doc['id'],status='Verified'))
 drivers=model(o)['drivers']
 drivers[0]['status']='Approved'
 o.send('approve',dict(ref=1,changes=dict(drivers=drivers)))
 o.send('saveCar',dict(ref=0,changes=dict(cars=[dict(id=1,model='EV',plate='CAR01',color='White',rows=[1,2],active=True)])))
 drivers[0]['car']=1
 o.send('updateDriver',dict(ref=1,changes=dict(drivers=drivers)))
 o.send('saveMethod',dict(changes=dict(methods=[dict(id=1,name='Office transfer',account='Test',phone='09900002000',active=True)])))
def schedule(offset,driver=1,status=200):
    day=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=6.5))).date()+datetime.timedelta(days=offset)
    rec=dict(driver=driver,car=driver,date=day.isoformat(),time='08:00',prices=dict(A1=50000,B1=50000,B2=50000),**{'from':'Yangon','to':'Mandalay'})
    return o.send('publish',dict(trips=[rec]),status).get('result')
def book(tid,seats=('B1',),status=200):
    rows=[dict(seat=x,name='Test rider',phone='09977772222',pickup='A',drop='B') for x in seats]
    return p.send('book',dict(trip=tid,phone=rows[0]['phone'],riders=rows,parcels=0,total=50000*len(rows)),status).get('result')
def payment(bid,photoName='layers',amount=12000):
    return p.send('transfer',dict(booking=bid,provider=1,amount=amount,proof=photo(photoName)))['model']['slips'][-1]
def verify(s,ref,status=200):
    o.send('verify',dict(ref=s['id'],amount=s['amount'],provider=1,account=s['account'],matched=True,reference=ref),status)
def row(client,booking):
    return next(x for x in model(client)['bookings'] if x['id']==booking)
def trip(client,tid):
    return next(x for x in model(client)['trips'] if x['id']==tid)
def page(client,query=''):
    width=1280 if client==o else 390
    tab=browser.new_page(viewport={'width':width,'height':860})
    tab.set_default_timeout(12000)
    tab.on('pageerror',lambda err:errors.append(err.stack))
    client.attach(tab)
    tab.goto(client.base+'/'+client.role+'/'+query)
    tab.wait_for_selector('.syncbar')
    assert tab.evaluate('document.documentElement.scrollWidth<=innerWidth')
    return tab
def wait(tab,expr):
    for _ in range(150):
        if tab.evaluate(expr):return
        tab.wait_for_timeout(100)
    raise AssertionError((expr,errors,tab.inner_text('body')[-450:]))
def click(tab,key):
    scope='dialog[open] ' if tab.locator('dialog[open]').count() else ''
    tab.locator(scope+'[data-act="'+key+'"]:visible').first.click()
    wait(tab,'!live.busy')
    assert not errors,errors
def review(status):
    doc=next(x for x in model(o)['files'] if x['category']=='licence' and x['owner']==1)
    o.send('reviewFile',dict(id=doc['id'],status=status,note='Check current validity'))
def start(offset,amount=10000):
    t=schedule(offset)
    b=book(t)
    o.send('accept',dict(ref=b))
    msg=dict(trip=t,booking=b,seat='B1',amount=amount)
    session=d.send('goPick',msg)['result']['session']
    for action in ['arrive','board','lock','start']:d.send(action,msg)
    return t,b,msg,session
def payments():
    t=schedule(1)
    b=book(t)
    s=payment(b)
    o.send('rejectBook',dict(ref=b))
    assert model(o)['slips'][-1]['status']=='Pending'
    assert 'B1' not in trip(p,t)['taken']
    pp=page(p,'?booking='+str(b))
    assert 'Transfer under review' in pp.inner_text('body')
    oo=page(o,'?slip='+str(s['id']))
    assert 'Cancelled seats' in oo.inner_text('dialog')
    oo.fill('#reference','TX-113')
    oo.check('#matched')
    click(oo,'verify:'+str(s['id']))
    verify(s,'TX-113',422)
    ref=str(b)+'-B1'
    assert row(p,b)['riders'][0]['refundTarget']==12000
    click(oo,'refund:'+ref)
    oo.fill('#amt','5000')
    oo.fill('#reference','RF-501')
    click(oo,'saveRefund:'+ref)
    assert oo.input_value('#amt')=='7000'
    wait(pp,"B.refundRows[0]?.refund===5000")
    assert '7,000 MMK' in pp.inner_text('body')
    oo.fill('#reference','RF-502')
    click(oo,'saveRefund:'+ref)
    wait(pp,"B.refundRows[0]?.refundDone")
    assert row(p,b)['riders'][0]['refund']==12000
    pp.close()
    oo.close()
    b=book(t)
    s=payment(b,'layers-2x')
    o.send('cancelTripYes',dict(ref=t,reason='Vehicle unavailable'))
    o.send('retrySlip',dict(ref=s['id']),422)
    o.send('rejectSlip',dict(ref=s['id']),422)
    o.send('rejectSlip',dict(ref=s['id'],reason='No bank deposit'))
    assert row(p,b)['riders'][0]['refundTarget']==0
    t=schedule(2)
    b=book(t,['B1','B2'])
    o.send('accept',dict(ref=b))
    s=payment(b,'marker-shadow',65000)
    o.send('cancelYes',dict(ref=str(b)+'-B1',reason='Change'))
    verify(s,'TX-113',422)
    verify(s,'TX-114')
    a,c=row(p,b)['riders']
    assert a['refundTarget']==50000 and c['paid']==15000 and trip(p,t)['taken']==['B2']
    assert trip(d,t)['riders'][0]['paid']==15000
    print('PASS pending proof, release, verify after decline, staged refund, non-receipt and partial seat cancellation')
def eligibility():
    t=schedule(3)
    b=book(t)
    o.send('accept',dict(ref=b))
    another=book(t,['B2'])
    old=row(p,b)['ticketNo']
    for status in ('Rejected','Re-upload'):
        review(status)
        assert model(d)['driver']['documentHold']
        assert trip(p,t)['onHold'] and not trip(p,t)['bookable']
        d.send('goPick',dict(trip=t),422)
        schedule(4,status=422)
        o.send('accept',dict(ref=another),422)
        book(t,['A1'],422)
        assert row(p,b)['ticketNo']==old
        review('Verified')
    uid=d.auth('me')['id']
    o.auth('toggle',dict(revision=o.state()['revision'],id=uid,enabled=False))
    d.state(status=401)
    assert trip(p,t)['onHold'] and model(o)['drivers'][0]['accountDisabled']
    o.send('accept',dict(ref=another),422)
    book(t,['A1'],422)
    schedule(4,status=422)
    o.auth('toggle',dict(revision=o.state()['revision'],id=uid,enabled=True))
    d.login('09977111111','test-passenger-password')
    assert trip(p,t)['bookable']
    review('Re-upload')
    d.send('uploadFile',dict(category='licence',owner=1,image=photo('marker-icon-2x')))
    assert model(d)['driver']['documentHold']
    review('Verified')
    assert trip(p,t)['bookable']
    o.send('accept',dict(ref=another))
    assert any(x['code']=='tripHeld' for x in o.fetch('/api/notifications?role=office')['items'])
    print('PASS licence rejection, re-upload, account disable, existing ticket, notifications and restoration')
def cash():
    for idx,payer in enumerate(['Driver','Office']):
        t,b,msg,_=start(5+idx)
        oo=page(o,'?trip='+str(t))
        click(oo,'cancelTrip:'+str(t))
        oo.fill('#reason','Vehicle unavailable')
        oo.select_option('#source','Driver')
        click(oo,'cancelTripYes:'+str(t))
        oo.close()
        assert model(d)['recoveries'][-1]['waiting']
        ref=str(b)+'-B1'
        oo=page(o,'?booking='+str(b))
        click(oo,'refund:'+ref)
        oo.select_option('#refundPayer',payer)
        oo.fill('#reference','RC-'+payer)
        click(oo,'saveRefund:'+ref)
        oo.close()
        o.send('saveRefund',dict(ref=ref,payer=payer,amount=1,reference='extra'),422)
        assert row(p,b)['riders'][0]['refund']==10000
        due=10000 if payer=='Office' else 0
        assert model(d)['wallet']['net']==-due
        dd=page(d)
        click(dd,'earn')
        assert 'Due to office' in dd.inner_text('body')
        if due:
            oo=page(o,'#settlements')
            assert '10,000' in oo.inner_text('main')
            click(oo,'settle')
            click(oo,'settleYes')
            wait(dd,'S.wallet.net===0')
            assert model(o)['batches'][-1]['amount']==-10000
            assert model(d)['recoveries'][-1]['batch']
            o.send('settleYes',dict(ids=[],driver=1,recoveryTrips=[t],net=-10000,advanceIds=[]),422)
            oo.close()
        dd.close()
    print('PASS road cancellation in Office, two refund payers, Driver ledger, Passenger refund, single cash recovery')
def handoff():
    alt=Client(3158,'driver')
    alt.signup('09977222222','Replacement')
    for cat in ['licence','nrc']:
        alt.send('uploadFile',dict(category=cat,owner=2,image=photo('marker-icon')))
        doc=next(x for x in model(o)['files'] if x['category']==cat and x['owner']==2)
        o.send('reviewFile',dict(id=doc['id'],status='Verified'))
    drivers=model(o)['drivers']
    drivers[-1]['status']='Approved'
    o.send('approve',dict(ref=2,changes=dict(drivers=drivers)))
    cars=model(o)['cars']
    cars.append(dict(id=2,model='EV',plate='CAR02',color='Black',rows=[1,2],active=True))
    o.send('saveCar',dict(ref=0,changes=dict(cars=cars)))
    drivers[-1]['car']=2
    o.send('updateDriver',dict(ref=2,changes=dict(drivers=drivers)))
    t,b,msg,session=start(7,50000)
    old=row(p,b)
    link=old['trackingLinks']['B1']
    def fix(status):
        d.fetch('/api/location',dict(trip=t,driver=1,lat=16.8,lng=96.15,accuracy=10,age=0,sequence=1),status,{'X-EVGO-Session':session})
    def guest(token,status=200):
        return p.fetch('/api/track',None,status,{'X-EVGO-Link':token})
    fix(200)
    assert guest(link)['location']['state']=='live'
    pp=page(p,'?booking='+str(b))
    dd=page(d,'?trip='+str(t))
    conflict=schedule(7,2)
    o.send('reassign',dict(ref=t,driver=2,reason='Breakdown'),422)
    o.send('cancelTripYes',dict(ref=conflict))
    review('Rejected')
    wait(pp,'B.onHold')
    wait(dd,"view==='verify'")
    assert 'Trip on hold' in pp.inner_text('body') and 'Trips on hold' in dd.inner_text('body')
    assert guest(link)['location']['state']=='off'
    for action in ['dropYes','lock','gps']:
        d.send(action,{**msg,'enabled':True},422)
    fix(403)
    oo=page(o,'?trip='+str(t))
    assert 'On hold' in oo.inner_text('dialog')
    click(oo,'reassign:'+str(t))
    oo.fill('#reason','Breakdown')
    click(oo,'reassignYes:'+str(t))
    wait(pp,'B.driverId===2 && !B.onHold')
    assert 'CAR02' in pp.inner_text('body')
    guest(link,404)
    new=row(p,b)
    assert new['ticketNo']!=old['ticketNo'] and new['receiptNo']==old['receiptNo']
    assert guest(new['trackingLinks']['B1'])['location']['state']=='off'
    review('Verified')
    wait(dd,'!S.trips.some(x=>x.id==='+str(t)+')')
    assert not any(x['id']==t for x in model(d)['trips'])
    fix(403)
    d.send('dropYes',msg,422)
    other=page(alt,'?trip='+str(t))
    assert other.evaluate("D.stage==='road' && D.riders[0].state==='boarded' && D.riders[0].cash===50000")
    for action in ['dropYes','finishYes']:alt.send(action,msg)
    assert model(alt)['wallet']['net']==45000
    assert model(d)['wallet']['net']==-50000
    o.send('settleYes',dict(ids=[t],net=45000,advanceIds=[]))
    for tab in [pp,dd,oo,other]:tab.close()
    t2,b2,msg2,_=start(8,50000)
    for action in ['dropYes','finishYes']:d.send(action,msg2)
    data=dict(ids=[t2],driver=1,net=-55000,advanceIds=[],recoveryTrips=[t])
    batch=o.send('settleYes',data)['result']
    assert model(d)['wallet']['net']==0
    o.send('reopenYes',dict(ref=batch,reason='Review'))
    o.send('settleYes',data,422)
    o.send('settleYes',dict(ids=[t2],net=0,advanceIds=[]))
    assert model(d)['wallet']['net']==0
    print('PASS active hold, conflict, replacement, ticket and link rotation, GPS revocation, collector split, batch reopen')
def mixed():
    t,b,msg,_=start(10)
    s=payment(b,'marker-icon-2x')
    ref=str(b)+'-B1'
    o.send('cancelTripYes',dict(ref=t),422)
    o.send('cancelTripYes',dict(ref=t,reason='Road closure'))
    o.send('saveRefund',dict(ref=ref,payer='Driver',amount=4000,reference='Mixed-1'))
    verify(s,'TX-Mixed')
    assert row(p,b)['riders'][0]['refundTarget']==22000
    data=dict(ids=[],driver=1,net=-6000,advanceIds=[],recoveryTrips=[t])
    o.send('settleYes',data,422)
    o.send('saveRefund',dict(ref=ref,payer='Driver',amount=6001,reference='Mixed-2'),422)
    o.send('saveRefund',dict(ref=ref,payer='Office',amount=18000,reference='Mixed-3'))
    assert row(p,b)['riders'][0]['refund']==22000
    assert model(d)['wallet']['net']==-6000
    replay=dict(action='settleYes',revision=o.state()['revision'],requestId='mixed-cash-001',payload=data)
    first=o.state(replay)
    second=o.state(replay)
    assert first['result']==second['result'] and first['revision']==second['revision']
    assert model(d)['wallet']['net']==0
    print('PASS emergency with pending proof, split payers, collection limit, premature settlement and lost-response replay')
errors=[]
with workspace() as env, sync_playwright() as pp:
    env.update(PORT='3158',EVGO_SEED='clean')
    s=subprocess.Popen(['node','server.js'],env=env,stdout=subprocess.PIPE)
    try:
        assert s.stdout.readline().strip()==b'EV GO ready'
        browser=pp.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
        o,d,p=[Client(3158,k) for k in ('office','driver','passenger')]
        signup(o,d,p,env)
        payments()
        eligibility()
        cash()
        handoff()
        mixed()
        assert not errors,errors
        browser.close()
    finally:
        s.terminate()
        s.wait()
