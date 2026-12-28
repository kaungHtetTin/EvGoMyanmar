"""Signed-in Office, Driver and Passenger checks with disposable MySQL."""
import os, shutil, subprocess, base64
from pathlib import Path
from playwright.sync_api import sync_playwright
import finance_ui as ui
from db import workspace
from accounts import fixtures

ui.port=3199
click, wait=ui.click, ui.wait

def run():
    o,p,d=[ui.accounts[k] for k in ('office','passenger','driver')]
    def reserve(seats):
        riders=[dict(seat=x,phone='09900000000',name='Rider '+x,pickup='Market',drop='Lake') for x in seats]
        bid=p.send('book',dict(phone='09900000000',riders=riders,trip=902,total=100000,parcels=0))['result']
        o.send('accept',dict(ref=bid))
        return bid
    first=reserve(['B1','B2'])
    last=reserve(['C1','C2'])
    proof='data:image/png;base64,'+base64.b64encode(Path('assets/leaflet/images/layers.png').read_bytes()).decode()
    sid=p.send('transfer',dict(booking=first,provider=1,amount=80000,proof=proof))['model']['slips'][-1]['id']
    o.send('verify',dict(ref=sid,amount=80000,provider=1,matched=True,account='09000000300',reference='PRE-80000'))
    driver=ui.page('driver','?trip=902')
    click(driver,'begin:902 goPick:902 stop:0 absent absentYes')
    assert driver.evaluate('D.riders[0].refundTarget===30000 && D.riders[1].paid===50000 && left(D.riders[0])===0')
    click(driver,'stop:1 arrive board stop:3 absent absentYes stop:2 arrive board start')
    click(driver,'stop:1 drop stop:2 drop dropYes finish finishYes statement:902')
    assert driver.evaluate('accounts(D).outstanding===50000 && accounts(D).revenue===50000')
    print('Driver no-shows, reallocation and drop-off with outstanding balance passed.')
    ref=str(first)+'-B1'
    def settle(net):return o.send('settleYes',dict(ids=[902],advanceIds=[],net=net),422)['error']
    assert 'no-show' in settle(45000)
    office=ui.page('office','?booking='+str(first),1360)
    assert office.evaluate(f'due(book({first}))===0&&total(book({first}))===50000')
    click(office,'refund:'+ref+' feeForm:'+ref)
    office.fill('#feeAmount','5000')
    office.fill('#feeReason','Test policy')
    click(office,'noShowFee:'+ref)
    assert office.input_value('#amt')=='25000'
    office.fill('#reference','RETURN-25')
    click(office,'saveRefund:'+ref)
    assert 'passenger' in settle(45000)
    passenger=ui.page('passenger','?booking='+str(first))
    assert passenger.evaluate('balance(B)===0&&B.paid===50000&&B.refundRows[0].refund===25000')
    click(passenger,'receipt')
    doc=passenger.inner_text('.travelDoc')
    assert all(s in doc for s in ('5,000','50,000','55,000','25,000','No-show')) and 'RETURN-25' not in doc,doc
    print('Policy deduction, remaining refund, net receipt and settlement holds passed.')
    passenger.goto(p.base+'/passenger/?booking='+str(last))
    wait(passenger,'B.stage===6 && balance(B)===50000')
    click(passenger,'pay')
    assert passenger.input_value('#amount')=='50000'
    passenger.set_input_files('#proof','assets/leaflet/images/marker-icon.png')
    wait(passenger,"proof.startsWith('data:')")
    click(passenger,'sendProof')
    sid=str(o.state()['model']['slips'][-1]['id'])
    assert 'transfer' in settle(90000)
    office.goto(o.base+'/office/?booking='+str(last))
    click(office,'slip:'+sid)
    office.fill('#reference','AFTER-50000')
    office.check('#matched')
    click(office,'verify:'+sid)
    wait(passenger,'B.paid===50000&&balance(B)===0')
    wait(driver,'accounts(D).net===90000 && accounts(D).outstanding===0')
    office.goto(o.base+'/office/?trip=902&settle#settlements')
    click(office,'settle settleYes')
    wait(driver,'D.batch')
    model=o.state()['model']
    assert model['batches'][-1]['amount']==90000
    a=model['accounting']
    assert sum(x['office'] for x in a['entries'])==15000
    assert sum(x['amount'] for x in a['cancellationFees'])==5000
    assert not any(x['trip']==902 for x in a['dues']+a['refunds'])
    row=next(t for t in d.state()['model']['trips'] if t['id']==902)['riders'][0]
    assert 'refunds' not in row and 'RETURN-25' not in str(row)
    assert not ui.errors,ui.errors
    print('Post-trip screenshot, settlement, driver statement and accounting passed.')
    return first

def start(env):
    proc=subprocess.Popen(['node','server.js'],env={**env,'PORT':str(ui.port)},stdout=subprocess.PIPE)
    assert proc.stdout.readline().strip()==b'EV GO ready'
    return proc

with workspace() as env,sync_playwright() as pl:
    proc=start(env)
    try:
        ui.accounts=fixtures(ui.port)
        ui.browser=pl.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
        first=run()
        ui.browser.close()
    finally:
        proc.terminate();proc.wait()
    proc=start(env)
    try:
        data=ui.accounts['office'].state()['model']
        b=next(x for x in data['bookings'] if x['id']==first)
        assert b['riders'][0]['refund']==25000 and b['riders'][0]['noShowFee']==5000 and b['riders'][1]['paid']==50000
        assert data['batches'][-1]['amount']==90000
        print('MySQL restart preserved no-show, refund and settlement.')
    finally:
        proc.terminate();proc.wait()
