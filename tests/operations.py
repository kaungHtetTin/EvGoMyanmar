"""Offline restore, access, bounded mixed traffic and previous release compatibility."""
import base64, os, secrets, subprocess, tempfile, time, shutil
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from contextlib import contextmanager
from accounts import fixtures, Client
from db import workspace
from playwright.sync_api import sync_playwright
os.chdir(Path(__file__).resolve().parent.parent)
port=3169

@contextmanager
def serve(env,cwd='.'):
    proc=subprocess.Popen(['node','server.js'],cwd=cwd,env={**env,'PORT':str(port)},stdout=subprocess.PIPE)
    try:
        assert proc.stdout.readline().strip()==b'EV GO ready'
        yield
    finally:
        proc.terminate()
        proc.wait(timeout=10)

def sql(env,query):
    return subprocess.check_output(['mysql','--no-defaults','--socket='+env['DB_SOCKET'],'-u'+env['DB_USER'],env['DB_NAME'],'-NB','-e',query],env={**env,'MYSQL_PWD':env.get('DB_PASSWORD','')}).strip()

with tempfile.TemporaryDirectory() as tmp, workspace() as env, workspace() as target:
    target={**env,'DB_NAME':target['DB_NAME']}
    directory=Path(tmp)
    gnupg=directory/'gpg'
    gnupg.mkdir(mode=0o700)
    opts=dict(GNUPGHOME=str(gnupg),EVGO_BACKUP_SECRET=secrets.token_urlsafe(40))
    backup=str(directory/'evgo.gpg')
    with serve(env):
        clients=fixtures(port)
        o,p=clients['office'],clients['passenger']
        assert o.fetch('/healthz')==dict(ok=True)
        Client(port,'office').fetch('/api/operations',status=401)
        o.activate('office',2).fetch('/api/operations',status=403)
        photo='data:image/png;base64,'+base64.b64encode(Path('assets/leaflet/images/marker-icon.png').read_bytes()).decode()
        account=p.state()['me']['id']
        p.send('uploadFile',dict(category='passengerPhoto',owner=account,image=photo))
        url=next(x['url'] for x in p.state()['model']['files'] if x['category']=='passengerPhoto')
        image=p.fetch(url)
        with sync_playwright() as pl:
            browser=pl.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
            tab=browser.new_page()
            tab.set_default_timeout(10000)
            o.attach(tab)
            tab.goto(o.base+'/office/')
            tab.click('[data-act=account]')
            tab.click('[data-act=operations]')
            tab.wait_for_selector('dialog .line')
            assert 'p95' in tab.inner_text('dialog')
            tab.goto(o.base+'/auth/?role=passenger')
            tab.click('[data-recovery]')
            tab.wait_for_selector('dialog[open] [data-close]')
            assert '24' in tab.inner_text('dialog')
            browser.close()
        def hit(i):
            client=list(clients.values())[i%3]
            start=time.monotonic()
            if i%7==0: p.fetch(url)
            elif i%5==0: client.fetch('/api/state?role='+client.role+'&since='+str(revision),status=204)
            else: client.state()
            return (time.monotonic()-start)*1000
        driver=clients['driver']
        driver.send('uploadFile',dict(category='licence',owner=1,image=photo))
        doc=next(x for x in o.state()['model']['files'] if x['category']=='licence' and x['owner']==1)
        o.send('reviewFile',dict(id=doc['id'],status='Rejected',note='Test only'))
        purge=['node','scripts/retention.cjs','redact',doc['id'],'TEST-1','--approved-no-hold']
        assert subprocess.run(purge,env=env).returncode==1
        sql(env,"UPDATE evgo_files SET reviewed_ms=1 WHERE category='licence' AND owner_id=1")
        assert o.fetch('/api/operations')['review'][0]['category']=='licence'
        subprocess.run(purge,env=env,check=True)
        o.fetch(doc['url'],status=404)
        assert sql(env,"SELECT review_status FROM evgo_files WHERE owner_id=1 AND category='licence'")==b'Rejected'
        revision=o.state()['revision']
        with ThreadPoolExecutor(max_workers=12) as pool:
            times=sorted(pool.map(hit,range(180)))
        print('12 concurrent clients · 180 requests · p95 %.1f ms'%times[170])
        stats=o.fetch('/api/operations')
        assert stats['errors']==0 and stats['requests']>=180
        subprocess.run(['scripts/snapshot.sh','backup',backup],env={**env,**opts},check=True)
        o.auth('reset',dict(revision=revision,id=account,password='test-reset-expired',verification='callback'))
        sql(env,'UPDATE evgo_temporary_access SET expires_ms=1')
        p.login('09900000000','test-reset-expired',401)
        subprocess.run(['node','scripts/recover-admin.cjs','--confirm-owner'],env=env,input=b'owner-new-temporary',check=True)
        o.state(status=401)
        assert o.login(env['EVGO_ADMIN_EMAIL'],'owner-new-temporary')['temporary']
        o.auth('password',dict(current='owner-new-temporary',password='owner-rotated-password'))
        o.state()
    restore=['scripts/snapshot.sh','restore',backup,'--empty-target='+target['DB_NAME']]
    subprocess.run(restore,env={**target,**opts},check=True)
    assert subprocess.run(restore,env={**target,**opts}).returncode==2
    assert sql(target,'SELECT COUNT(*) FROM evgo_sessions')==b'0'
    with serve(target):
        p.login('09900000000','test-passenger-password')
        assert p.fetch(url)==image
        assert p.state()['revision']==revision
    if os.getenv('EVGO_PREVIOUS_DIR'):
        with serve(target,os.environ['EVGO_PREVIOUS_DIR']):
            o.login(env['EVGO_ADMIN_EMAIL'])
            assert o.state()['revision']==revision
        with serve(target):
            assert o.state()['revision']==revision
        print('Previous release and forward restart passed')
    print('Access control, temporary expiry, recovery, backup and encrypted image restore passed')
