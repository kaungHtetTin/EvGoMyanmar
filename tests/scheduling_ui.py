from accounts import rider_form
"""Browser checks for Myanmar departures and form preservation in seat races."""
import os
from datetime import datetime,timedelta,timezone
from pathlib import Path
import shutil
import subprocess
from playwright.sync_api import sync_playwright
from accounts import Client,fixtures
from db import workspace
import finance_ui as ui

os.chdir(Path(__file__).resolve().parent.parent)
ui.port=3143
click,wait=ui.click,ui.wait
today=datetime.now(timezone(timedelta(hours=6,minutes=30))).date()

def test():
    o,p=ui.accounts['office'],ui.accounts['passenger']
    q=Client(ui.port,'passenger')
    q.signup('09900000444')
    office=ui.page('office','#trips',1280)
    click(office,'newTrip')
    office.fill('#date',(today+timedelta(days=1)).isoformat())
    office.fill('#time','09:00')
    office.fill('#durationMinutes','100')
    click(office,'publish')
    assert '0902' in office.inner_text('#scheduleHint')
    assert office.input_value('#durationMinutes')=='100'
    office.fill('#date',(today+timedelta(days=7)).isoformat())
    office.fill('#time','23:30')
    assert '01:10' in office.inner_text('#scheduleHint')
    click(office,'publish')
    assert '01:10' in office.inner_text('dialog')
    tid=o.state()['model']['trips'][-1]['id']
    click(office,'close')
    driver=ui.page('driver')
    click(driver,'new')
    driver.fill('#date',(today+timedelta(days=8)).isoformat())
    driver.fill('#time','00:30')
    driver.fill('#durationMinutes','120')
    assert '02:30' in driver.inner_text('#arrival')
    click(driver,'prices review submit')
    assert driver.evaluate('view==="review" && draft.durationMinutes===120')
    assert o.state()['model']['trips'][-1]['id']==tid
    print('Office schedule warning, overnight arrival and Driver overlap checks passed.')

    def take(seat):
        return q.send('book',dict(trip=902,phone='09900000444',parcels=0,total=50000,
            riders=[dict(name='First buyer',seat=seat,phone='09900000444',pickup='A',drop='B')]))

    passenger=ui.page('passenger','?trip=902')
    click(passenger,'seat:B1 riders')
    rider_form(passenger)
    passenger.fill('#name','Retained rider')
    passenger.fill('#pickup','Retained home')
    click(passenger,'nextRider')
    take('B1')
    wait(passenger,"view==='seats'")
    assert passenger.locator('[data-act="seat:B1"]').is_disabled()
    click(passenger,'seat:B2 riders')
    assert passenger.input_value('#name')=='Retained rider'
    assert passenger.input_value('#pickup')=='Retained home'
    click(passenger,'nextRider')
    tr=next(t for t in o.state()['model']['trips'] if t['id']==902)
    tr['prices']['B2']=54000
    o.send('publish',dict(trips=[tr]))
    wait(passenger,"view==='seats'")
    click(passenger,'riders')
    assert passenger.input_value('#name')=='Retained rider'
    click(passenger,'nextRider')
    assert '54,000 MMK' in passenger.inner_text('body')
    # Simulate losing the HTTP response after MySQL committed the sale.
    ids=[]
    def drop_response(route):
        request=route.request
        if request.method=='POST' and request.post_data_json.get('action')=='book':
            ids.append(request.post_data_json['requestId'])
            if len(ids)==1:
                assert route.fetch().ok
                route.abort('connectionreset')
                return
        route.continue_()
    passenger.route('**/api/state*',drop_response)
    click(passenger,'submit')
    assert len(ids)==2 and ids[0]==ids[1]
    assert len(p.state()['model']['bookings'])==1
    assert passenger.evaluate("view==='pending'")
    print('Passenger retained inputs, new price review and dropped-response replay passed.')
    wait(office,"trip(902).prices.B2===54000")
    office.goto(o.base+'/office/?trip=902')
    click(office,'newBook:902 seat:C1 riders')
    rider_form(office,True)
    office.fill('#rname','Telephone booking')
    take('C1')
    click(office,'saveBooking')
    assert office.locator('[data-act="seat:C1"]').is_disabled()
    click(office,'seat:C2 riders')
    assert office.input_value('#rname')=='Telephone booking'
    click(office,'saveBooking')
    assert o.state()['model']['bookings'][-1]['riders'][0]['seat']=='C2'
    assert not ui.errors,ui.errors
    print('Office concurrent sale and replacement seat with full rider data passed.')

with workspace() as env,sync_playwright() as pp:
    server=subprocess.Popen(['node','server.js'],env={**env,'PORT':str(ui.port)},stdout=subprocess.PIPE)
    try:
        assert server.stdout.readline().strip()==b'EV GO ready'
        ui.browser=pp.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
        ui.accounts=fixtures(ui.port)
        test()
    finally:
        server.terminate()
        server.wait()
