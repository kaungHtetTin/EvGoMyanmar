"""Disposable accounts, MySQL, real payment uploads, driver and passenger browsers."""
import base64, os, subprocess, shutil, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from openpyxl import load_workbook
import finance_ui as f
from accounts import fixtures
from db import workspace

f.port=3194
f.image='data:image/png;base64,'+base64.b64encode(Path('assets/leaflet/images/marker-icon.png').read_bytes()).decode()
def start():
    proc=subprocess.Popen(['node','server.js'],env={**env,'PORT':str(f.port)},stdout=subprocess.PIPE)
    assert proc.stdout.readline().strip()==b'EV GO ready'
    return proc

def test(tmp):
    f.run()
    o=f.accounts['office']
    clerk=o.activate('office',2)
    for c in [clerk,f.accounts['passenger'],f.accounts['driver']]:
        assert not {'accounting','opening','closings'}.intersection(c.state()['model'])
    clerk.send('closeDay',{},403)
    driver=f.page('driver','?trip=902')
    f.click(driver,'earn range:4')
    driver.fill('#earnEnd',driver.evaluate('day(2)'))
    driver.fill('#earnStart',driver.evaluate('day(1)'))
    assert '50,000 MMK' in driver.inner_text('body'),driver.inner_text('body')
    assert 'Parcels' in driver.inner_text('body')
    page=f.page('office','#reports',1280)
    click=lambda a:f.click(page,a)
    click('reportToday')
    model=o.state()['model']
    ledger=model['accounting']
    tx=ledger['entries']
    print([(x['type'],x['office'],x['driverCash']) for x in tx[:10]])
    assert sum(x['office'] for x in tx)==5000
    assert sum(x['driverCash'] for x in tx)==10000
    assert len([x for x in tx if x['type']=='Refund'])==2
    assert '5,000' in page.inner_text('.reportCards')
    def loaded():
        page.wait_for_selector('[data-report-loaded]',state='attached',timeout=9000)
    def select(kind):
        page.select_option('#reportKind',kind)
        loaded()
    select('bank')
    assert '52,000' in page.inner_text('main') and '09000000300' in page.inner_text('main')
    for k in ['statement','settlements','journal','balances','route','vehicle','day','month','refunds','commission','operations']:
        select(k)
        assert page.locator('main h1').is_visible(),k
    select('statement')
    page.select_option('#reportDriver','1')
    page.fill('#reportEnd',page.evaluate('day(2)'))
    loaded()
    assert 'TR-902' in page.inner_text('main')
    for action,ext in [('reportExcel','xlsx'),('reportCSV','csv')]:
        with page.expect_download() as download:click(action)
        path=tmp+'/export.'+ext
        download.value.save_as(path)
        if ext=='xlsx':
            rows=list(load_workbook(path).active.values)
            assert any('TR-902' in r and 50000 in r and 5000 in r for r in rows),rows[:9]
        else:assert 'TR-902' in Path(path).read_text()
    assert len(page.pdf(landscape=True))>5000
    page.evaluate('window.print=()=>window.didPrint=true')
    click('reportPrint')
    page.wait_for_function('window.didPrint === true')
    select('book')
    click('reportToday')
    click('reportClose')
    page.fill('#reportBase','100000')
    page.fill('#reportCount','104000')
    assert '-1,000' in page.inner_text('#closeTotals')
    page.fill('#reportNote','Count under review')
    click('reportSave')
    assert not page.locator('dialog[open]').count(),page.inner_text('body')[-700:]
    x=o.state()['model']['accounting']['closings'][-1]
    assert (x['opening'],x['expected'],x['variance'],x['cash'])==(100000,105000,-1000,10000),x
    o.send('closeDay',x,422)
    o.send('closeDay',{**x,'date':'2099-12-31'},422)
    click('reportClose')
    page.fill('#reportCount','105000')
    page.fill('#reportNote','Recount complete')
    click('reportSave')
    select('history')
    assert 'Recount complete' in page.inner_text('main')
    page.set_viewport_size({'width':390,'height':844})
    click('lang')
    for kind in ['history','book','journal','statement','route','balances']:
        select(kind)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),kind
    assert not f.errors,f.errors
    print('Reports, permissions, MMK statement, daily reconciliation, revision history, mobile Myanmar, XLSX, CSV, print and PDF passed.')

with workspace() as env,sync_playwright() as pl,tempfile.TemporaryDirectory() as tmp:
    proc=start()
    try:
        f.browser=pl.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
        f.accounts=fixtures(f.port)
        test(tmp)
        f.browser.close()
    finally:
        proc.terminate();proc.wait()
    proc=start()
    try:
        assert [x['variance'] for x in f.accounts['office'].state()['model']['accounting']['closings']]==[-1000,0]
        print('Closing snapshots survived restart.')
    finally:
        proc.terminate();proc.wait()
