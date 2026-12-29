"""Two workers, warm reads, restricted SQL pages, session isolation and browser filters."""
import os,shutil,subprocess
from db import workspace
from accounts import fixtures,Client
from scale import inject,server,PORT
from playwright.sync_api import sync_playwright

def refresh(c,token='',suffix=''):
    return c.fetch('/api/state?role='+c.role+suffix,headers={'X-EVGO-Sync':'1','X-EVGO-Base':token})
def page(c,query,status=200):
    return c.fetch('/api/directory?role='+c.role+'&'+query,status=status)

with workspace() as env:
    os.environ['TEST_SIZE']='95'
    inject(env)
    with server('.',env):
        clients=fixtures(PORT)
        o,p,d=[clients[k] for k in ('office','passenger','driver')]
        assert o.fetch('/readyz')=={'ok':True}
        a=refresh(o)
        assert len(a['model']['logs'])==20 and a['model']['activityCount']>94
        assert page(o,'kind=activity&q=Archive%20row&offset=80')['items'][0]['text']=='Archive row 14'
        assert len(page(o,'kind=bookings&q=passenger%207')['items'])==11
        assert not page(o,'kind=bookings&q=%25')['items']
        assert len(page(o,'kind=trips&status=Completed')['items'])==20
        page(o,'kind=trips&offset=-1',422)
        page(o,'kind=bookings&q='+'b'*110,422)
        for c in (d,p):
            for kind in ('bookings','trips','activity'):page(c,'kind='+kind,403)
            assert not set(page(c,'kind=history')['items']).intersection(range(100000,100095))
            assert 'patch' not in refresh(c,a['ticket'])
        print('Role isolation, paging and parameterized filters passed')
        proc=subprocess.Popen(['node','server.js'],env={**env,'PORT':str(PORT+1)},stdout=subprocess.PIPE)
        try:
            assert proc.stdout.readline().strip()==b'EV GO ready'
            peer=Client(PORT+1,'office')
            peer.login('admin@example.test')
            prior=refresh(peer)
            data=dict(phone='09900000000',trip=902,parcels=0,total=50000,riders=[dict(seat='B1',name='Demo',phone='09900000000',pickup='North',drop='South')])
            bid=p.send('book',data)['result']
            changed=refresh(peer,prior['ticket'],'&since='+str(prior['revision']))
            assert changed['patch']['lists']['bookings']['changed'][0]['id']==bid
            peer.send('accept',dict(ref=bid))
            first=refresh(o)
            second=refresh(peer)
            assert first['model']==second['model'],[k for k in first['model'] if first['model'][k]!=second['model'][k]]
            assert peer.fetch('/api/operations')['reads']['incremental']>=1
            assert 'model' in refresh(peer,'expired')
            o.send('cancelYes',dict(ref=str(bid)+'-B1',source='Office'))
            subprocess.run(['node','-e',"""const p=require("mysql2/promise").createPool({user:process.env.DB_USER,database:process.env.DB_NAME,socketPath:process.env.DB_SOCKET});p.query("DELETE FROM evgo_changes").finally(()=>p.end())"""],env=env,check=True)
            x,y=refresh(peer)['model'],refresh(o)['model']
            assert x==y,[k for k in x if x[k]!=y[k]]
            assert peer.fetch('/api/operations')['reads']['snapshots']>=2
            print('Cross-worker changes, missing journal and session fallback passed')
        finally:
            proc.terminate();proc.wait()
        with sync_playwright() as pl:
            browser=pl.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
            t=browser.new_page(viewport={'width':390,'height':820})
            errors=[]
            t.on('pageerror',lambda e:errors.append(str(e)))
            t.set_default_timeout(11000)
            o.attach(t)
            t.goto(o.base+'/office/#bookings')
            t.fill('#query','Benchmark')
            t.wait_for_selector('[data-act=dirNext]')
            t.click('[data-act=dirNext]')
            t.get_by_text('Benchmark 74',exact=True).first.wait_for()
            t.click('[data-act=dirPrev]')
            t.get_by_text('Benchmark 94',exact=True).first.wait_for()
            t.fill('#query','Benchmark 93')
            t.get_by_text('Benchmark 93',exact=True).first.wait_for()
            t.select_option('#filter','Pending')
            t.wait_for_function("!document.querySelector('#pagedRows').innerText.includes('Benchmark')")
            t.goto(o.base+'/office/?list=1#activity')
            t.fill('#query','Archive row 78')
            t.get_by_text('Archive row 78',exact=True).first.wait_for()
            assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert not errors,errors
            browser.close()
            print('Mobile Office page changes, searches and activity history passed')
