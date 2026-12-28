"""Booking changes and recurring dispatch with independent sessions on disposable MySQL."""
import base64, os, shutil, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
from accounts import fixtures
from db import workspace
import finance_ui as ui

ui.port=3198
click,wait=ui.click,ui.wait
def start(env):
    proc=subprocess.Popen(['node','server.js'],env={**env,'PORT':str(ui.port)},stdout=subprocess.PIPE)
    assert proc.stdout.readline().strip()==b'EV GO ready'
    return proc

def run():
    o,p,d=[ui.accounts[k] for k in ['office','passenger','driver']]
    office=ui.page('office','#trips',1360)
    day=lambda n: office.evaluate(f'day({n})')
    def use(a):click(office,a)
    use('opsCalendar opsMonth:1')
    if day(0)[:7]==day(1)[:7]:use('opsMonth:-1')
    use('opsDate:'+day(1))
    assert 'TR-0902' in office.inner_text('main')
    use('trip:902 duplicate:902')
    office.fill('#date',day(6))
    office.select_option('#repeat','3')
    office.select_option('#interval','7')
    office.fill('#priceB2','40000')
    use('publish')
    trips=o.state()['model']['trips'][-3:]
    assert [x['date'] for x in trips]==[day(6),day(13),day(20)]
    tid=trips[0]['id']
    use('close opsCalendar')
    driver=ui.page('driver')
    click(driver,'new')
    driver.fill('#date',day(27))
    driver.select_option('#repeat','2')
    driver.select_option('#interval','7')
    click(driver,'prices review submit')
    assert driver.evaluate("view==='pending'"),driver.inner_text('body')
    pending=o.state()['model']['trips'][-2:]
    assert [x['date'] for x in pending]==[day(27),day(34)] and all(x['status']=='Pending' for x in pending)
    wait(office,'!!trip('+str(pending[0]['id'])+')')
    office.goto(o.base+'/office/?trip='+str(pending[0]['id']))
    use('publish close')
    assert o.state()['model']['trips'][-2]['status']=='Scheduled'
    print('Calendar, duplication, weekly series and office approval passed.')
    rider=dict(seat='B1',name='Kyaw Lin',phone='09955555555',pickup='First Street',drop='Last Street',pickupPin=dict(lat=16.81,lng=96.16))
    bid=p.send('book',dict(trip=902,phone='09900000000',riders=[rider],parcels=0,total=50000))['result']
    b=str(bid)
    o.send('accept',dict(ref=bid))
    proof='data:image/png;base64,'+base64.b64encode(Path('assets/leaflet/images/marker-icon.png').read_bytes()).decode()
    sid=p.send('transfer',dict(booking=bid,provider=1,amount=50000,proof=proof))['model']['slips'][-1]['id']
    o.send('verify',dict(ref=sid,matched=True,account='09000000300',provider=1,amount=50000,reference='MOVE-001'))
    initial=p.state()['model']['bookings'][0]
    passenger=ui.page('passenger','?booking='+b)
    office.goto(o.base+'/office/?booking='+b)
    use('editBook:'+b)
    office.fill('#moveDate',day(6))
    wait(office,f'bookDraft.trip==={tid}')
    use('seat:B2 replace:B2 riders saveBooking')
    assert '10,000' in office.inner_text('dialog'),office.inner_text('dialog')
    use('opsConfirm')
    result=p.state()['model']['bookings'][0]
    assert result['trip']==tid and result['riders'][0]['seat']=='B2',result
    assert result['changes'][0]['delta']==-10000 and result['fareCredit']['paid']==10000
    assert result['ticketNo']!=initial['ticketNo'] and result['trackingLinks']!=initial['trackingLinks']
    wait(passenger,f'B.trip==={tid} && B.seats[0]==="B2"')
    assert '10,000' in passenger.inner_text('body')
    assert any(x['ref']=='BK-'+b+'-DIFF' and x['due']==10000 for x in o.state()['model']['accounting']['refunds'])
    use('refund:'+b+'-DIFF')
    office.fill('#reference','RF-CHANGE-1')
    use('saveRefund:'+b+'-DIFF close')
    wait(passenger,'B.fareCredit.refund===10000')
    click(passenger,'receipt')
    assert '40,000' in passenger.inner_text('.travelDoc') and 'RF-CHANGE' not in passenger.inner_text('body')
    current=p.state()['model']['bookings'][0]
    assert 'refunds' not in current['fareCredit']
    assert sum(x['office'] for x in o.state()['model']['accounting']['entries'])==40000
    o.send('saveRefund',dict(ref=b+'-DIFF',amount=1,reference='RF-CHANGE-2'),422)
    print('Verified prepayment, changed date and seat, original link rotation, excess refund, history and receipt passed.')
    driver.goto(d.base+'/driver/?trip='+str(tid))
    click(driver,'sheetOpen:'+str(tid)+' sheetMode:1')
    assert 'First Street' in driver.inner_text('.runSheet') and 'Last Street' not in driver.inner_text('.runSheet')
    click(driver,'sheetMode:2')
    assert 'Last Street' in driver.inner_text('.runSheet')
    assert len(driver.pdf())>4000
    driver.evaluate('window.print=()=>window.printed=true')
    click(driver,'sheetPrint')
    wait(driver,'window.printed')
    office.goto(o.base+'/office/?trip='+str(tid))
    use('sheetOpen:'+str(tid))
    assert 'Kyaw Lin' in office.inner_text('.runSheet')
    assert len(office.pdf())>4000
    use('close go:bookings opsLookup')
    office.fill('#customerPhone','+95 9 955555555')
    use('opsAgain:'+b)
    assert office.evaluate('bookDraft.id===0 && bookDraft.riders[0].paid===0 && bookDraft.riders[0].pin.lat===16.81')
    use('riders saveBooking')
    assert o.state()['model']['bookings'][-1]['status']=='Pending'
    use('close newBook')
    office.select_option('#bookTrip','902')
    use('seat:C1 riders')
    office.fill('#rphone','09955555555')
    assert office.input_value('#rname')=='Kyaw Lin' and office.input_value('#pickup')=='First Street'
    passenger.goto(p.base+'/passenger/?booking='+b)
    click(passenger,'bookAgain search')
    ride=str(passenger.evaluate('carList.filter(c=>c&&c.from===D.from&&c.to===D.to&&c.date===D.date&&availableTrip(c))[0].id'))
    click(passenger,'ride:'+ride+' seat:C2 riders')
    assert passenger.input_value('#name')=='Kyaw Lin'
    assert passenger.input_value('#pickup')=='First Street'
    click(passenger,'nextRider submit')
    assert len(p.state()['model']['bookings'])==2
    pair=p.send('book',dict(trip=902,phone='09900000000',riders=[dict(rider,seat='A1'),dict(rider,seat='C1',name='Su')],parcels=0,total=115000))['result']
    o.send('accept',dict(ref=pair))
    office.goto(o.base+'/office/?booking='+str(pair))
    use(f'editBook:{pair} seat:A1 swap:A1 riders saveBooking saveBooking opsConfirm')
    updated=next(x for x in o.state()['model']['bookings'] if x['id']==pair)
    assert [(x['name'],x['seat'],x['price']) for x in updated['riders']]==[('Kyaw Lin','C1',50000),('Su','A1',65000)]
    assert updated['changes'][0]['delta']==0
    use('close go:trips')
    office.set_viewport_size({'width':390,'height':840})
    use('lang opsCalendar')
    assert not ui.errors,ui.errors
    print('Both manifests, printable pickup/drop lists, phone lookup, address autofill, rebooking and Burmese mobile layout passed.')
    return bid

with workspace() as env,sync_playwright() as pl:
    proc=start(env)
    try:
        ui.accounts=fixtures(ui.port)
        ui.browser=pl.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
        bid=run()
        ui.browser.close()
    finally:
        proc.terminate();proc.wait()
    proc=start(env)
    try:
        b=next(b for b in ui.accounts['office'].state()['model']['bookings'] if b['id']==bid)
        assert b['changes'][0]['before']['trip']==902 and b['fareCredit']['refund']==10000
        print('History and refund survived MySQL restart.')
    finally:
        proc.terminate();proc.wait()
