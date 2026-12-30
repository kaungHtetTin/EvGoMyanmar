"""Three roles on an isolated MySQL database. No live receipts or money."""
import os, shutil, subprocess, tempfile, base64
from pathlib import Path
from playwright.sync_api import sync_playwright
from openpyxl import load_workbook
import finance_ui as f
from accounts import fixtures
from db import workspace

f.port=3196
photo='assets/leaflet/images/marker-icon.png'
def start(env,cwd='.'):
    proc=subprocess.Popen(['node','server.js'],cwd=cwd,env={**env,'PORT':str(f.port)},stdout=subprocess.PIPE)
    assert proc.stdout.readline().strip()==b'EV GO ready'
    return proc

def test(tmp):
    o,p,d=[f.accounts[k] for k in ['office','passenger','driver']]
    clerk=o.activate('office',2)
    accountant=o.activate('office',3)
    office=f.page('office','#reports',1366)
    click=lambda a:f.click(office,a)
    def loaded():
        office.wait_for_selector('[data-report-loaded]',state='attached',timeout=9000)
    def select(kind):
        office.select_option('#reportKind',kind)
        loaded()
    today=office.evaluate('day()')
    yesterday=office.evaluate('day(-1)')
    select('profit')
    def profit():
        loaded()
        return [int(s.replace(',','')) for s in office.locator('.reportCards strong').all_inner_texts()]
    before=profit()
    rider=dict(seat='B1',name='Thu',phone='09900000000',pickup='A',drop='B')
    def book(tid):
        return p.send('book',dict(trip=tid,phone=rider['phone'],riders=[rider],parcels=0,total=50000))['result']
    bid=book(902)
    o.send('accept',dict(ref=bid))
    for a in ['goPick','arrive','board','lock','start','dropYes','finishYes']:
        d.send(a,dict(trip=902,booking=bid,seat='B1',amount=50000))
    b=book(899)
    pic='data:image/png;base64,'+base64.b64encode(Path('assets/leaflet/images/layers.png').read_bytes()).decode()
    sid=p.send('transfer',dict(booking=b,amount=8000,provider=1,proof=pic))['model']['slips'][-1]['id']
    o.send('verify',dict(ref=sid,matched=True,account='09000000300',provider=1,reference='VOUCHER-100',amount=8000))
    o.send('cancelYes',dict(ref=str(b)+'-B1',source='Passenger',deduction=2000,reason='Policy'))
    o.send('saveRefund',dict(ref=str(b)+'-B1',amount=6000,reference='RET-100'))
    wallet=d.state()['model']['wallet']
    f.wait(office,'live.revision==='+str(o.state()['revision']))
    assert profit()[-1]==before[-1]+7000,(profit(),before)
    select('expenses')
    click('expenseCategories expenseEdit:0')
    office.fill('#expenseName','ရုံးခန်း')
    click('expenseSaveCategory:0 close expenseNew')
    office.select_option('#expenseCategory','7')
    office.fill('#expenseAmount','9000')
    office.fill('#expensePayee','Office rent')
    office.fill('#expenseRef','APR-101')
    office.fill('#expenseNote','First month')
    office.set_input_files('#voucher',photo)
    f.wait(office,'!!files.voucher')
    click('expensePost')
    office.wait_for_function("document.querySelector('.expensePaper img')?.naturalWidth>0")
    assert '9,000 MMK' in office.inner_text('dialog')
    assert len(office.pdf())>4000
    click('close')
    loaded()
    assert 'EXP-000001' in office.inner_text('main')
    model=o.state()['model']
    item=next(x for x in model['files'] if x['category']=='voucher')
    assert not item['editable']
    url=item['url']
    image=o.fetch(url)
    assert image[:4]==b'RIFF' and accountant.fetch(url)==image
    for user in [clerk,p,d]:
        m=user.state()['model']
        assert 'expenses' not in m and 'expenseCategories' not in m
        assert not any(x['category']=='voucher' for x in m['files'])
        user.fetch(url.replace('role=office','role='+user.role),status=403)
    assert d.state()['model']['wallet']==wallet
    print('Driver cash, retained cancellation, refund, encrypted receipt, staff and app privacy passed.')
    select('profit')
    assert profit()==[before[0]+5000,before[1]+2000,9000,before[-1]-2000],profit()
    with office.expect_download() as download:click('reportExcel')
    file=tmp+'/month.xlsx'
    download.value.save_as(file)
    assert any(9000 in r and before[-1]-2000 in r for r in load_workbook(file).active.values)
    select('book')
    click('reportToday')
    assert '-7,000' in office.inner_text('.reportCards')
    click('reportClose')
    office.fill('#reportBase','10000')
    office.fill('#reportCount','3000')
    click('reportSave')
    select('expenses')
    office.set_viewport_size({'width':390,'height':844})
    click('lang expenseView:1 expenseReverse:1')
    office.fill('#expenseReason','Refunded by landlord')
    click('expenseConfirm:1 close')
    select('profit')
    assert profit()[-1]==before[-1]+7000
    assert office.evaluate('document.documentElement.scrollWidth<=innerWidth')
    select('book')
    assert o.state()['model']['accounting']['closings'][0]['expected']==3000
    click('reportToday reportClose')
    assert '10,000' in office.inner_text('#closeTotals')
    office.fill('#reportCount','12000')
    office.fill('#reportNote','Recount after reversal')
    click('reportSave')
    assert o.state()['model']['accounting']['closings'][-1]['expected']==12000
    print('Office monthly P&L, Excel, print, daily balance, reversal, mobile Myanmar and revised closing passed.')
    payload=dict(category=7,date=today,payee='Supplier',amount=100,account='Bank',reference='xyz')
    for user in [accountant,clerk]:
        user.send('postExpense',payload,403)
    o.send('voidExpense',dict(id=1,reason='Twice'),422)
    for patch in [dict(amount=0),dict(amount=-10),dict(amount=0.5),dict(date=yesterday),dict(date='2099-01-01'),dict(category=99),dict(attachments=dict(voucher='bad'))]:
        o.send('postExpense',{**payload,**patch},422)
    o.send('saveExpenseCategory',dict(id=0,name=' RENT ',active=True),422)
    o.send('saveExpenseCategory',dict(id=7,name='Lease',active=False))
    o.send('postExpense',payload,422)
    payload['category']=1
    request=dict(revision=o.state()['revision'],requestId='post-replay-expense',action='postExpense',payload=payload)
    assert o.state(request)['result']==o.state(request)['result']==2
    o.send('postExpense',payload,422)
    roles=o.state()['model']['roles']
    next(x for x in roles if x['id']==3)['access'].append('expense')
    o.send('saveRole',dict(ref=3,changes=dict(roles=roles)))
    accountant.send('saveExpenseCategory',dict(id=7,name='Office lease',active=True))
    assert not f.errors,f.errors
    print('Category archive, duplicate reference, closed date, amount validation, replay and rejection checks passed.')
    return url,image

with workspace() as env,sync_playwright() as pl,tempfile.TemporaryDirectory() as tmp:
    previous=os.getenv('EVGO_PREVIOUS_DIR')
    if previous:
        proc=start(env,previous)
        try:
            f.accounts=fixtures(f.port)
            old=f.accounts['office'].state()
            assert 'expenses' not in old['model']
        finally:
            proc.terminate();proc.wait()
    proc=start(env)
    try:
        f.browser=pl.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
        if previous:
            new=f.accounts['office'].state()
            assert new['model']['expenses']==[] and old['revision']==new['revision']
            assert old['model']['bookings']==new['model']['bookings']
            print('Previous release upgraded with existing accounts and bookings.')
        else:
            f.accounts=fixtures(f.port)
        url,image=test(tmp)
        f.browser.close()
    finally:
        proc.terminate();proc.wait()
    proc=start(env)
    try:
        o=f.accounts['office']
        rows=o.state()['model']['expenses']
        assert len(rows)==2 and rows[0]['categoryName']=='ရုံးခန်း' and rows[0]['void']['date']
        assert o.fetch(url)==image
        print('MySQL restart and original voucher passed.')
    finally:
        proc.terminate();proc.wait()
