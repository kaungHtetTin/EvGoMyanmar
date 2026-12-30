"""Run only against disposable MySQL. Verify driver lifecycle, permissions and UI."""
import base64, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import scale
from db import workspace
from accounts import fixtures, Client

scale.PORT = 3238
def profile(name='Test Driver', phone='09988112233'):
    return dict(name=name, phone=phone, licence='EV-125', nrc='Synthetic-11')

def record(client, ref):
    return next(d for d in client.state()['model']['drivers'] if d['id']==ref)

def permissions(keys):
    roles = o.state()['model']['roles']
    roles[1]['access'] = ['drivers', *keys]
    o.send('saveRole',dict(changes=dict(roles=roles)))

def archive(client, ref, status=200):
    return client.send('archiveDriver',dict(ref=ref,reason='Testing archive'),status)

with workspace() as env, scale.server('.',env):
    users=fixtures(scale.PORT)
    o,p,d = (users[k] for k in ['office','passenger','driver'])
    clerk=o.activate('office',2)
    permissions([])
    for client in [p,d,clerk]:
        for action in ['addDriver','editDriver','archiveDriver','restoreDriver']:
            client.send(action,dict(ref=10,profile=profile(),reason='No access'),(403,422))
    permissions(['driver'])
    archive(clerk,10,403)
    archive(o,1,422)
    assert record(o,1)['status']=='Approved'
    old=o.state()
    payload=dict(profile=profile())
    req=dict(action='addDriver',revision=old['revision'],requestId='test-driver-add',payload=payload)
    ref=clerk.state(req)['result']
    assert clerk.state(req)['result']==ref
    o.state(dict(action='editDriver',revision=old['revision'],payload=dict(ref=ref,profile=profile('Other'))),409)
    o.send('addDriver',dict(profile=profile('Duplicate','+959988112233')),422)
    o.send('editDriver',dict(ref=ref,profile=profile(phone='xyz')),422)
    o.send('approve',dict(ref=ref),422)
    assert record(o,ref)['status']=='Pending'
    driver=o.activate('driver',ref)
    new=profile('Edited Driver','09911223344')
    clerk.send('editDriver',dict(ref=ref,profile=new))
    driver.state(status=401)
    driver.login('09988112233','permanent-password',401)
    assert driver.login(new['phone'],'permanent-password')['name']==new['name']
    assert driver.state()['model']['driver']['name']==new['name']
    drivers=o.state()['model']['drivers']
    drivers[-1]['phone']='09966222222'
    o.send('approve',dict(ref=ref,changes=dict(drivers=drivers)),403)
    assert record(o,ref)['phone']==new['phone']
    print('PASS roles, duplicate and stale requests, legacy list validation and driver login sync')
    image='data:image/png;base64,'+base64.b64encode(Path('assets/leaflet/images/marker-icon.png').read_bytes()).decode()
    for category in ['licence','nrc','nrcBack']:
        state=driver.send('uploadFile',dict(owner=ref,category=category,image=image))
        fid=next(f['id'] for f in state['model']['files'] if f['category']==category)
        o.send('reviewFile',dict(id=fid,status='Verified'))
    o.send('approve',dict(ref=ref))
    o.send('updateDriver',dict(ref=ref,rate=8,car=10))
    o.send('editDriver',dict(ref=ref,profile={**new,'nrc':'Synthetic-12'}))
    assert record(o,ref)['status']=='Pending'
    docs={f['category']:f['status'] for f in o.state()['model']['files'] if f['owner']==ref}
    assert docs['licence']=='Verified' and docs['nrc']==docs['nrcBack']=='Pending'
    o.send('approve',dict(ref=ref),422)
    o.send('archiveDriver',dict(ref=ref,reason='  '),422)
    permissions(['driver','driverArchive'])
    archive(clerk,ref)
    assert record(o,ref)['car']==0
    assert not any(u['kind']=='driver' and u['subject']==ref for u in o.auth('users')['users'])
    driver.state(status=401)
    driver.login(new['phone'],'permanent-password',401)
    o.send('approve',dict(ref=ref),422)
    o.send('editDriver',dict(ref=ref,profile=profile()),422)
    o.send('reviewFile',dict(id=fid,status='Verified'),403)
    rev=o.state()['revision']
    queue=o.fetch('/api/file-page?revision='+str(rev)+'&q=Edited')
    assert not queue['items']
    o.send('addDriver',dict(profile=new),422)
    clerk.send('restoreDriver',dict(ref=ref))
    restored=record(o,ref)
    assert restored['status']=='Pending' and restored['rate']==8 and not restored['car']
    driver.login(new['phone'],'permanent-password')
    assert driver.state()['model']['driver']['id']==ref
    o.send('ban',dict(ref=ref))
    archive(o,ref)
    o.send('restoreDriver',dict(ref=ref))
    assert record(o,ref)['status']=='Banned'
    driver.login(new['phone'],'permanent-password',401)
    print('PASS document re-review, archive, login revocation, restoration and ban protection')
    permissions([])
    with sync_playwright() as pl:
        browser=pl.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
        errors=[]
        page=browser.new_page(viewport={'width':390,'height':840})
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_default_timeout(6500)
        o.attach(page)
        page.goto(o.base+'/office/#drivers')
        def click(a):
            page.locator('[data-act="'+a+'"]').first.click()
        click('newDriver')
        for key,v in [('name','New driver'),('phone','09988112299'),('lic','SYN-12'),('nrc','Sample')]:
            page.fill('#'+key,v)
        click('addDriver')
        driver_id=str(ref+1)
        click('editDriver:'+driver_id)
        page.fill('#name','Mobile edit')
        page.fill('#phone',new['phone'])
        click('saveDriver:'+driver_id)
        expect(page.locator('#error')).to_contain_text('Phone already')
        page.fill('#phone','09988112299')
        click('saveDriver:'+driver_id)
        expect(page.locator('dialog[open]')).to_contain_text('Mobile edit')
        click('driverLogin:'+driver_id)
        expect(page.locator('#list .person')).to_have_count(1)
        expect(page.locator('#list')).to_contain_text('Mobile edit')
        page.click('a[href*="#drivers"]')
        click('deleteDriver:'+driver_id)
        page.fill('#archiveReason','Duplicate entry')
        click('archiveDriver:'+driver_id)
        expect(page.locator('main [data-act="driver:'+driver_id+'"]')).to_have_count(0)
        page.select_option('#filter','Archived')
        click('driver:'+driver_id)
        expect(page.locator('dialog[open]')).to_contain_text('Duplicate entry')
        click('restoreConfirm:'+driver_id)
        click('restoreDriver:'+driver_id)
        page.wait_for_selector('[data-act="editDriver:'+driver_id+'"]')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.click('dialog[open] [data-act="close"]')
        page.evaluate("localStorage.setItem('evgo.office.preferences',JSON.stringify({my:true}))")
        page.reload()
        page.wait_for_selector('html[lang=my] main')
        click('driver:'+driver_id)
        click('editDriver:'+driver_id)
        page.fill('#phone',new['phone'])
        click('saveDriver:'+driver_id)
        expect(page.locator('#error')).to_contain_text('ဖုန်းနံပါတ် ရှိပြီးသားပါ')
        readonly=browser.new_page()
        clerk.attach(readonly)
        readonly.goto(o.base+'/office/#drivers')
        readonly.click('[data-act="driver:1"]')
        readonly.wait_for_selector('dialog[open]')
        assert not readonly.locator('[data-act^="editDriver:"],[data-act^="deleteDriver:"],[data-act^="updateDriver:"],[data-act="newDriver"]').count()
        assert not errors,errors
        browser.close()
    print('PASS mobile CRUD, driver-specific login management and read-only desktop')
