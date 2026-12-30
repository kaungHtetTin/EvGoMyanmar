"""Vehicles, assignments, role isolation and recoverable deletion in disposable MySQL."""
from pathlib import Path
import base64, shutil
from playwright.sync_api import sync_playwright, expect
import scale, finance_ui as ui
from accounts import fixtures
from db import workspace

ui.port = scale.PORT = 3242
click = ui.click
photo = 'assets/leaflet/images/marker-icon.png'
image = 'data:image/png;base64,' + base64.b64encode(Path(photo).read_bytes()).decode()

def grant(*actions):
    roles = o.state()['model']['roles']
    roles[1]['access'] = ['cars', *actions]
    o.send('saveRole',dict(changes=dict(roles=roles)))

def vehicle(n):
    return next(c for c in o.state()['model']['cars'] if c['id']==n)

def archive(client, ref, status=200):
    return client.send('archiveCar',dict(ref=ref,reason='Fleet rotation'),status)

with workspace() as env, scale.server('.',env), sync_playwright() as play:
    ui.accounts = fixtures(ui.port)
    o,p,d = (ui.accounts[k] for k in ('office','passenger','driver'))
    staff = o.activate('office',2)
    second = o.activate('driver',10)
    grant()
    example = dict(model='Electric van', plate='TEST-009', color='Navy', rows=[1,4,4], active=True)
    for who in [staff,d,p]:
        for a in ['saveCar','archiveCar','restoreCar','assignCar']:
            who.send(a,dict(ref=10,vehicle=example,driver=10,reason='Denied'),(403,422))
    grant('car')
    archive(staff,10,403)
    staff.send('assignCar',dict(ref=10,driver=10),403)
    archive(o,1,422)
    o.send('assignCar',dict(ref=1,driver=0),422)
    o.send('saveCar',dict(ref=1,vehicle={**vehicle(1),'active':False}),422)
    assert d.state()['model']['driver']['car']==1
    old = o.state()
    req = dict(action='saveCar',revision=old['revision'],requestId='create-car-001',
        payload=dict(ref=0,vehicle=example,attachments=dict(vehicle=image)))
    ref=staff.state(req)['result']
    assert ref==13 and staff.state(req)['result']==ref
    o.state(dict(action='archiveCar',revision=old['revision'],payload=dict(ref=ref,reason='Old view')),409)
    for bad in [dict(plate='test ၀၀၉'),dict(plate='  '),dict(rows=[1,5]),dict(active=1),dict(color='<img>')]:
        o.send('saveCar',dict(ref=0,vehicle={**example,**bad}),422)
    cars = o.state()['model']['cars']
    cars[0]['active']=False
    o.send('saveCar',dict(ref=ref,changes=dict(cars=cars)),403)
    o.send('assignCar',dict(ref=ref,driver=1),422)
    o.send('assignCar',dict(ref=ref,driver=10),422)
    o.send('approve',dict(ref=10))
    o.send('assignCar',dict(ref=ref,driver=10))
    assert second.state()['model']['vehicle']['plate']==example['plate']
    o.send('assignCar',dict(ref=11,driver=10),422)
    o.send('saveCar',dict(ref=ref,vehicle={**example,'color':'Green'}))
    assert second.state()['model']['vehicle']['color']=='Green'
    assert 'vehicleUpdated' in [i['code'] for i in second.fetch('/api/notifications?role=driver')['items']]
    o.send('saveCar',dict(ref=ref,vehicle=example))
    grant('car','carArchive')
    archive(staff,ref,403)
    grant('car','carArchive','driver','drivers')
    assert 'vehicleAssigned' in [i['code'] for i in second.fetch('/api/notifications?role=driver')['items']]
    file=next(f for f in o.state()['model']['files'] if f['category']=='vehicle' and f['owner']==ref)
    assert o.fetch(file['url'])
    o.send('archiveCar',dict(ref=ref,reason=' '),422)
    archive(staff,ref)
    assert not vehicle(ref)['active'] and vehicle(ref)['archive']['reason']=='Fleet rotation'
    assert second.state()['model']['driver']['car']==0
    assert 'vehicleRemoved' in [i['code'] for i in second.fetch('/api/notifications?role=driver')['items']]
    assert o.fetch(file['url'])
    second.fetch(file['url'].replace('role=office','role=driver'),status=403)
    o.send('reviewFile',dict(id=file['id'],status='Verified'),403)
    o.send('uploadFile',dict(category='vehicle',owner=ref,image=image),403)
    rev=o.state()['revision']
    assert not o.fetch('/api/file-page?q=TEST-009&revision='+str(rev))['items']
    o.send('assignCar',dict(ref=ref,driver=10),422)
    o.send('updateDriver',dict(ref=10,car=ref,rate=None),422)
    o.send('saveCar',dict(ref=ref,vehicle=example),422)
    o.send('saveCar',dict(ref=0,vehicle=example),422)
    staff.send('restoreCar',dict(ref=ref))
    assert vehicle(ref)==dict(id=ref,**example)
    assert second.state()['model']['driver']['car']==0
    assert o.fetch('/api/file-page?q=TEST-009&revision='+str(o.state()['revision']))['items'][0]['id']==file['id']
    assert {'archiveCar','restoreCar','assignCar','saveCar'} <= {l.get('action') for l in o.state()['model']['logs']}
    print('PASS permissions, retries, assignments, notifications, open trips, protected photos and archive lifecycle')
    grant()
    ui.browser=play.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
    ui.accounts['office']=staff
    viewer=ui.page('office','#cars',1280)
    click(viewer,'vehicle:13')
    assert not viewer.locator('[data-act^="car:"],[data-act^="deleteCar:"],[data-act^="assignCar:"]').count()
    viewer.close()
    ui.accounts['office']=o
    tab=ui.page('office','#cars',360)
    click(tab,'car:0')
    for k,v in [('model','Mobile EV'),('plate','MOBILE-123'),('color','Blue')]:
        tab.fill('#'+k,v)
    click(tab,'plus:1 plus:1 saveCar:0 vehicle:14 car:14')
    tab.fill('#plate','TEST 009')
    click(tab,'saveCar:14')
    expect(tab.locator('#error')).to_contain_text('already registered')
    tab.fill('#plate','MOBILE-124')
    tab.uncheck('#enabled')
    click(tab,'saveCar:14')
    tab.select_option('#filter','Disabled')
    click(tab,'vehicle:14 deleteCar:14')
    tab.fill('#vehicleReason','Off fleet')
    click(tab,'archiveCar:14')
    expect(tab.locator('main [data-act="vehicle:14"]')).to_have_count(0)
    tab.select_option('#filter','Archived')
    click(tab,'vehicle:14 restoreCarConfirm:14 restoreCar:14')
    assert vehicle(14)['active'] is False and vehicle(14)['rows']==[1,4,3]
    click(tab,'car:14')
    tab.check('#enabled')
    click(tab,'saveCar:14 vehicle:14')
    tab.select_option('#vehicleDriver','10')
    click(tab,'assignCar:14')
    assert second.state()['model']['vehicle']['plate']=='MOBILE-124'
    ui.accounts['driver']=second
    driver=ui.page('driver')
    click(driver,'new prices')
    tab.select_option('#vehicleDriver','0')
    click(tab,'assignCar:14 close')
    ui.wait(driver,"view==='verify'")
    assert driver.evaluate("draft===null")
    assert second.state()['model']['driver']['car']==0
    tab.fill('#query','MOBILE-124')
    expect(tab.locator('main [data-act^="vehicle:"]')).to_have_count(1)
    assert not ui.errors,ui.errors
    ui.browser.close()
    print('PASS desktop read-only and mobile create, edit, disable, archive, restore, assign, release and search')
