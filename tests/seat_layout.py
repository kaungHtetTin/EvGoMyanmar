"""Four seats across on narrow screens. Use only disposable MySQL fixtures."""
import shutil
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright
from db import workspace
from accounts import fixtures, rider_form
import finance_ui as ui
import scale

ui.port = scale.PORT = 3241
click = ui.click

def check_row(page, action):
    seat = page.locator('[data-act="' + action + ':B4"]')
    seat.wait_for()
    assert seat.evaluate("""button => {
      const cabin = button.closest('.cabin').getBoundingClientRect()
      const seats = [...button.closest('.seatrow').querySelectorAll('button')].map(b => b.getBoundingClientRect())
      return seats.length === 4 && seats[0].left >= cabin.left && seats[3].right <= cabin.right &&
        seats.every((s,i) => s.top === seats[0].top && s.width >= 44 && (!i || s.left > seats[i-1].right))
    }""")

with workspace() as env, scale.server('.',env), sync_playwright() as playwright:
    ui.accounts = fixtures(ui.port)
    o = ui.accounts['office']
    for invalid in [[2, 4, 4], [1, 5, 3], [1, 4, 4, 4, 4, 4]]:
        cars = o.state()['model']['cars']
        cars[0]['rows'] = invalid
        o.send('saveCar', dict(ref=1, changes=dict(cars=cars)), 422)
    ui.browser = playwright.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    office = ui.page('office','#cars',320)
    click(office,'car:1 plus:1 plus:1 plus:2')
    assert office.locator('#layout [data-act="plus:0"]').is_disabled()
    assert office.locator('#layout [data-act="plus:1"]').is_disabled()
    assert office.locator('#layout h3').inner_text().endswith('9')
    assert office.locator('#layout').evaluate('x => x.scrollWidth <= x.clientWidth')
    click(office,'saveCar:1')
    assert o.state()['model']['cars'][0]['rows'] == [1,4,4]
    office.reload()
    click(office,'car:1')
    assert 'C4' in office.inner_text('#layout')
    print('PASS layout limits, mobile editor and persisted B4/C4')
    driver = ui.page('driver','',320)
    click(driver,'new prices')
    check_row(driver,'chair')
    click(driver,'chair:B4')
    driver.fill('#price','67000')
    click(driver,'saveSeat:B4')
    assert '67,000' in driver.inner_text('.cabin')
    office.goto(o.base+'/office/?trip=902')
    click(office,'editTrip:902')
    assert office.input_value('#priceB4')=='0'
    assert office.input_value('#priceB2')=='50000'
    office.fill('#priceB4','67000')
    office.fill('#priceC4','57000')
    click(office,'publish newBook:902')
    check_row(office,'seat')
    click(office,'seat:C4 riders')
    rider_form(office,True)
    click(office,'saveBooking')
    assert o.state()['model']['bookings'][-1]['riders'][0]['seat']=='C4'
    print('PASS Driver pricing, existing departure upgrade and Office C4 sale')
    passenger = ui.page('passenger','?trip=902',320)
    check_row(passenger,'seat')
    assert passenger.locator('[data-act="seat:C4"]').is_disabled()
    click(passenger,'seat:B4 riders')
    rider_form(passenger)
    click(passenger,'nextRider submit')
    rider = o.state()['model']['bookings'][-1]['riders'][0]
    assert (rider['seat'],rider['price'])==('B4',67000)
    assert not ui.errors,ui.errors
    print('PASS Passenger C4 lock and B4 booking at the selected fare')
    ui.browser.close()

    cars = o.state()['model']['cars']
    cars[0]['rows'] = [1,4,4,4,4]
    o.send('saveCar', dict(ref=1, changes=dict(cars=cars)))
    template = next(t for t in o.state()['model']['trips'] if t['id']==902)
    seats = ['A1'] + [r+str(c) for r in 'BCDE' for c in range(1,5)]
    day = datetime.now(timezone(timedelta(hours=6,minutes=30))).date() + timedelta(days=10)
    departure = dict(template, id=0, date=day.isoformat(), prices=dict.fromkeys(seats,50000))
    tid = o.send('publish', dict(trips=[departure]))['result']
    phone = '09900000000'
    riders = [dict(name='Guest',seat=k,phone=phone,pickup='A',drop='B') for k in seats]
    sale = dict(trip=tid,phone=phone,riders=riders,total=850000,parcels=0)
    ui.accounts['passenger'].send('book',sale)
    assert [r['seat'] for r in o.state()['model']['bookings'][-1]['riders']]==seats
    ui.accounts['passenger'].send('book',sale,409)
    print('PASS 17 seats in one MySQL booking and duplicate sale blocked')
