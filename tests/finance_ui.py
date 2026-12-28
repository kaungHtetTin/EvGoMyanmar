"""Click through Office cash-out reconciliation and staged refund with mobile Driver and Passenger."""
from pathlib import Path
import os, subprocess, shutil
from playwright.sync_api import sync_playwright
from accounts import fixtures
from db import workspace

os.chdir(Path(__file__).resolve().parent.parent)
port=3138
errors=[]

def wait(item,expr):
    for _ in range(125):
        if item.evaluate(expr):return
        item.wait_for_timeout(100)
    raise AssertionError((expr,errors,item.inner_text("body")[-400:]))

def page(role,query='',width=390):
    item=browser.new_page(viewport={'width':width,'height':840})
    item.set_default_timeout(11000)
    item.on('pageerror',lambda err: errors.append(err.stack))
    accounts[role].attach(item)
    item.goto(f'http://127.0.0.1:{port}/{role}/'+query)
    wait(item,"typeof live!=='undefined' && live.revision>0")
    return item

def click(item,actions):
    for action in actions.split():
        scope='dialog[open] ' if item.locator('dialog[open]').count() else ''
        try:
            item.locator(scope+'[data-act="'+action+'"]:visible').first.click()
            wait(item,'!live.busy')
            assert not errors,errors
            assert item.evaluate('document.documentElement.scrollWidth<=innerWidth'),action
        except Exception:
            print(action,item.inner_text('body')[-650:],errors)
            raise

def run():
    o,p,d=accounts['office'],accounts['passenger'],accounts['driver']
    def book(tid):
        return p.send('book',dict(trip=tid,phone='09900000000',riders=[dict(seat='B1',name='Min Thu',phone='09900000000',pickup='A',drop='B')],parcels=0,total=50000))['result']
    bid=book(902)
    o.send('accept',dict(ref=bid))
    o.send('send',dict(ref=bid,slip=dict(amount=40000,provider=1,image=image)))
    slip=o.state()['model']['slips'][-1]
    o.send('verify',dict(ref=slip['id'],matched=True,amount=40000,provider=1,account=slip['account'],reference='TEST-500'))
    for a in ['goPick','arrive','board','lock','start','dropYes','finishYes']:
        d.send(a,dict(trip=902,booking=bid,seat='B1',amount=10000))
    driver=page('driver','?trip=902')
    click(driver,'earn payout')
    assert driver.input_value('#amt')=='35000'
    driver.fill('#amt','30000')
    click(driver,'request')
    assert driver.input_value('#amt')=='5000'
    office=page('office','#settlements',1280)
    click(office,'settleTab:2 payout:1 payOutYes:1')
    wait(driver,"S.requests[0].status==='Approved'")
    assert driver.input_value('#amt')=='5000'
    click(office,'payout:1')
    office.fill('#reference','PAYOUT-400')
    click(office,'payOutPaid:1')
    wait(driver,"S.requests[0].status==='Paid'")
    office.goto(f'http://127.0.0.1:{port}/office/?trip=902&settle#settlements')
    click(office,'settle')
    assert '5,000 MMK' in office.inner_text('dialog') and '30,000 MMK' in office.inner_text('dialog')
    click(office,'settleYes')
    batch=str(o.state()['model']['batches'][-1]['id'])
    wait(driver,'D.batch')
    driver.reload()
    click(driver,'batch')
    assert '30,000 MMK' in driver.inner_text('body') and '5,000 MMK' in driver.inner_text('body')
    click(office,'reopen:'+batch)
    office.fill('#reason','Reconciliation review')
    click(office,'reopenYes:'+batch)
    office.locator('[data-trip="902"]').check()
    click(office,'settle settleYes')
    assert o.state()['model']['batches'][-1]['amount']==0
    print('Paid advance, settlement, reopening and zero-delta settlement UI passed')
    bid=str(book(899))
    seat=bid+'-B1'
    office.goto(f'http://127.0.0.1:{port}/office/?booking='+bid)
    click(office,'transfer:'+bid)
    office.fill('#amount','12000')
    office.set_input_files('#slipPhoto','assets/leaflet/images/layers.png')
    wait(office,'files.slipPhoto')
    click(office,'send:'+bid)
    office.fill('#reference','PAY-123')
    office.check('#matched')
    sid=str(o.state()['model']['slips'][-1]['id'])
    click(office,'verify:'+sid+' cancelSeat:'+seat)
    office.select_option('#source','Driver')
    office.fill('#reason','Vehicle unavailable')
    click(office,'cancelYes:'+seat+' refund:'+seat)
    office.fill('#amt','5000')
    office.fill('#reference','REF-101')
    click(office,'saveRefund:'+seat)
    assert office.input_value('#amt')=='7000'
    passenger=page('passenger','?booking='+bid)
    assert '7,000 MMK' in passenger.inner_text('body')
    assert not passenger.locator('[data-act=ticket]').count()
    click(passenger,'receipt')
    assert 'Refund outstanding' in passenger.inner_text('.travelDoc')
    assert '7,000 MMK' in passenger.inner_text('.travelDoc')
    prior=passenger.locator('.travelDoc').get_attribute('data-document')
    office.fill('#reference','REF-102')
    click(office,'saveRefund:'+seat)
    wait(passenger,'B.refundRows[0].refundDone')
    assert prior!=passenger.locator('.travelDoc').get_attribute('data-document')
    text=passenger.inner_text('.travelDoc')
    assert '-7,000 MMK' in text and '-5,000 MMK' in text and 'REF-101' not in text and 'Refund outstanding' not in text
    assert 'REF-102' in office.inner_text('dialog') and 'REF-101' in office.inner_text('dialog')
    click(office,'close go:activity')
    assert 'REF-102' in office.inner_text('body') and not errors,errors
    print('Office upload, verification, cancellation, staged refund, passenger balance and audit UI passed')

if __name__=='__main__':
    import base64
    image='data:image/png;base64,'+base64.b64encode(Path('assets/leaflet/images/marker-icon.png').read_bytes()).decode()
    with workspace() as env,sync_playwright() as pp:
        proc=subprocess.Popen(['node','server.js'],env={**env,'PORT':str(port)},stdout=subprocess.PIPE)
        try:
            assert proc.stdout.readline().strip()==b'EV GO ready'
            browser=pp.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
            accounts=fixtures(port)
            run()
        finally:
            proc.terminate()
            proc.wait()
