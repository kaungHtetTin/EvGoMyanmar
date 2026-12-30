"""Exercise native file inputs, cross-app review and Office-created records."""
from playwright.sync_api import sync_playwright
from db import workspace
from accounts import Client,fixtures
from pathlib import Path
import os,subprocess,shutil
os.chdir(Path(__file__).resolve().parent.parent)
port=3119
photo='assets/leaflet/images/marker-icon.png'
errors=[]
def page(user,width=375,hash=''):
 p=browser.new_page(viewport={'width':width,'height':810})
 p.set_default_timeout(9000)
 user.attach(p)
 p.on('pageerror',lambda e:errors.append(e.stack))
 p.goto(user.base+'/'+user.role+'/'+hash)
 p.wait_for_selector('.syncbar')
 return p
def check(p):
 assert not errors,errors
 assert p.evaluate("document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('dialog[open]')].every(x=>x.scrollWidth<=x.clientWidth+1)")
def upload(p,index):
 p.click('[data-slot="'+str(index)+'"]')
 p.set_input_files('#file-picker',photo)
 p.wait_for_selector('[data-file-upload]')
 check(p)
 p.click('[data-file-upload]')
 p.wait_for_selector('.file-row [data-state="Pending"]')
 p.wait_for_selector('#file-picker',state='detached')
 check(p)
def snapshot(p,name):
 if os.getenv('EVGO_SHOTS'):p.screenshot(path=os.environ['EVGO_SHOTS']+'/'+name+'.png')
def test():
 users=fixtures(port)
 driver=Client(port,'driver')
 driver.signup('09999887766','Test Driver')
 d=page(driver,320)
 d.click('.file-entry')
 upload(d,1)
 upload(d,2)
 snapshot(d,'driver-files')
 print('Mobile licence and NRC uploaded')
 o=page(users['office'],1200,'#drivers')
 o.click('.syncbar [data-files]')
 o.fill('#file-search','Test Driver')
 o.locator('.file-row',has_text='Driving licence').click()
 o.wait_for_selector('.file-image img')
 assert o.eval_on_selector('.file-image img','x=>x.naturalWidth>0')
 snapshot(o,'office-review')
 o.fill('#file-reason','Please retake')
 o.click('[data-decision="Re-upload"]')
 o.wait_for_selector('[data-state="Re-upload"]')
 d.wait_for_selector('[data-state="Re-upload"]')
 assert 'Please retake' in d.inner_text('.file-panel')
 upload(d,1)
 o.wait_for_selector('[data-state="Re-upload"]',state='detached')
 for category in ['Driving licence','NRC · Front']:
  o.locator('.file-row',has_text=category).click()
  o.click('[data-decision="Verified"]')
  o.wait_for_selector('.file-list .file-row')
 assert o.locator('[data-state="Verified"]').count()==2
 o.click('[data-file-close]')
 o.click('[data-act="driver:13"]')
 o.click('[data-act="approve:13"]')
 o.wait_for_selector('[data-act="updateDriver:13"]')
 o.click('dialog[open] [data-act=close]')
 print('Cross-app re-upload, review and driver approval passed')
 o.click('[data-act=newDriver]')
 for key,value in [('name','Office Driver'),('phone','09944443211'),('lic','D-1'),('nrc','Test')]:
  o.fill('#'+key,value)
 for key in ['licenceImg','nrcImg','nrcBack','photo']:o.set_input_files('#'+key,photo)
 o.click('[data-act=addDriver]')
 o.wait_for_selector('body:not(.syncbusy) [data-files="driver:14"]')
 o.click('[data-files="driver:14"]')
 assert o.locator('.file-panel [data-state=Pending]').count()==4
 o.click('[data-file-close]')
 o.click('dialog[open] [data-act=close]')
 o.click('[data-act="go:cars"]')
 o.click('[data-act="car:0"]')
 for key,value in [('plate','TEST 33'),('model','Test EV'),('color','White')]:
  o.fill('#'+key,value)
 o.set_input_files('#carPhoto',photo)
 o.click('[data-act="saveCar:0"]')
 o.wait_for_selector('body:not(.syncbusy) .syncbar')
 o.click('.syncbar [data-files]')
 o.fill('#file-search','TEST 33')
 o.wait_for_selector('.file-row')
 snapshot(o,'office-files')
 check(o)
 print('Office driver and vehicle creation with attachments passed')
 p=page(users['passenger'])
 p.click('.syncbar [data-files]')
 upload(p,0)
 p.reload()
 p.click('nav.mobileNav [data-act=profile]')
 p.wait_for_selector('main img[src^="/api/files/"]')
 assert p.eval_on_selector('main img[src^="/api/files/"]','x=>x.naturalWidth>0')
 check(p)
 print('Passenger photo persisted across reload')
with workspace() as env,sync_playwright() as api:
 server=subprocess.Popen(['node','server.js'],env={**env,'PORT':str(port)},stdout=subprocess.PIPE)
 try:
  assert server.stdout.readline().strip()==b'EV GO ready'
  browser=api.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
  try:test()
  except:
   print(errors)
   for c in browser.contexts:
    for p in c.pages:print(p.url,p.inner_text('body')[-380:])
   raise
 finally:
  server.terminate();server.wait()
