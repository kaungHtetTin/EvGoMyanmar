"""Business settings, driver defaults, booking quotes, permissions and historic pricing."""
from accounts import fixtures,rider_form
from db import workspace
from playwright.sync_api import sync_playwright
from pathlib import Path
from copy import deepcopy
import os,shutil,subprocess
os.chdir(Path(__file__).resolve().parent.parent)
port=3173
city='တောင်ကြီး'
errors=[]
def start():
    p=subprocess.Popen(['node','server.js'],env={**env,'PORT':str(port)},stdout=subprocess.PIPE)
    assert p.stdout.readline().strip()==b'EV GO ready'
    return p
def page(role,query='',width=390):
    tab=browser.new_page(viewport=dict(width=width,height=850))
    tab.on('pageerror',lambda e:errors.append(e.stack))
    tab.set_default_timeout(12000)
    accounts[role].attach(tab)
    tab.goto(accounts[role].base+'/'+role+'/'+query)
    tab.wait_for_selector('.syncbar')
    return tab
def wait(tab,expr):
    for _ in range(100):
        if tab.evaluate(expr):return
        tab.wait_for_timeout(100)
    raise AssertionError((expr,errors,tab.inner_text('body')[-200:]))
def click(tab,steps):
    for key in steps.split():
        tab.locator('[data-act="'+key+'"]:visible').first.click()
        wait(tab,'!live.busy')
        assert not errors,errors
        assert tab.evaluate('document.documentElement.scrollWidth<=innerWidth'),key
def save(tab,**changes):
    for field,v in changes.items():tab.fill('#cfg'+field,str(v))
    click(tab,'configSave')
    assert not tab.locator('dialog[open]').count(),tab.inner_text('#error')
def shot(tab,name):
    if os.getenv('EVGO_SHOTS'):tab.screenshot(path=os.environ['EVGO_SHOTS']+'/'+name+'.png')
def test():
    o=page('office',width=1366)
    d=page('driver')
    passenger=page('passenger')
    click(o,'go:settings configTab:defaults configEdit:0')
    save(o,brand='EV GO Express',address='Office 2',parcel=6200)
    click(o,'configTab:cities configEdit:-1')
    save(o,name=city,lat=20.78,lng=97.04,radius=15,pickup='Town center',drop='Downtown')
    click(o,'configTab:routes configEdit:-1')
    o.select_option('#cfgto',city)
    save(o,seat=71000,duration=585,parcel=8200,limit=3)
    shot(o,'routes')
    click(o,'configEdit:12')
    shot(o,'route')
    click(o,'close')
    o.set_viewport_size(dict(width=360,height=800))
    click(o,'configTab:cities configTab:routes')
    o.evaluate('S.my=true;render()')
    click(o,'configTab:cities configTab:defaults configTab:routes')
    o.evaluate('S.my=false;render()')
    shot(o,'mobile')
    o.set_viewport_size(dict(width=1366,height=850))
    click(o,'go:trips newTrip')
    o.select_option('#to',city)
    assert o.input_value('#priceB1')=='71000' and o.input_value('#durationMinutes')=='585'
    click(o,'close')
    wait(d,'live.model.business.routes.length===13')
    wait(passenger,'live.model.business.routes.length===13')
    assert 'EV GO Express' in passenger.inner_text('.brand')
    click(passenger,'to toCity:'+city)
    assert passenger.evaluate('D.to')==city
    click(d,'new')
    d.select_option('#to',city)
    assert d.input_value('#durationMinutes')=='585'
    d.fill('#date',d.evaluate('day(12)'))
    click(d,'prices')
    assert d.input_value('#base')=='71000'
    click(d,'review submit')
    tid=str(d.evaluate('D.id'))
    wait(o,'!!trip('+tid+')')
    click(o,'trip:'+tid+' publish')
    wait(o,'trip('+tid+').status==="Scheduled"')
    click(o,'newBook:'+tid+' seat:B2 riders')
    rider_form(o,True)
    o.fill('#parcelCount','2')
    assert o.input_value('#extra')=='16400'
    click(o,'saveBooking')
    assert o.evaluate('S.bookings.at(-1).riders[0].extra===16400')
    p=page('passenger','?trip='+tid)
    click(p,'seat:B1 riders')
    assert 'Downtown' in p.inner_text('body')
    click(p,'pin:drop')
    assert p.locator('#pinMap .leaflet-overlay-pane path').count()
    p.click('#pinClear')
    rider_form(p)
    click(p,'nextRider parcel:1 parcel:1')
    assert p.evaluate('total(D)===87400')
    shot(p,'passenger')
    click(p,'submit')
    assert p.evaluate('B.extra===16400')
    assert not errors, errors
    print('Office city and route editor, mobile, live sync, driver submission, approval and both booking flows passed')
    office=accounts['office']
    cfg=office.state()['model']['business']
    staff=office.activate('office',2)
    staff.send('saveBusiness',dict(business=cfg),403)
    invalid=deepcopy(cfg)
    invalid['routes'].append(invalid['routes'][0])
    office.send('saveBusiness',dict(business=invalid),422)
    invalid=deepcopy(cfg)
    invalid['parcel']=-100
    office.send('saveBusiness',dict(business=invalid),422)
    payload=dict(trip=int(tid),phone='09900000000',parcels=1,total=79200,unitFee=8200,
       riders=[dict(seat='C1',name='Min Thu',phone='09900000000',pickup='Market',drop='Center',dropPin=dict(lat=16,lng=96))])
    user=accounts['passenger']
    user.send('book',payload,422)
    payload['riders'][0].pop('dropPin')
    user.send('book',{**payload,'parcels':4},422)
    cfg['routes'][-1]['parcel']=9500
    office.send('saveBusiness',dict(business=cfg))
    user.send('book',payload,409)
    cfg['routes'][-1]['active']=False
    office.send('saveBusiness',dict(business=cfg))
    user.send('book',{**payload,'parcels':0,'total':71000},422)
    bid=p.evaluate('B.id')
    office.send('accept',dict(ref=bid))
    assert user.state()['model']['bookings'][0]['riders'][0]['extra']==16400
    assert any(r.get('parcelCount')==2 for row in accounts['driver'].state()['model']['trips'] if row['id']==int(tid) for r in row['riders'])
    print('Role guard, duplicate route, invalid price, service radius, quantity, stale quote, paused route and historical booking passed')
    assert not errors,errors
with workspace() as env,sync_playwright() as pl:
    proc=start()
    try:
        accounts=fixtures(port)
        browser=pl.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
        test()
        browser.close()
    finally:
        proc.terminate();proc.wait()
    proc=start()
    try:
        assert accounts['office'].state()['model']['business']['routes'][-1]['parcel']==9500
        print('MySQL restart passed')
    finally:
        proc.terminate();proc.wait()
