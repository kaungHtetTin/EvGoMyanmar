"""Browser test for the complete signup, staff access and password reset UI."""
from playwright.sync_api import sync_playwright
from db import workspace
import subprocess,os,shutil
from pathlib import Path
os.chdir(Path(__file__).resolve().parent.parent)
base='http://127.0.0.1:3117'
errors=[]
def page(w=390):
 p=browser.new_page(viewport={'width':w,'height':850})
 p.set_default_timeout(8000)
 p.on('pageerror',lambda e:errors.append(e.stack))
 return p
def fill(p,**kwargs):
 for k,v in kwargs.items():p.locator('[name="'+k+'"]').fill(v)
def submit(p):
 p.locator('button[type=submit]').click()
def shot(p,label):
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),label
 if os.getenv('EVGO_SHOTS'):p.screenshot(path=os.environ['EVGO_SHOTS']+'/'+label+'.png')
def wait(p,expr):
 for i in range(100):
  if p.evaluate(expr):return
  p.wait_for_timeout(100)
 raise AssertionError((expr,p.inner_text('body')[-300:]))
def click(p,x):
 p.locator('[data-act="'+x+'"]:visible').last.click()
 if x not in ('accounts','logout'):wait(p,'!live.busy')
def test():
 p=page()
 p.goto(base+'/connect/')
 p.locator('.appcard').first.click()
 p.wait_for_selector('[name=login]')
 shot(p,'login')
 p.locator('a[href*="mode=signup"]').click()
 fill(p,name='Min Thu',phone='09912347777',email='min@example.test',password='new-password-test')
 p.check('input[name=agree]')
 submit(p)
 p.wait_for_selector('.syncbar')
 click(p,'logout')
 p.wait_for_selector('input[name=login]')
 fill(p,login='MIN@example.test',password='new-password-test')
 submit(p)
 p.wait_for_selector('.syncbar')
 assert p.evaluate('live.me.name')=='Min Thu'
 print('Passenger signup, logout and email sign-in passed')
 o=page(1250)
 o.goto(base+'/office/#staff')
 fill(o,login='admin@example.test',password='test-admin-password')
 submit(o)
 o.wait_for_selector('.syncbar')
 click(o,'go:staff')
 click(o,'role:0')
 o.fill('#name','Dispatch')
 o.check('#permbookings')
 o.check('#permbook')
 click(o,'saveRole:0')
 wait(o,"S.roles.some(x=>x.name==='Dispatch')")
 click(o,'staff:0')
 o.fill('#name','Staff Tester')
 o.fill('#staffPhone','09912345678')
 o.fill('#email','staff@example.test')
 o.select_option('#roleName',label='Dispatch')
 click(o,'saveStaff:0')
 wait(o,"S.staff.some(x=>x.name==='Staff Tester')")
 click(o,'accounts')
 o.wait_for_selector('#find')
 o.fill('#find','Staff Tester')
 o.locator('[data-op=activate]').click()
 fill(o,password='one-time-password')
 submit(o)
 o.wait_for_selector('[data-op=reset]')
 o.fill('#find','')
 shot(o,'accounts')
 s=page(360)
 s.goto(base+'/office/')
 fill(s,login='09912345678',password='one-time-password')
 submit(s)
 fill(s,current='one-time-password',password='staff-personal-password',confirm='staff-personal-password')
 submit(s)
 s.wait_for_selector('.syncbar')
 assert s.evaluate("view==='bookings' && !can('staff')")
 assert not s.locator('[data-act="go:staff"]').count()
 o.fill('#find','Staff Tester')
 o.locator('[data-op=toggle]').click()
 submit(o)
 s.wait_for_selector('[name=login]',timeout=12000)
 assert not errors,errors
 print('Super Admin created a role and staff login. Password rotation and live deactivation passed.')
with workspace() as env,sync_playwright() as pp:
 env['EVGO_SEED']='clean'
 server=subprocess.Popen(['node','server.js'],env={**env,'PORT':'3117'},stdout=subprocess.PIPE)
 try:
  assert server.stdout.readline().strip()==b'EV GO ready'
  browser=pp.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
  test()
 finally:
  if errors:print(errors)
  browser.close();server.terminate();server.wait(timeout=8)
