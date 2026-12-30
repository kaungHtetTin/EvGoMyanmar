// Shared by the three authenticated apps. File bytes are requested only on preview.
const FileUI = (() => {
  const titles = {
    licence: ['Driving licence', 'ယာဉ်မောင်းလိုင်စင်'],
    nrc: ['NRC · Front', 'မှတ်ပုံတင် အရှေ့'],
    nrcBack: ['NRC · Back', 'မှတ်ပုံတင် အနောက်'],
    driverPhoto: ['Driver photo', 'ယာဉ်မောင်းဓာတ်ပုံ'],
    passengerPhoto: ['Profile photo', 'အကောင့်ဓာတ်ပုံ'],
    vehicle: ['Vehicle photo', 'ကားဓာတ်ပုံ'],
    voucher: ['Expense voucher', 'အသုံးစရိတ်ပြေစာ'],
    payment: ['Payment screenshot', 'ငွေလွှဲပြေစာ'],
  }
  const states = {
    Pending: 'စစ်ဆေးဆဲ',
    Verified: 'အတည်ပြုပြီး',
    'Re-upload': 'ပြန်တင်ရန်',
    Rejected: 'ငြင်းပယ်သည်',
    Missing: 'မတင်ရသေးပါ',
  }
  const identity = ['licence', 'nrc', 'nrcBack']
  const driverSlots = ['driverPhoto', ...identity]
  const panel = document.createElement('dialog')
  panel.className = 'file-panel'
  panel.setAttribute('aria-labelledby', 'file-title')
  document.body.append(panel)
  const q = (s) => panel.querySelector(s)
  const office = () => live.role === 'office'
  const records = () => live.model.files || []
  const find = (category, owner) => records().find((f) => f.category === category && f.owner === owner)
  const label = (k) => t(...titles[k])
  const status = (k) => '<span class="file-status" data-state="' + k + '">' + t(k, states[k]) + '</span>'
  const button = (text, scope = 'all') =>
    '<button type="button" class="file-entry" data-files="' +
    scope +
    '">' +
    ic(icons['file-check'] ? 'file-check' : 'user-round', 17) +
    text +
    ' <span>↗</span></button>'
  function bar() {
    const n =
      live.model.pendingFiles ??
      records().filter((f) =>
        office() ? f.status === 'Pending' : ['Rejected', 'Re-upload'].includes(f.status),
      ).length
    return (
      '<button type="button" data-files="all">' + t('Files', 'ဖိုင်များ') + (n ? ' · ' + n : '') + '</button>'
    )
  }
  let scope, selected, filter, query, draft
  function describe(f) {
    const m = live.model
    if (f.category === 'voucher') return 'EXP-' + String(f.owner).padStart(6, '0')
    if (f.category === 'payment') {
      const s = m.slips.find((x) => x.id === f.owner)
      return s
        ? 'PAY-' +
            s.id +
            ' · BK-' +
            s.booking +
            ' · ' +
            s.method +
            ' · ' +
            s.amount.toLocaleString('en-US') +
            ' MMK'
        : 'PAY-' + f.owner
    }
    if (!office()) return ''
    if (f.category === 'vehicle') {
      const car = m.cars.find((x) => x.id === f.owner)
      return car ? [car.plate, car.model].join(' · ') : '#' + f.owner
    }
    if (f.category === 'passengerPhoto') return f.label
    const d = m.drivers.find((x) => x.id === f.owner)
    return d ? [d.name, d.phone].join(' · ') : '#' + f.owner
  }
  function slots() {
    const [group, id] = scope.split(':')
    function slot(category, owner) {
      return (
        find(category, owner) || {
          category,
          owner,
          status: 'Missing',
          editable: !office() || can(category === 'vehicle' ? 'car' : 'driver'),
        }
      )
    }
    if (group === 'driver') return driverSlots.map((k) => slot(k, +id))
    if (group === 'vehicle') return [slot('vehicle', +id)]
    if (office()) return records()
    if (live.role === 'passenger')
      return [slot('passengerPhoto', live.me.id), ...records().filter((f) => f.category === 'payment')]
    const d = live.model.driver
    return [
      ...driverSlots.map((k) => slot(k, d.id)),
      ...(d.status === 'Approved' && d.car ? [slot('vehicle', d.car)] : []),
    ]
  }
  const date = (f) =>
    new Date(f.created).toLocaleString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }) +
    ' · ' +
    Math.ceil(f.bytes / 1000) +
    ' KB'
  function heading(text, back = false) {
    return (
      '<header>' +
      (back ? '<button data-file-back type="button" aria-label="Back">←</button>' : '') +
      '<strong id="file-title">' +
      text +
      '</strong><button type="button" aria-label="Close" data-file-close>×</button></header>'
    )
  }
  let offset = 0,
    generation = 0,
    timer,
    queueItems = [],
    more = false
  const paged = () => office() && scope === 'all' && live.model.pendingFiles !== undefined
  async function queuePage(id) {
    try {
      const term = query.trim().toLowerCase()
      const categories = Object.keys(titles).filter(
        (k) => term && titles[k].some((v) => v.toLowerCase().includes(term)),
      )
      const params = new URLSearchParams({
        revision: live.revision,
        offset,
        status: filter,
        q: term,
        categories: categories.join(','),
      })
      const res = await fetch('/api/file-page?' + params, {
        headers: { 'X-EVGO-Account': String(live.me.id) },
        signal: AbortSignal.timeout(15000),
      })
      if (res.status === 401) return live.account()
      if (res.status === 409) await live.refresh()
      if (!res.ok) throw Error('Page unavailable')
      const data = await res.json()
      if (id !== generation || !q('.file-list')) return
      if (data.revision !== live.revision) return rows()
      if (offset && !data.items.length) {
        offset = 0
        return rows()
      }
      queueItems = data.items
      more = data.more
      renderRows()
    } catch {
      if (id === generation && q('.file-list'))
        q('.file-list').innerHTML = '<button data-file-page="0">' + t('Retry', 'ပြန်စမ်းရန်') + '</button>'
    }
  }
  function rows() {
    const id = ++generation
    clearTimeout(timer)
    if (!paged()) return renderRows()
    queueItems = []
    q('.file-list').innerHTML = '<p role="status">…</p>'
    timer = setTimeout(() => queuePage(id), query ? 180 : 0)
  }
  function renderRows() {
    q('.file-list').innerHTML =
      (paged() ? queueItems : slots())
        .map((f, i) => {
          const title = label(f.category),
            name = describe(f)
          if (
            !paged() &&
            ((filter && filter !== f.status) ||
              ![title, name, f.category, f.owner].join(' ').toLowerCase().includes(query.toLowerCase()))
          )
            return ''
          return (
            '<button type="button" data-slot="' +
            i +
            '" class="file-row"><span class="file-symbol">' +
            ic(icons['file-check'] ? 'file-check' : 'user-round', 19) +
            '</span><span><b>' +
            title +
            '</b>' +
            (name ? '<small>' + esc(name) + '</small>' : '') +
            (f.id ? '<small>' + date(f) + '</small>' : '') +
            (f.note ? '<small class="file-note">' + esc(f.note) + '</small>' : '') +
            '</span>' +
            status(f.status) +
            '<span>›</span></button>'
          )
        })
        .join('') || '<p>' + t('No files here yet.', 'ဖိုင် မရှိသေးပါ။') + '</p>'
    if (paged() && (offset || more)) {
      q('.file-list').insertAdjacentHTML(
        'beforeend',
        '<div class="file-pager">' +
          (offset
            ? '<button type="button" data-file-page="-1">' + t('Previous', 'ရှေ့စာမျက်နှာ') + '</button>'
            : '') +
          '<small>' +
          (offset + 1) +
          '–' +
          (offset + queueItems.length) +
          '</small>' +
          (more ? '<button type="button" data-file-page="1">' + t('Next', 'နောက်စာမျက်နှာ') + '</button>' : '') +
          '</div>',
      )
    }
  }
  function list() {
    selected = null
    draft = null
    const queue = office() && scope === 'all'
    panel.innerHTML =
      heading(queue ? t('File review', 'ဖိုင်စစ်ဆေးရန်') : t('Documents & photos', 'စာရွက်စာတမ်းနှင့် ဓာတ်ပုံများ')) +
      '<section>' +
      (queue
        ? '<div class="file-tools"><input id="file-search" aria-label="Search files" placeholder="' +
          t('Name, plate, booking…', 'အမည်၊ ကားနံပါတ်…') +
          '"><select aria-label="Status" id="file-filter"><option value="">' +
          t('All files', 'အားလုံး') +
          '</option>' +
          Object.keys(states)
            .slice(0, 4)
            .map((k) => '<option value="' + k + '">' + t(k, states[k]) + '</option>')
            .join('') +
          '</select></div>'
        : '<small>JPG · PNG · WebP &nbsp; / &nbsp; 3 MB ' + t('per image', 'တစ်ပုံလျှင်') + '</small>') +
      '<div class="file-list"></div></section>'
    if (queue) {
      const search = q('#file-search'),
        select = q('#file-filter')
      search.maxLength = 96
      search.value = query
      select.value = filter
      search.oninput = () => {
        offset = 0
        query = search.value
        rows()
      }
      select.onchange = () => {
        offset = 0
        filter = select.value
        rows()
      }
    }
    rows()
    panel.scrollTop = 0
  }
  function show(group = 'all') {
    offset = 0
    scope = group
    filter = query = ''
    list()
    if (!panel.open) panel.showModal()
  }
  function details(f) {
    selected = f
    draft = null
    const payment = f.category === 'payment'
    const review = office() && f.editable && f.id && !payment
    const editable = f.editable && !payment && !(identity.includes(f.category) && f.status === 'Verified')
    panel.innerHTML =
      heading(label(f.category), true) +
      '<section><div class="file-meta"><b>' +
      esc(describe(f)) +
      '</b>' +
      status(f.status) +
      '</div>' +
      (f.id
        ? '<small>' +
          date(f) +
          '</small><a class="file-image" href="' +
          f.url +
          '" target="_blank" rel="noopener"><img src="' +
          f.url +
          '" alt="' +
          label(f.category) +
          '"><span>' +
          t('Full size', 'အကျယ်ကြည့်ရန်') +
          ' ↗</span></a>'
        : '') +
      (f.note ? '<p class="file-note">' + esc(f.note) + '</p>' : '') +
      (payment && office()
        ? '<a class="file-primary" href="/office/?slip=' +
          f.owner +
          '#payments">' +
          t('Open in Payments', 'ငွေလက်ခံစာရင်းတွင်ကြည့်ရန်') +
          ' →</a>'
        : '') +
      (review
        ? '<label>' +
          t('Review note', 'မှတ်ချက်') +
          '<textarea maxlength="300" rows="2" id="file-reason" placeholder="' +
          t('Reason required for rejection or re-upload', 'ငြင်းပါက သို့မဟုတ် ပြန်တင်ခိုင်းပါက အကြောင်းပြချက်ရေးပါ') +
          '"></textarea></label><div class="file-actions"><button data-decision="Rejected">' +
          t('Reject', 'ငြင်းရန်') +
          '</button><button data-decision="Re-upload">' +
          t('Request re-upload', 'ပြန်တင်ခိုင်းရန်') +
          '</button><button class="file-primary" data-decision="Verified">' +
          t('Verify', 'အတည်ပြုရန်') +
          '</button></div>'
        : '') +
      (editable
        ? '<label class="file-select">' +
          t(f.id ? 'Replace photo' : 'Choose photo', f.id ? 'ဓာတ်ပုံအသစ်ရွေးရန်' : 'ဓာတ်ပုံရွေးရန်') +
          ' · JPG, PNG, WebP · 3 MB<input type="file" id="file-picker" accept="image/jpeg,image/png,image/webp"></label><div id="file-ready"></div>'
        : '') +
      '<div role="alert" class="file-error"></div></section>'
    panel.scrollTop = 0
  }
  function error(message) {
    const el = q('.file-error')
    if (el) {
      el.textContent = message
      el.scrollIntoView({ block: 'nearest' })
    }
  }
  panel.onchange = (e) => {
    if (e.target.id !== 'file-picker') return
    const input = e.target,
      file = input.files[0]
    draft = null
    q('#file-ready').innerHTML = ''
    q('.file-error').textContent = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 3000000 || !file.size) {
      input.value = ''
      return error('JPG, PNG, WebP · 3 MB max')
    }
    const reader = new FileReader()
    reader.onerror = () => error(t('Cannot read photo.', 'ဓာတ်ပုံဖွင့်မရပါ။'))
    reader.onload = () => {
      if (!input.isConnected || input.files[0] !== file) return
      draft = reader.result
      q('#file-ready').innerHTML =
        '<img alt="Preview" src="' +
        draft +
        '"><button class="file-primary" data-file-upload>' +
        t('Upload for review', 'စစ်ဆေးရန်တင်မည်') +
        '</button>'
      q('[data-file-upload]').scrollIntoView({ block: 'nearest' })
    }
    reader.readAsDataURL(file)
  }
  panel.onclick = (e) => {
    const b = e.target.closest('button')
    if (e.target === panel || b?.hasAttribute('data-file-close')) return panel.close()
    if (!b || live.busy) return
    if (b.hasAttribute('data-file-back')) return list()
    if (b.hasAttribute('data-file-page')) {
      offset = Math.max(0, offset + 20 * Number(b.dataset.filePage))
      panel.scrollTop = 0
      return rows()
    }
    if (b.hasAttribute('data-slot')) return details((paged() ? queueItems : slots())[+b.dataset.slot])
    const status = b.dataset.decision
    if (status) {
      const note = q('#file-reason').value.trim()
      if (status !== 'Verified' && !note) return error(t('Please enter a reason.', 'အကြောင်းပြချက် ထည့်ပါ။'))
      live.send('reviewFile', { id: selected.id, status, note }, list, error)
    } else if (b.hasAttribute('data-file-upload') && draft) {
      const { category, owner } = selected
      live.send('uploadFile', { category, owner, image: draft }, list, error)
    }
  }
  panel.onclose = () => {
    generation++
    clearTimeout(timer)
    queueItems = []
    draft = selected = null
    panel.replaceChildren()
  }
  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-files]')
    if (button) show(button.dataset.files)
  })
  return {
    bar,
    button,
    find,
    show,
    refresh() {
      if (!panel.open) return
      if (!selected) return rows()
      if (paged()) return list()
      const current = slots().find((f) => f.category === selected.category && f.owner === selected.owner)
      if (
        !current ||
        current.id !== selected.id ||
        current.status !== selected.status ||
        current.editable !== selected.editable
      )
        list()
    },
  }
})()
