"""Authenticated trip documents, callbacks, SOS, role boundaries and delivery on MySQL."""
import base64, shutil, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
from accounts import fixtures, Client, rider_form
from db import workspace
import finance_ui as ui
ui.port=3147
click,wait,page=ui.click,ui.wait,ui.page

def run():
    o,p,d=[ui.accounts[k] for k in ['office','passenger','driver']]
    q=Client(ui.port,'passenger')
    q.signup('09988889988')
    clerk=o.activate('office',2)
    finance=o.activate('office',3)
    policies=dict(support='09 111 222 333', emergency='+95 9 555 123 456',rules='Rules',refunds='Refund')
    o.send('savePolicies',dict(changes={**policies,'support':'javascript:alert(1)'}),422)
    o.send('savePolicies',dict(changes=policies))
    passenger=page('passenger','?trip=902',360)
    click(passenger,'seat:B1 riders')
    rider_form(passenger)
    assert not passenger.locator('[data-act=fill]').count()
    click(passenger,'pin:pickup')
    assert passenger.is_disabled('#pinSave')
    passenger.locator('#pinMap').click(position={'x':133,'y':133})
    passenger.click('#pinSave')
    click(passenger,'nextRider submit')
    bid=passenger.evaluate('B.id')
    def current():
        return next(x for x in p.state()['model']['bookings'] if x['id']==bid)
    assert current()['riders'][0]['end'] is None
    assert 16<current()['riders'][0]['pin']['lat']<17
    assert not current().get('ticketNo') and not current().get('receiptNo')
    assert not passenger.locator('[data-act=ticket],[data-act=receipt]').count()
    img='data:image/png;base64,'+base64.b64encode(Path('assets/leaflet/images/marker-icon.png').read_bytes()).decode()
    p.send('transfer',dict(booking=bid,provider=1,amount=12000,proof=img))
    assert not current().get('receiptNo')
    slip=o.state()['model']['slips'][-1]
    o.send('verify',dict(ref=slip['id'],amount=12000,reference='TX-MANUAL-004',provider=1,account=slip['account'],matched=True))
    assert current()['receiptNo'] and not current().get('ticketNo')
    passenger.evaluate('live.refresh()')
    click(passenger,'receipt')
    assert '12,000 MMK' in passenger.inner_text('.travelDoc') and '38,000 MMK' in passenger.inner_text('.travelDoc')
    assert 'TX-MANUAL-004' not in str(p.state()['model']['slips'])
    office=page('office',f'?booking={bid}',1280)
    click(office,f'accept:{bid} ticket:{bid}')
    driver=page('driver','?trip=902')
    ticket=current()['ticketNo']
    passenger.goto(p.base+'/passenger/?booking='+str(bid))
    click(passenger,'ticket')
    for tab in [office,passenger]:
        text=tab.inner_text('.travelDoc')
        assert ticket in text and 'Min Thu' in text and 'B1' in text and 'MMT' in text
        assert all(x not in tab.inner_text('body').lower() for x in ['demo','sample','not valid for travel'])
        tab.evaluate('window.print=()=>window.printed=true')
        click(tab,'printPaper' if tab==office else 'print')
        wait(tab,'!!window.printed')
        pdf=tab.pdf()
        assert len(pdf)>4500,len(pdf)
        if shutil.which('pdftotext'):
            content=subprocess.check_output(['pdftotext','-','-'],input=pdf).decode()
            assert ticket in content and 'Min Thu' in content and 'Sign out' not in content,content[:450]
    click(driver,'person:902-0')
    assert ticket in driver.inner_text('body')
    assert driver.locator('[href="tel:09900000000"]').count()
    assert driver.locator('[href*="openstreetmap.org/?mlat="]').count()
    assert ticket not in str(q.state())
    print('Real pin, pending and verified payment, ticket code, phone and print on all three apps passed')
    click(passenger,'booking')
    number=d.state()['model']['driver']['phone'].replace(' ','')
    assert passenger.locator('[href="tel:'+number+'"]').count()
    click(office,f'book:{bid} receipt:{bid}')
    assert current()['receiptNo'] in office.inner_text('dialog')
    assert 'PAY-'+str(slip['id']) in office.inner_text('.travelDoc')
    click(office,'close go:support')
    prev=o.state()['inbox']['unread']
    q.send('sos',dict(booking=bid),422)
    p.send('issue',dict(kind='SOS',text='forged'),422)
    p.send('sos',dict(location=dict(lat=300,lng=10)),422)
    passenger.context.grant_permissions(['geolocation'])
    passenger.context.set_geolocation(dict(latitude=16.831,longitude=96.117,accuracy=6))
    click(passenger,'sos locateSOS')
    wait(passenger,"document.querySelector('#fixState').innerText.includes('±')")
    assert passenger.locator('[href="tel:+959555123456"]').count()
    passenger.fill('#sosText','Please call immediately')
    click(passenger,'sendSOS')
    v=o.state()['model']['issues'][-1]
    n=v['id']
    assert v['kind']=='SOS' and v['location']==dict(lat=16.831,lng=96.117) and v['booking']==bid and v['trip']==902
    assert o.state()['inbox']['unread']==prev+1
    assert clerk.state()['inbox']['items'][0]['code']=='sosOpen'
    assert not finance.state()['model']['issues'] and 'sosOpen' not in str(finance.state()['inbox'])
    assert not q.state()['model']['issues'] and not d.state()['model']['issues']
    assert p.send('sos',dict(booking=bid))['result']==n
    assert o.state()['inbox']['unread']==prev+1
    clerk.send('ackSOS',dict(ref=n),403)
    o.send('resolve',dict(ref=n,note='too early'),422)
    wait(office,'S.issues.at(-1)?.id==='+str(n))
    click(office,'issue:'+str(n))
    assert office.locator('dialog[open] [href="tel:09900000000"]').count()
    assert '16.831' in office.locator('dialog[open] [href*=openstreetmap]').get_attribute('href')
    click(office,'ackSOS:'+str(n))
    office.fill('#resolution','Private desk notes')
    o.send('ackSOS',dict(ref=n),422)
    click(office,'resolve:'+str(n))
    v=o.state()['model']['issues'][-1]
    assert v['status']=='Resolved' and v['ackBy']==v['resolvedBy']==1 and v['createdAt']<=v['ackAt']<=v['resolvedAt']
    assert 'Private desk notes' not in str(p.state())
    passenger.evaluate('live.refresh()')
    assert p.state()['inbox']['items'][0]['code']=='sosResolved'
    o.send('resolve',dict(ref=n,note='overwrite'),422)
    print('Passenger SOS location, delivery, duplicate suppression, callbacks and role restrictions passed')
    click(office,'close')
    for action in ['goPick','arrive','board','lock']:
        d.send(action,dict(trip=902,booking=bid,seat='B1',amount=38000))
    receipt=current()['receiptNo']
    assert ticket==current()['ticketNo']
    driver.goto(d.base+'/driver/?trip=902')
    click(driver,'sos sendSOS')
    v=o.state()['model']['issues'][-1]
    assert v['role']=='driver' and not v['location'] and v['trip']==902 and v['status']=='Open'
    assert len(p.state()['model']['issues'])==1
    office.evaluate('live.refresh()')
    click(office,'issue:'+str(v['id']))
    assert office.locator('dialog[open] [data-act="map:902"]').count()
    click(office,'ackSOS:'+str(v['id']))
    assert d.state()['inbox']['items'][0]['code']=='sosAcknowledged'
    office.fill('#resolution','Called driver')
    click(office,'resolve:'+str(v['id']))
    assert d.state()['inbox']['items'][0]['code']=='sosResolved'
    passenger.evaluate('live.refresh()')
    click(passenger,'receipt')
    assert receipt in passenger.inner_text('.travelDoc') and 'Cash' in passenger.inner_text('.travelDoc')
    o.send('saveCash',dict(ref=str(bid)+'-B1',amount=31000,reason='Cash recounted'))
    passenger.evaluate('live.refresh()')
    assert receipt!=current()['receiptNo'] and '7,000 MMK' in passenger.inner_text('.travelDoc')
    click(passenger,'booking contact')
    assert passenger.locator('dialog[open] [href="tel:09111222333"]').count()
    assert not ui.errors,ui.errors
    print('Active driver SOS without coordinates, office map, cash and receipt correction passed')

with workspace() as env,sync_playwright() as pp:
    server=subprocess.Popen(['node','server.js'],env={**env,'PORT':str(ui.port)},stdout=subprocess.PIPE)
    try:
        assert server.stdout.readline().strip()==b'EV GO ready'
        ui.browser=pp.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
        ui.accounts=fixtures(ui.port)
        run()
    finally:
        server.terminate()
        server.wait()
