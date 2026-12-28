"""Three separate browser contexts. No push provider or external APIs required."""
import subprocess,os,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
from accounts import fixtures
from db import workspace
os.chdir(Path(__file__).resolve().parent.parent)
errors=[]
def page(client,w):
 p=browser.new_page(viewport={'width':w,'height':800})
 client.attach(p)
 p.set_default_timeout(12000)
 p.on('pageerror',lambda err:errors.append(err.stack))
 p.goto(client.base+'/'+client.role+'/')
 p.wait_for_selector('.syncbar')
 return p
def shot(p,label):
 assert not errors,errors
 assert p.evaluate("document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('dialog[open]')].every(x=>x.scrollWidth<=x.clientWidth+1)")
 if os.getenv('EVGO_SHOTS'):p.screenshot(path=os.environ['EVGO_SHOTS']+'/'+label+'.png')
def bell(p):
 p.click('.inbox-count:visible')
 p.wait_for_selector('.inbox-panel[open]')
def test():
 o=page(users['office'],1260)
 d=page(users['driver'],375)
 p=page(users['passenger'],320)
 p2=page(users['passenger'],390)
 bid=users['passenger'].send('book',dict(trip=902,phone='09900000000',riders=[dict(seat='B1',name='Test',phone='09900000000',pickup='A',drop='B')],parcels=0,total=50000))['result']
 bell(o)
 shot(o,'office-inbox')
 o.click('.inbox-row')
 o.click('[data-act="accept:'+str(bid)+'"]')
 p.wait_for_selector('.inbox-banner.shown')
 bell(d)
 d.locator('.inbox-panel').get_by_text('Booking confirmed',exact=True).wait_for()
 shot(d,'driver-inbox')
 d.click('[data-read-all]')
 d.wait_for_selector('[data-read-all]',state='detached')
 d.click('[data-inbox-close]')
 p2.wait_for_selector('.inbox-count:visible')
 bell(p)
 p.locator('.inbox-panel').get_by_text('Booking confirmed',exact=True).wait_for()
 p.click('[data-filter=unread]')
 shot(p,'passenger-inbox')
 p.locator('.inbox-row').first.click()
 p.wait_for_selector('[data-act=pay]')
 bell(p2)
 p2.wait_for_selector('.inbox-row:not(.fresh)')
 assert p2.locator('.inbox-row.fresh').count()==1
 p2.click('[data-read-all]')
 p.wait_for_selector('.inbox-count',state='hidden')
 p.reload()
 p.wait_for_selector('.syncbar')
 assert not p.locator('.inbox-count:visible').count()
 d.click('[data-act=lang]')
 d.click('.bar [data-act=alerts]')
 shot(d,'driver-mm')
 assert not errors,errors
 print('Passed three-app live inbox, clickable details, read receipts on two devices, mobile and Myanmar layout')
with workspace() as env,sync_playwright() as api:
 proc=subprocess.Popen(['node','server.js'],env={**env,'PORT':'3122'},stdout=subprocess.PIPE)
 try:
  assert proc.stdout.readline().strip()==b'EV GO ready'
  users=fixtures(3122)
  browser=api.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
  try:test()
  except:
   print(errors)
   for c in browser.contexts:
    for p in c.pages:print(p.url,p.inner_text('body')[-350:])
   raise
 finally:proc.terminate();proc.wait()
