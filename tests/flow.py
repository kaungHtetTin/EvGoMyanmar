from accounts import rider_form
from playwright.sync_api import sync_playwright
import subprocess, os,time,shutil
from pathlib import Path
import json
os.chdir(Path(__file__).resolve().parent.parent)
from db import workspace
from accounts import fixtures
url='http://127.0.0.1:3101/'
errors=[]
def wait(page,expr):
 for _ in range(80):
  if page.evaluate(expr): return
  page.wait_for_timeout(100)
 raise AssertionError((expr,errors,page.inner_text("body")[-400:]))
def open_page(route,w=390):
 a=browser.new_page(viewport={'width':w,'height':860})
 a.set_default_timeout(5500)
 a.on('pageerror',lambda e: errors.append((route,e.stack)))
 a.on('console',lambda e: print(route,e.text[:260]) if e.type=='error' else None)
 kind=route.split('/')[0]
 if kind in accounts:accounts[kind].attach(a)
 a.goto(url+route)
 if kind=='connect':
  a.wait_for_selector('.appcard')
  return a
 wait(a,"typeof live!=='undefined' && live.revision>0")
 return a
def click(page,steps):
 for action in steps.split():
  try:
   page.locator(('dialog[open] ' if page.locator('dialog[open]').count() else '')+'[data-act="'+action+'"]:visible').first.click()
   wait(page,'!live.busy')
   assert not errors,errors
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),action+' overflow'
  except:
   print(page.url,action,page.inner_text('body')[-750:],errors);raise
def test():
 p=open_page('passenger/')
 o=open_page('office/',1366)
 d=open_page('driver/')
 print('apps loaded',errors)
 click(p,'count qty:1 setCount search ride:902 seat:B1 seat:B2 riders')
 rider_form(p)
 click(p,'nextRider')
 rider_form(p)
 click(p,'nextRider parcel:1 promo')
 p.fill('#code','EVGO')
 click(p,'applyCode submit')
 bid=str(p.evaluate("B.id")); print('booking',bid,p.inner_text('body')[-190:])
 wait(o,"book("+bid+")")
 click(o,'go:bookings book:'+bid+' accept:'+bid)
 wait(p,"B.stage===1")
 click(p,'pay method:1 bank:2')
 p.fill('#amount','12000')
 p.set_input_files('#proof','assets/leaflet/images/marker-icon.png')
 wait(p,"proof.startsWith('data:')")
 click(p,'sendProof')
 wait(o,"book("+bid+")&&pendingAmount(book("+bid+"))>0")
 slip=str(o.evaluate("S.slips.at(-1).id"))
 click(o,'slip:'+slip)
 o.fill('#reference','FLOW-123')
 o.check('#matched')
 click(o,'verify:'+slip)
 wait(p,"B.paid===12000")
 click(p,'ticket share guest:B2')
 guest=open_page(p.input_value('#url').split(url)[1])
 click(p,'close booking')
 wait(d,"D.riders.length===2 && D.riders[0].paid===12000")
 click(d,'begin:902 goPick:902 arrive board cash:0 reviewCash lock')
 wait(p,"B.cash===38000")
 click(p,'track')
 print('pickup',p.inner_text('body')[-240:])
 click(d,'run next arrive board cash:1 reviewCash lock run start')
 wait(p,"B.stage===5")
 wait(guest,"guest.stage===5")
 click(d,'drop drop finish finishYes star:B1-5 statement:902')
 wait(p,"B.stage===6")
 wait(o,"trip(902).status==='Completed'")
 print('completed',d.inner_text('body')[-460:])
 wait(o,'live.revision==='+str(d.evaluate('live.revision')))
 click(o,'trip:902 settlement:902 settle settleYes')
 wait(d,'D.batch')
 assert d.evaluate('accounts(D).net===2000')
 assert 'Settled' in d.inner_text('body')
 click(o,'close')
 wait(p,'live.revision==='+str(o.evaluate('live.revision')))
 click(p,'reviewTrip star:5 rate')
 wait(o,"book("+bid+").rating===5")
 more(o,p,bid)
 print('passed',errors)
 assert not errors
def more(o,p,bid):
 h=open_page('connect/',320)
 assert h.evaluate("document.documentElement.scrollWidth<=innerWidth")
 assert 'BK-'+bid not in h.inner_text('body')
 click(o,'go:drivers driver:10 approve:10')
 o.select_option('#assign','10')
 o.fill('#custom','8')
 click(o,'updateDriver:10 close')
 accounts['driver']=second
 d=open_page('driver/')
 click(d,'new prices chair:B2')
 d.fill('#price','67000')
 click(d,'saveSeat:B2 review submit')
 tid=str(d.evaluate('D.id'))
 wait(o,"trip("+tid+")")
 click(o,'go:trips trip:'+tid+' publish')
 wait(d,"D.stage==='ready'")
 wait(p,"carList["+tid+"]?.status==='Scheduled'")
 click(o,'newBook:'+tid+' seat:B2 riders')
 rider_form(o,True)
 o.fill('#owner','Min Thu')
 o.fill('#bookPhone','09900000000')
 o.check('#linkBuyer')
 click(o,'saveBooking')
 bid=str(o.evaluate("S.bookings.at(-1).id"))
 click(o,'accept:'+bid)
 wait(d,"D.riders.length===1")
 wait(p,"S.trips[0].id==="+bid)
 assert d.evaluate('D.rate===8&&D.riders[0].price===67000')
 click(d,'begin:'+tid+' goPick:'+tid+' arrive board cash:0 reviewCash lock')
 wait(o,"book("+bid+").riders[0].cash===67000")
 click(o,'cash:'+bid+'-B2')
 o.fill('#amt','65000');o.fill('#reason','Test correction')
 click(o,'saveCash:'+bid+'-B2')
 wait(d,"D.riders[0].cash===65000")
 wait(p,"S.trips[0].cash===65000")
 click(d,'run start drop dropYes finish finishYes statement:'+tid)
 wait(o,"trip("+tid+").status==='Completed'")
 click(o,'trip:'+tid+' settlement:'+tid+' settle')
 assert not o.locator('[data-act="settleYes"]').count()
 click(o,'go:bookings book:'+bid+' cash:'+bid+'-B2')
 o.fill('#amt','67000');o.fill('#reason','Remaining 2000 collected')
 click(o,'saveCash:'+bid+'-B2 trip:'+tid+' settlement:'+tid+' settle settleYes')
 wait(d,"D.batch")
 assert d.evaluate("accounts(D).net===-5360")
 print('second flow passed')

with workspace() as env, sync_playwright() as pp:
 server=subprocess.Popen(['node','server.js'],env={**env,'PORT':'3101'},stdout=subprocess.PIPE)
 try:
  assert server.stdout.readline().strip()==b'EV GO ready'
  browser=pp.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
  accounts=fixtures(3101)
  second=accounts["office"].activate("driver",10)
  test()
 finally:
  server.terminate();server.wait()
