"""Passenger directory and access checks against disposable MySQL and Chromium."""
import shutil
from urllib.parse import urlencode
from playwright.sync_api import sync_playwright, expect
import scale, finance_ui as ui
from accounts import fixtures, Client
from db import workspace

ui.port = scale.PORT = 3251
click=ui.click
path='/api/auth/passengers?role=office'
password='test-temporary-password'

def get(who=None,code=200,**args):
    return (who or o).fetch(path+'&'+urlencode(args),status=code)

def change(op,who=None,code=200,**args):
    return (who or o).auth('passengers',{'op':op,'revision':o.state()['revision'],**args},code)

def one(value):
    page=get(q=value)
    assert page['count']==1,page
    return page['items'][0]

def grant(*actions):
    roles=o.state()['model']['roles']
    roles[1]['access']=['people',*actions]
    o.send('saveRole',dict(changes=dict(roles=roles)))

with workspace() as env:
  with scale.server('.',env), sync_playwright() as play:
    ui.accounts=fixtures(ui.port)
    o,p,d=(ui.accounts[k] for k in ('office','passenger','driver'))
    staff=o.activate('office',2)
    for client in (d,p):
        client.auth('passengers',status=403)
        client.auth('passengers',dict(op='guest'),403)
    get(o.activate('office',3),403)
    assert 'spent' not in get(staff)['items'][0]
    change('guest',who=staff,code=403)
    staff.send('changeUser',dict(changes=dict(blocked={})),403)
    grant('user')
    for op in ('archive','restore','register','convert','reset'): change(op,staff,403)
    tel='09712345678'
    change('guest',staff,name='Single guest',phone=tel)
    guest=one(tel)
    assert guest['kind']=='Guest'
    change('guest',code=422,name='Duplicate',phone='၀၉၇၁၂၃၄၅၆၇၈')
    change('register',code=422,name='Duplicate',phone='+95 9 712 345 678')
    new=Client(ui.port,'passenger')
    new.signup('+959712345678','New account','NEW@example.test')
    account=one(tel)
    assert account==one('new@example.test') and account['kind']=='Registered' and account['trips']==0
    assert not get(kind='Guest',q=tel)['items']
    change('edit',staff,403,key=account['key'],name='No',phone='09911112222')
    stale=get()['revision']
    temp=Client(ui.port,'passenger')
    temp.signup('','Email only','email@example.test')
    key=one('email@example.test')['key']
    change('edit',code=409,revision=stale,key=key)
    change('status',key=key,status='Suspended')
    temp.state(status=401)
    change('archive',key=key,reason='Duplicate applicant')
    assert not get(q='email@example.test')['items']
    assert not any(x['email']=='email@example.test' for x in o.auth('users')['users'])
    o.auth('toggle',dict(revision=o.state()['revision'],id=int(key[1:]),enabled=True),422)
    change('restore',key=key)
    assert one('Email only')['status']=='Suspended'
    change('status',key=key,status='Active')
    temp.login('email@example.test','test-passenger-password')
    print('PASS registration, duplicates, role isolation, email-only and stale edits')
    rider=dict(name='Guest Rider',phone='၀၉၇၇၇၀၀၁၂၃၄',pickup='Home',drop='Hotel',seat='B1')
    buyerKey=account['key']
    bid=new.send('book',dict(trip=902,phone=tel,riders=[rider],parcels=0,total=50000))['result']
    o.send('accept',dict(ref=bid))
    guest=one('+959777001234')
    assert guest['balance']==0 and one(tel)['balance']==50000
    change('archive',code=422,key=guest['key'],reason='Open trip')
    change('archive',code=422,key=buyerKey,reason='Open trip')
    for a in ['goPick','arrive','board','lock','start','dropYes','finishYes']:
        d.send(a,dict(trip=902,booking=bid,seat='B1',amount=50000))
    assert one(tel)['spent']==50000 and one(tel)['balance']==0 and one(tel)['trips']==0
    assert one('Guest Rider')['trips']==1 and one('Guest Rider')['spent']==0
    change('edit',key=guest['key'],name='Renamed',phone='09777776666')
    assert one('Renamed')['trips']==1 and get(q='09777001234')['count']==0
    change('convert',key=one('Renamed')['key'],name='Guest Login',phone='09777776666',password=password,verification='in-person')
    promoted=one('Guest Login')
    assert promoted['kind']=='Registered' and promoted['trips']==1
    c=Client(ui.port,'passenger')
    assert c.login('09777776666',password)['temporary']
    c.auth('password',dict(current=password,password='traveller-password'))
    assert c.state()['model']['bookings']==[]
    c.auth('profile',dict(current='traveller-password',name='Traveller',phone='09777776667'))
    assert one('Traveller')['trips']==1 and not get(q='09777776666')['count']
    change('guest',phone='09777776666',name='New holder')
    assert one('New holder')['trips']==0
    change('edit',key=buyerKey,name='Office Edited',phone='09777776668',email='new@example.test')
    new.state(status=401)
    new.login('09777776668','test-passenger-password')
    assert new.state()['model']['bookings'][0]['id']==bid
    assert one('Office Edited')['spent']==50000
    change('status',key=promoted['key'],status='Banned')
    c.state(status=401)
    assert one('Traveller')['status']=='Banned'
    change('status',key=promoted['key'],status='Active')
    change('reset',code=422,key=buyerKey,password=password)
    change('reset',key=buyerKey,password=password,verification='callback')
    new.state(status=401)
    assert new.login('new@example.test',password)['temporary']
    assert not any('passengerData' in who.state()['model'] for who in (o,p,d,staff))
    assert not any(password in str(log) for log in o.state()['model']['logs'])
    print('PASS buyer vs rider, cash, conversion, phone reuse, reset, logout and durable ownership')
    ui.browser=play.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
    grant()
    ui.accounts['office']=staff
    viewer=ui.page('office','#people',1280)
    click(viewer,'pxView:'+buyerKey)
    assert not viewer.locator('[data-act="pxEdit"],[data-act="pxAdd"],[data-act="pxStatus"],[data-act="pxHistory:1"]').count()
    viewer.close()
    ui.accounts['office']=o
    tab=ui.page('office','#people',360)
    click(tab,'pxKind:1 pxView:'+buyerKey+' pxHistory:1')
    expect(tab.locator('dialog table')).to_contain_text('50,000 MMK')
    click(tab,'close pxAdd pxNew:1')
    tab.fill('#pxName','Mobile Account')
    tab.fill('#pxEmail','mobile@example.test')
    tab.select_option('#pxVerify','in-person')
    tab.fill('#pxPassword',password)
    click(tab,'pxSave:register')
    expect(tab.locator('#pxRows')).to_contain_text('Mobile Account')
    mobile=one('Mobile Account')['key']
    click(tab,'pxView:'+mobile+' pxEdit')
    tab.fill('#pxName','Updated Account')
    click(tab,'pxSave:edit pxView:'+mobile+' pxStatus')
    tab.select_option('#pxState','Suspended')
    click(tab,'pxSave:status pxView:'+mobile+' pxDelete')
    tab.fill('#pxReason','Archive test')
    click(tab,'pxSave:archive')
    tab.select_option('#filter','Archived')
    click(tab,'pxView:'+mobile+' pxRestore pxSave:restore')
    expect(tab.locator('#pxRows')).to_contain_text('Updated Account')
    assert one('Updated Account')['status']=='Suspended'
    click(tab,'pxAdd')
    tab.fill('#pxName','Mobile Guest')
    tab.fill('#pxPhone','09999999988')
    click(tab,'pxSave:guest pxKind:2')
    tab.fill('#query','Mobile Guest')
    click(tab,'pxView:G09999999988 pxConvert')
    tab.fill('#pxPassword',password)
    tab.select_option('#pxVerify','callback')
    click(tab,'pxSave:convert')
    expect(tab.locator('#pxRows')).to_contain_text('Mobile Guest')
    assert one('Mobile Guest')['kind']=='Registered'
    assert not ui.errors
    ui.browser.close()
    print('PASS mobile and desktop permissions, payment history, create, edit, suspend, archive, restore and conversion')
  with scale.server('.',env):
    assert one('Updated Account')['status']=='Suspended'
    assert one('Traveller')['trips']==1 and one('Office Edited')['spent']==50000
    grant('user','passengerArchive','passengerLogin')
    guest=one('New holder')
    change('archive',staff,key=guest['key'],reason='Guest test')
    assert not get(q='New holder')['count']
    c=Client(ui.port,'passenger')
    c.signup('+959777776666','Should fail',status=403)
    change('restore',staff,key=guest['key'])
    assert one('New holder')['status']=='Active'
    for i in range(22):
        change('guest',staff,name=f'Paged Guest {i}',phone='097891230%02d'%i)
    first=get(kind='Guest',q='Paged Guest')
    last=get(kind='Guest',q='Paged Guest',offset=20)
    assert first['count']==22 and len(last['items'])==2
    assert len({x['key'] for x in first['items']+last['items']})==22
    print('PASS persistence after restart, delegated archive, blocked re-registration and directory paging')
