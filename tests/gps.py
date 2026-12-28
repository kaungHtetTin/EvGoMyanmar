from accounts import rider_form
"""Isolated Chromium integration test with simulated phone coordinates."""
import os
import shutil
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

os.chdir(Path(__file__).resolve().parent.parent)
base='http://127.0.0.1:3104'
from db import workspace
viewer=base
from accounts import fixtures
errors=[]
def wait(page,expr):
 for _ in range(110):
  if page.evaluate(expr):return
  page.wait_for_timeout(100)
 raise AssertionError((expr,errors,page.inner_text('body')[:700]))
def page(route,w=390,**options):
 a=browser.new_page(viewport={'width':w,'height':850},**options)
 a.on('pageerror',lambda err:errors.append(err.stack))
 a.set_default_timeout(5000)
 kind=route.split('/')[3]
 if kind in accounts:accounts[kind].attach(a)
 a.goto(route)
 wait(a,"typeof live!=='undefined' && live.revision>0")
 return a
def click(a,steps):
 for key in steps.split():
  sel=('dialog[open] ' if a.locator('dialog[open]').count() else '')+'[data-act="'+key+'"]:visible'
  a.locator(sel).first.click()
  wait(a,'!live.busy')
  assert not errors,errors
def coords(a,s):
 wait(a,"document.querySelector('.geo[data-status=live] .gps-car') && document.querySelector('.geo small').innerText.includes('"+s+"')")
 assert a.evaluate('document.documentElement.scrollWidth<=innerWidth')
def test():
 p=page(base+'/passenger/?trip=902')
 o=page(base+'/office/#bookings',1280)
 d=page(base+'/driver/',permissions=['geolocation'],geolocation={'latitude':16.80010,'longitude':96.15120,'accuracy':9})
 click(p,'seat:B1 riders')
 rider_form(p)
 click(p,'nextRider submit')
 bid=str(p.evaluate('B.id'))
 wait(o,'book('+bid+')')
 click(o,'book:'+bid+' accept:'+bid+' close go:map')
 wait(p,'B.stage===1')
 click(p,'share guest:B1')
 guest_url=p.input_value('#url')
 token=guest_url.split('#')[1]
 g=page(guest_url.replace(base,viewer),320)
 assert g.evaluate('guest.stage===1')
 for path in ['/api/state?role=office','/api/location?role=office','/api/state?role=driver']:
  assert g.request.get(viewer+path).status==401
 assert g.request.get(viewer+'/api/track',headers={'X-EVGO-Link':'invalid'}).status==404
 click(p,'close booking')
 wait(d,'D.riders.length===1')
 click(d,'begin:902 goPick:902')
 for a in [d,p,o,g]:coords(a,'16.80010')
 print('GPS visible on all four screens')
 assert not any(k in g.evaluate('guest') for k in ['riders','phone','driver','bookings'])
 assert o.request.get(base+'/api/location?role=office&trip=902&user=3').status==200
 assert o.request.get(base+'/api/location?role=passenger&trip=902&user=01234567&booking='+bid).status==401
 assert d.request.post(base+'/api/location',data={'driver':1,'trip':902}).status==403
 revision=p.evaluate('live.revision')
 d.context.set_geolocation({'latitude':16.80222,'longitude':96.15036,'accuracy':7})
 for a in [g,o,p,d]:coords(a,'16.80222')
 assert p.evaluate('live.revision')==revision
 print('Movement confirmed without a booking revision')
 if os.environ.get('GPS_SHOTS'):
  for a,name in zip([g,d,p,o],['link','driver','passenger','office']):
   a.screenshot(path=os.environ['GPS_SHOTS']+'/'+name+'-gps.png')
 click(d,'gps')
 for a in [p,g,o,d]: wait(a,"!document.querySelector('.gps-car') && document.querySelector('.geo[data-status=off]')")
 click(d,'gps')
 coords(g,'16.80222')
 d.context.clear_permissions()
 wait(d,"!Tracker.sharing() && document.querySelector('.geo[data-status=denied]')")
 wait(g,"guest.location.state==='off' && !document.querySelector('.gps-car')")
 d.context.grant_permissions(['geolocation'])
 click(d,'retryGps')
 coords(g,'16.80222')
 print('Location permission revoked, marker removed and retry passed')
 d.reload()
 wait(d,"live.revision>0 && Tracker.sharing()")
 click(d,'open:902 arrive board start')
 wait(g,'guest.stage===5')
 click(d,'drop dropYes')
 wait(g,'guest.stage===6')
 assert not g.locator('.gps-car').count()
 click(d,'finish finishYes')
 wait(d,'!Tracker.sharing()')
 wait(o,"trip(902).status==='Completed'&&!document.querySelector('.gps-car')")
 assert g.request.get(viewer+'/api/track',headers={'X-EVGO-Link':token}).json()=={'stage':6}
 print('Pause, resume, reload, drop-off, end and restricted guest server passed')
 assert not errors,errors
with workspace() as env:
 server=subprocess.Popen(['node','server.js'],env={**env,'PORT':'3104'},stdout=subprocess.PIPE)
 try:
  assert server.stdout.readline().strip()==b'EV GO ready'
  with sync_playwright() as pp:
   browser=pp.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
   accounts=fixtures(3104)
   test()
 finally:
  server.terminate();server.wait()
