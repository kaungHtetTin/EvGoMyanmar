// A shared transport for all three apps. Only UI preferences stay on this device.
const tripCode = (id) => 'TR-' + String(id).padStart(4, '0')
const params = new URLSearchParams(location.search)
const live = {
  role: location.pathname.split('/')[1],
  user: '',
  revision: 0,
  clockOffset: 0,
  now() {
    return Date.now() + this.clockOffset
  },
  nextExpiry: Infinity,
  busy: false,
  model: null,
  url() {
    return '/api/state?role=' + this.role
  },
  account(mode = 'login') {
    location.replace(
      '/auth/?role=' +
        this.role +
        '&mode=' +
        mode +
        (params.has('trip') ? '&trip=' + Number(params.get('trip')) : ''),
    )
  },
  async authenticate(action, data = {}) {
    try {
      const response = await fetch('/api/auth/' + action + '?role=' + this.role, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-EVGO-Account': String(this.me.id) },
        body: JSON.stringify(data),
      })
      const answer = await response.json()
      if (!response.ok) throw Error(answer.error)
      if (action === 'logout') {
        sessionStorage.removeItem('evgo.gps.session')
        return this.account()
      }
      location.reload()
    } catch (e) {
      toast(e.message)
    }
  },
  status(label, err = false) {
    const el = document.getElementById('connection')
    if (el) {
      el.textContent = label
      el.classList.toggle('offline', err)
    }
  },
  logo() {
    const name = this.model?.business?.brand || 'EV GO'
    return (
      '<div class="brand"><img src="assets/mark.svg" alt="">' +
      (name === 'EV GO'
        ? 'EV<span>GO</span>'
        : '<b class="businessName" title="' + esc(name) + '">' + esc(name) + '</b>') +
      '</div>'
    )
  },
  bar() {
    const role = this.role
    if (role === 'guest') return ''
    return (
      '<div class="syncbar"><a href="/connect/" id="connection">Connected</a><div>' +
      FileUI.bar() +
      '<a href="/auth/?role=' +
      role +
      '&mode=password">' +
      (document.documentElement.lang === 'my' ? 'စကားဝှက်' : 'Password') +
      '</a><a href="/connect/" class="company">' +
      esc(this.model?.business?.brand || 'EV GO') +
      ' ↗</a><button type="button" data-act="logout">' +
      (document.documentElement.lang === 'my' ? 'ထွက်ရန်' : 'Sign out') +
      '</button></div></div>'
    )
  },
  async fetch(init, since = '') {
    const headers = { ...init.headers, 'X-EVGO-Sync': '1' }
    if (this.role === 'office' && typeof Reports !== 'undefined' && Reports.paged)
      headers['X-EVGO-Pages'] = '1'
    const base = this.ticket,
      previous = this.model
    if (base) headers['X-EVGO-Base'] = base
    if (this.me) headers['X-EVGO-Account'] = String(this.me.id)
    const response = await fetch(this.url() + since, {
      ...init,
      headers,
      signal: AbortSignal.timeout(init.body?.length > 100000 ? 90000 : 12000),
    })
    if (response.status === 401) {
      this.account()
      return
    }
    if (response.status === 204) return
    const item = await response.json()
    if (!response.ok) throw Object.assign(Error(item.error), { status: response.status })
    if (item.patch) {
      const { set, lists, drop } = item.patch
      if (!previous || item.patch.base !== base) throw Error('Refresh required')
      item.model = { ...previous, ...set }
      for (const k of drop) delete item.model[k]
      for (const [key, { order, changed }] of Object.entries(lists)) {
        const rows = new Map(previous[key].map((row) => [row.id, row]))
        for (const row of changed) rows.set(row.id, row)
        item.model[key] = order ? order.map((id) => rows.get(id)) : [...rows.values()]
        if (item.model[key].includes(undefined)) throw Error('Refresh required')
      }
      item.same = !drop.length && !Object.keys(lists).length && !Object.keys(set).length
    }
    return item
  },
  apply(item, initial = false, local = false) {
    if (item?.inboxOnly) return Inbox.update(item.inbox, true)
    if (!item || item.revision < this.revision) return
    if (this.me && item.me.id !== this.me.id) return location.reload()
    Inbox.update(item.inbox, initial || local)
    if (this.role === 'office') Safety.alerts(item.model.issues)
    // A stale modal must not retain passenger details or an active GPS view after reassignment.
    const changedAccess =
      this.model &&
      !local &&
      (this.role === 'office'
        ? JSON.stringify(item.model.roles) !== JSON.stringify(this.model.roles)
        : this.role === 'driver'
          ? item.model.driver.documentHold !== this.model.driver.documentHold ||
            this.model.trips.some(
              (d) =>
                ['Scheduled', 'Active'].includes(d.status) &&
                !item.model.trips.some((x) => x.id === d.id && x.status !== 'Cancelled'),
            )
          : this.model.bookings.some((b) => {
              const next = item.model.bookings.find((x) => x.id === b.id)
              return (
                !next ||
                next.ticketNo !== b.ticketNo ||
                next.status !== b.status ||
                this.model.trips.find((x) => x.id === b.trip)?.onHold !==
                  item.model.trips.find((x) => x.id === b.trip)?.onHold
              )
            }))
    if (changedAccess) {
      // The inbox has already received this account's refreshed notifications.
      document.querySelector('dialog[open]:not(.inbox-panel)')?.close()
    } else if (!initial && !local && this.defer?.()) {
      this.status('Update pending', true)
      return
    }
    const expired = this.now() >= this.nextExpiry
    this.clockOffset = item.serverTime - Date.now()
    this.nextExpiry = Infinity
    if (this.role !== 'driver')
      for (const trip of item.model.trips) {
        const start = Schedule.start(trip)
        if (trip.status === 'Scheduled' && start > item.serverTime)
          this.nextExpiry = Math.min(this.nextExpiry, start)
      }
    this.me = item.me
    this.user = item.me.subject || item.me.id
    // A report or file can change without changing the compact Office snapshot.
    const officeUpdate = this.role === 'office' && item.revision !== this.revision
    const changed =
      (officeUpdate && ['#reports', '#people'].includes(location.hash)) ||
      initial ||
      local ||
      expired ||
      (item.patch ? !item.same : JSON.stringify(this.model) !== JSON.stringify(item.model))
    this.ticket = item.ticket
    this.revision = item.revision
    this.guestOrigin = item.guestOrigin || location.origin
    this.model = item.model
    if (changed) {
      document.title = (item.model.business?.brand || 'EV GO') + ' · ' + this.role
      this.receive(item.model, initial, local, item.result)
      FileUI.refresh()
      Inbox.paint()
      if (initial) Inbox.init(item.pushKey)
    } else if (officeUpdate) FileUI.refresh()
    this.status('Connected')
  },
  async refresh(initial = false) {
    if (this.busy) return
    const mark = this.revision
    try {
      const data = await this.fetch(
        {},
        initial || this.now() >= this.nextExpiry ? '' : '&since=' + mark + '&inbox=' + Inbox.version,
      )
      if (!this.busy && mark === this.revision) {
        if (data) this.apply(data, initial)
        else this.status('Connected')
        this.misses = 0
        this.quiet = data ? 0 : Math.min((this.quiet || 0) + 1, 20)
      }
    } catch (e) {
      this.ticket = null
      this.misses = Math.min((this.misses || 0) + 1, 4)
      this.status('Reconnecting…', true)
      if (!this.revision)
        document.querySelector('#app').innerHTML =
          '<div class="syncerror">EV GO · Connection unavailable. Retrying… <a href="/connect/">All apps</a></div>'
      console.error(e)
    }
  },
  async start(user, receive, defer) {
    this.user = user
    this.receive = receive
    this.defer = defer
    await this.refresh(true)
    // Let inactive tabs sleep. GPS has its own independent update interval.
    let polling = false,
      timer
    const schedule = () => {
      clearTimeout(timer)
      if (document.hidden) return
      const active = this.model?.trips?.some((d) => d.status === 'Active')
      const delay = this.misses
        ? Math.min(30000, 2000 * 2 ** this.misses)
        : active
          ? 3000
          : this.quiet >= 10
            ? 7000
            : 3500
      timer = setTimeout(poll, delay + Math.random() * 350)
    }
    const poll = async () => {
      clearTimeout(timer)
      if (document.hidden || polling) return
      if (this.busy) return schedule()
      polling = true
      try {
        await this.refresh(!this.revision)
      } finally {
        polling = false
        schedule()
      }
    }
    schedule()
    window.addEventListener('online', poll)
    window.addEventListener('focus', poll)
    document.addEventListener('visibilitychange', poll)
  },
  async send(action, payload = {}, success, onError) {
    if (this.busy) return
    this.busy = true
    this.status('Saving…')
    document.body.classList.add('syncbusy')
    try {
      const protectedAction = [
        'saveCar',
        'assignCar',
        'archiveCar',
        'restoreCar',
        'addDriver',
        'editDriver',
        'archiveDriver',
        'restoreDriver',
        'updateDriver',
        'approve',
        'rejectDriver',
        'reupload',
        'ban',
        'suspend',
        'sos',
        'ackSOS',
        'resolve',
        'book',
        'saveBooking',
        'accept',
        'publish',
        'reassign',
        'rejectBook',
        'cancelYes',
        'cancelTripYes',
        'rejectSlip',
        'submit',
        'transfer',
        'send',
        'verify',
        'lock',
        'saveCash',
        'saveRefund',
        'noShowFee',
        'reconcileNoShow',
        'absentYes',
        'request',
        'payOutPaid',
        'settleYes',
        'closeDay',
        'postExpense',
        'voidExpense',
        'saveExpenseCategory',
      ].includes(action)
      const requestId = protectedAction
        ? Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(16).padStart(8, '0')).join(
            '',
          )
        : undefined
      const init = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision: this.revision, action, payload, requestId }),
      }
      // An interrupted response may already have committed. Replay exactly the same command once.
      let data
      try {
        data = await this.fetch(init)
      } catch (e) {
        if (!requestId || e.status) throw e
        data = await this.fetch(init)
      }
      this.apply(data, false, true)
      if (data) success?.(data.result)
    } catch (e) {
      console.error(e)
      if (!onError) document.querySelector('dialog[open]')?.close()
      try {
        this.apply(await this.fetch({}), false, true)
        if (
          this.role === 'passenger' &&
          view === 'review' &&
          D.seats.some((id) => occupied(D, D.car).has(id))
        )
          go('seats', true)
      } catch {
        this.status('Offline', true)
      }
      if (this.role === 'office') render()
      ;(onError || toast)(e.status ? e.message : 'Could not confirm save. Check your connection and refresh.')
    } finally {
      this.busy = false
      document.body.classList.remove('syncbusy')
    }
  },
}
document.addEventListener(
  'click',
  (e) => {
    if (live.busy) {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  },
  true,
)
function seatRows(rows, draw) {
  return rows
    .slice(1)
    .map(
      (n, i) =>
        '<div class="seatrow">' +
        Array.from({ length: n }, (_, j) => draw(String.fromCharCode(66 + i) + (j + 1))).join('') +
        '</div>',
    )
    .join('')
}

function trackingLink(token) {
  return live.guestOrigin + '/track/#' + token
}
function shareTracking(url) {
  if (navigator.share)
    return navigator.share({ title: 'EV GO · Live tracking', url }).catch((e) => {
      if (e.name !== 'AbortError') copyTracking(url)
    })
  return copyTracking(url)
}
async function copyTracking(url) {
  try {
    await navigator.clipboard.writeText(url)
    toast(t('Tracking link copied', 'လင့်ခ် ကူးပြီးပါပြီ'))
  } catch {
    window.prompt(t('Copy tracking link', 'လင့်ခ်ကူးရန်'), url)
  }
}

window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload()
})

// Small lists render instantly. Larger directories use server-side filters and
// bounded pages. Responses from another revision or a previous search are ignored.
const Directory = (() => {
  let key = '',
    offset = 0,
    items,
    more,
    waiting = false,
    error = false,
    timer,
    generation = 0
  function page(kind, rows, renderRows, { q = '', status = '', count = rows.length } = {}) {
    const next = JSON.stringify([live.revision, kind, q, status])
    if (next !== key) {
      key = next
      offset = 0
      items = null
      waiting = error = false
      clearTimeout(timer)
      generation++
    }
    if (count <= 20 && !q && !status) return renderRows(rows)
    if (!items && !waiting && !error) {
      waiting = true
      const current = ++generation
      timer = setTimeout(
        async () => {
          try {
            const params = new URLSearchParams({ role: live.role, kind, offset, q, status })
            const res = await fetch('/api/directory?' + params, {
              headers: { 'X-EVGO-Account': String(live.me.id) },
              signal: AbortSignal.timeout(12000),
            })
            if (res.status === 401) return live.account()
            if (!res.ok) throw Error('Directory unavailable')
            const data = await res.json()
            if (generation !== current) return
            if (data.revision !== live.revision) {
              await live.refresh()
              throw Error('List changed')
            }
            const byId = new Map(rows.map((r) => [r.id, r]))
            items = kind === 'activity' ? data.items : data.items.map((id) => byId.get(id)).filter(Boolean)
            more = data.more
          } catch {
            if (current === generation) error = true
          } finally {
            if (current === generation) {
              waiting = false
              const root = document.getElementById('pagedRows')
              if (root && root.dataset.kind === kind) root.innerHTML = content()
            }
          }
        },
        q ? 240 : 0,
      )
    }
    function content() {
      if (error) return btn('dirRetry', t('Retry', 'ပြန်စမ်းရန်'), 'btn secondary')
      if (!items && (q || status || offset)) return '<div class="center pad" role="status">…</div>'
      const list = items || rows.slice(0, 20)
      const after = items ? more : count > 20
      return (
        renderRows(list) +
        (offset || after
          ? '<div class="row center pad">' +
            (offset ? btn('dirPrev', t('Previous', 'ရှေ့စာမျက်နှာ'), 'btn secondary') : '') +
            '<small>' +
            (offset + 1) +
            '–' +
            (offset + list.length) +
            '</small>' +
            (after ? btn('dirNext', t('Next', 'နောက်စာမျက်နှာ'), 'btn secondary') : '') +
            '</div>'
          : '')
      )
    }
    return '<div id="pagedRows" data-kind="' + kind + '">' + content() + '</div>'
  }
  function change(a) {
    clearTimeout(timer)
    generation++
    items = null
    waiting = error = false
    offset = Math.max(0, offset + (a === 'dirNext' ? 20 : a === 'dirPrev' ? -20 : 0))
    render()
  }
  return { page, change }
})()
