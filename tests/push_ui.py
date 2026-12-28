"""Local Chromium worker and opt-in UI. Simulate the provider without sending external pushes."""
import json, os, shutil, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
from db import workspace
from accounts import Client

os.chdir(Path(__file__).resolve().parent.parent)
base='http://127.0.0.1:3123'
with workspace() as env, sync_playwright() as api:
 keys=json.loads(subprocess.check_output(['node','-e',"console.log(JSON.stringify(require('web-push').generateVAPIDKeys()))"]))
 env.update(PORT='3123',EVGO_PUSH_CONTACT='mailto:admin@example.test',EVGO_PUSH_PUBLIC=keys['publicKey'],EVGO_PUSH_PRIVATE=keys['privateKey'])
 server=subprocess.Popen(['node','server.js'],env=env,stdout=subprocess.PIPE)
 try:
  assert server.stdout.readline().strip()==b'EV GO ready'
  user=Client(3123,'passenger')
  user.signup()
  browser=api.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
  p=browser.new_page(viewport={'width':360,'height':780})
  p.context.grant_permissions(['notifications'],origin=base)
  p.set_default_timeout(8500)
  user.attach(p)
  cdp=p.context.new_cdp_session(p)
  regs=[]
  cdp.on('ServiceWorker.workerRegistrationUpdated',lambda ev:regs.extend(ev['registrations']))
  cdp.send('ServiceWorker.enable')
  p.add_init_script("""let subscription=null
   PushManager.prototype.getSubscription=async()=>subscription
   PushManager.prototype.subscribe=async args=>{
     if(!args.userVisibleOnly||args.applicationServerKey.length!==65)throw Error('Invalid configuration')
     subscription={endpoint:'https://fcm.googleapis.com/fcm/send/example',keys:{p256dh:'a'.repeat(87),auth:'b'.repeat(22)},unsubscribe:async()=>{subscription=null;return true}}
     return subscription
   }""")
  p.goto(base+'/passenger/?notifications=1')
  p.click('[data-push]')
  p.wait_for_selector('[data-push]:text("Turn off")')
  reg=next(x for x in regs if x['scopeURL']==base+'/passenger/')
  p.click('[data-inbox-close]')
  cdp.send('ServiceWorker.deliverPushMessage',dict(origin=base,registrationId=reg['registrationId'],data='{"role":"passenger"}'))
  for i in range(45):
   count=p.evaluate("async()=> (await (await navigator.serviceWorker.ready).getNotifications()).length")
   if count:break
   p.wait_for_timeout(100)
  assert count==1
  p.click('.bar [data-act=alerts]')
  p.click('[data-push]:text("Turn off")')
  p.wait_for_selector('[data-push]:text("Enable")')
  print('Passed opt-in UI, scoped service worker, simulated push display in Chromium and opt-out.')
 finally:
  server.terminate()
  server.wait()
