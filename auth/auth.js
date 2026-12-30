const q = new URLSearchParams(location.search)
const role = ['passenger', 'driver', 'office'].includes(q.get('role')) ? q.get('role') : 'passenger'
const $ = (s) => document.querySelector(s),
  root = $('#root'),
  modal = $('#modal')
let my = localStorage.getItem('evgo.lang') === 'my',
  me,
  records
const t = (en, mm) => (my ? mm : en)
const esc = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
icons.eye = '<path d="M2 12Q12 -4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/>'
icons['eye-off'] = icons.eye + '<path d="M3 3l18 18"/>'
const icon = (id, size = 18) =>
  '<svg width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  (icons[id] || '') +
  '</svg>'
const labels = {
  passenger: t('Passenger', 'ခရီးသည်'),
  driver: t('Driver', 'ယာဉ်မောင်း'),
  office: t('Office', 'ရုံး'),
}
const key = { passenger: 'ticket', driver: 'car-front', office: 'landmark' }
const route = (mode) => '/auth/?role=' + role + '&mode=' + mode
const home = () => '/' + role + '/' + (q.has('trip') ? '?trip=' + Number(q.get('trip')) : '')
const field = (k, label, type = 'text', auto = 'off', value = '', props = 'required') =>
  '<label>' +
  label +
  '<div class="' +
  (type === 'password' ? 'pw' : '') +
  '"><input name="' +
  k +
  '" type="' +
  type +
  '" autocomplete="' +
  auto +
  '" value="' +
  esc(value) +
  '" ' +
  props +
  (type === 'password' ? ' minlength="10" maxlength="128"' : '') +
  '>' +
  (type === 'password'
    ? '<button type="button" aria-label="Show password" data-eye>' + icon('eye') + '</button>'
    : '') +
  '</div></label>'
const pass = (k = 'password', label = t('Password', 'စကားဝှက်'), autofill = 'new-password') =>
  field(k, label, 'password', autofill)
const submit = (label) =>
  '<p class="error" role="alert"></p><button type="submit" class="primary">' +
  label +
  icon('arrow-right') +
  '</button>'
const phone = (v = '', props = '') => field('phone', t('Phone', 'ဖုန်းနံပါတ်'), 'tel', 'tel', v, props)
const email = (v = '') => field('email', t('Email', 'အီးမေးလ်'), 'email', 'email', v, '')
async function api(action, data) {
  const r = await fetch(
    '/api/auth/' + action + '?role=' + role,
    data
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }
      : { cache: 'no-store' },
  )
  const result = await r.json()
  if (!r.ok) throw Object.assign(Error(result.error), { status: r.status })
  return result
}
function bind(form, fn) {
  form.onsubmit = async (e) => {
    e.preventDefault()
    const button = form.querySelector('[type=submit]'),
      err = form.querySelector('.error')
    err.textContent = ''
    button.disabled = true
    try {
      await fn(Object.fromEntries(new FormData(form)))
    } catch (e) {
      err.textContent = e.message
      if (e.status === 401 && me) location.replace(route('login'))
    } finally {
      button.disabled = false
    }
  }
}
function shell(title, sub, content, footer) {
  document.title = 'EV GO · ' + title
  root.innerHTML =
    '<section class="shell"><div class="art"><span>' +
    icon('map-pin') +
    ' Yangon &nbsp; → &nbsp; Mandalay</span></div><div class="content"><span class="badge">' +
    icon(key[role], 16) +
    labels[role] +
    '</span><h1>' +
    title +
    '</h1><p>' +
    sub +
    '</p><form>' +
    content +
    '</form><div class="row alt">' +
    footer +
    '</div></div></section>'
}
const change = () => t('Change password', 'စကားဝှက်ပြောင်းရန်')
const logout = '<button type="button" data-out>' + t('Sign out', 'ထွက်ရန်') + '</button>'
function security() {
  shell(
    change(),
    me.temporary
      ? t('Set a new password before continuing.', 'အကောင့်ဆက်သုံးရန် စကားဝှက်အသစ် သတ်မှတ်ပါ။')
      : esc(me.email || me.phone),
    pass('current', t('Current password', 'လက်ရှိစကားဝှက်'), 'current-password') +
      pass('password', t('New password · 10+ characters', 'စကားဝှက်အသစ် · ၁၀ လုံးအနည်းဆုံး')) +
      pass('confirm', t('Confirm new password', 'စကားဝှက်အသစ် ထပ်ထည့်ပါ')) +
      submit(change()),
    (me.temporary ? '' : '<a href="' + home() + '">' + t('Back', 'နောက်သို့') + '</a>') + logout,
  )
  bind($('form'), async (data) => {
    if (data.password !== data.confirm) throw Error(t('The passwords do not match.', 'စကားဝှက် မတူပါ။'))
    await api('password', data)
    location.replace(home())
  })
}
function login() {
  const join = q.get('mode') === 'signup' && role !== 'office'
  const title = join ? t('Create account', 'အကောင့်အသစ်ဖွင့်ရန်') : t('Welcome back', 'ပြန်လည်ကြိုဆိုပါတယ်')
  shell(
    title,
    join
      ? role === 'driver'
        ? t(
            'Office approval and a vehicle are required before taking trips.',
            'ခရီးစဉ်အတွက် ရုံးအတည်ပြုချက်နှင့် ကားလိုပါသည်။',
          )
        : t(
            'Add a phone or email. A phone is required for bookings.',
            'ဖုန်း သို့မဟုတ် အီးမေးလ်ထည့်ပါ။ လက်မှတ်ဝယ်ရန် ဖုန်းနံပါတ်လိုပါသည်။',
          )
      : t('Sign in with your phone or email.', 'ဖုန်းနံပါတ် သို့မဟုတ် အီးမေးလ်ဖြင့် ဝင်ပါ။'),
    (join
      ? field('name', t('Full name', 'အမည်'), 'text', 'name') +
        phone('', role === 'driver' ? 'required' : '') +
        email() +
        pass('password', t('Password · 10+ characters', 'စကားဝှက် · ၁၀ လုံးအနည်းဆုံး')) +
        '<label class="verify"><input type="checkbox" name="agree" required>' +
        t('I agree to the EV GO rules.', 'EV GO စည်းမျဉ်းများကို သဘောတူပါသည်။') +
        '</label>'
      : field('login', t('Phone or email', 'ဖုန်း သို့မဟုတ် အီးမေးလ်'), 'text', 'username') +
        pass('password', t('Password', 'စကားဝှက်'), 'current-password')) +
      submit(join ? title : t('Sign in', 'ဝင်မည်')),
    '<a href="/connect/">' +
      t('All apps', 'အက်ပ်များ') +
      '</a>' +
      (role === 'office'
        ? ''
        : '<a href="' +
          route(join ? 'login' : 'signup') +
          '">' +
          (join ? t('Sign in', 'ဝင်မည်') : t('Create account', 'အကောင့်ဖွင့်ရန်')) +
          '</a>'),
  )
  if (join)
    root
      .querySelector('.alt')
      .insertAdjacentHTML(
        'beforeend',
        '<button data-terms type="button">' + t('Read rules', 'စည်းမျဉ်းများ') + '</button>',
      )
  if (!join)
    root
      .querySelector('.content')
      .insertAdjacentHTML(
        'beforeend',
        '<button type="button" data-recovery style="margin-top:18px">' +
          t('Forgot your password? Contact the office for a reset.', 'စကားဝှက်မေ့လျှင် ရုံးကို ဆက်သွယ်ပါ။') +
          '</button>',
      )
  bind($('form'), async (data) => {
    const result = await api(join ? 'signup' : 'login', { ...data, agree: !!data.agree })
    location.replace(result.temporary ? route('password') : home())
  })
}
function directory() {
  const driver = Number(q.get('driver')) || 0
  document.title = 'EV GO · Accounts'
  root.innerHTML =
    '<div class="row"><a href="/office/' + (driver ? '?driver=' + driver + '#drivers' : '#staff') + '">← ' +
    (driver ? t('Driver details', 'ယာဉ်မောင်းအချက်အလက်') : t('Staff & roles', 'ဝန်ထမ်းနှင့် ရာထူး')) +
    '</a>' +
    logout +
    '</div><h1>' +
    t('User accounts', 'အသုံးပြုသူများ') +
    '</h1><p>' +
    t(
      'Create a login for an existing driver or staff member. Temporary passwords must be changed at sign-in.',
      'ယာဉ်မောင်း၊ ဝန်ထမ်းအတွက် အကောင့်ဖွင့်နိုင်ပါသည်။ ပထမဆုံးဝင်ချိန်တွင် ယာယီစကားဝှက် ပြောင်းရပါမည်။',
    ) +
    '</p><div class="tools"><input id="find" placeholder="' +
    t('Search name, email or phone', 'အမည်၊ အီးမေးလ်၊ ဖုန်းရှာရန်') +
    '"><select id="kind"><option value="">' +
    t('All accounts', 'အားလုံး') +
    '</option>' +
    Object.entries(labels)
      .map(([k, v]) => '<option value="' + k + '">' + v + '</option>')
      .join('') +
    '</select></div><div id="list"></div>'
  if (driver) $('.tools').setAttribute('hidden', '')
  function draw() {
    const filter = (u) =>
      (!driver || (u.kind === 'driver' && u.subject === driver)) &&
      (!$('#kind').value || u.kind === $('#kind').value) &&
      [u.name, u.phone, u.email].join(' ').toLowerCase().includes($('#find').value.trim().toLowerCase())
    const button = (op, i, label) =>
      '<button data-op="' + op + '" data-i="' + i + '" class="outline">' + label + '</button>'
    function group(k, label) {
      const items = records[k]
        .map((u, i) =>
          !filter(u)
            ? ''
            : '<div class="row"><div class="person"><b>' +
              esc(u.name) +
              '</b><small>' +
              esc([labels[u.kind], u.phone, u.email].filter(Boolean).join(' · ')) +
              '</small></div>' +
              (k === 'pending'
                ? button('activate', i, t('Create login', 'အကောင့်ဖွင့်ရန်'))
                : '<span class="badge">' +
                  (!u.enabled
                    ? t('Disabled', 'ပိတ်ထားသည်')
                    : u.temporary
                      ? t('Temporary', 'ယာယီ')
                      : t('Active', 'ဖွင့်ထားသည်')) +
                  '</span>' +
                  (u.id === me.id || (u.kind === 'office' && u.subject === 1)
                    ? ''
                    : '<div class="btns">' +
                      button('reset', i, t('Reset password', 'စကားဝှက်ပြန်ပေးရန်')) +
                      button('toggle', i, u.enabled ? t('Disable', 'ပိတ်ရန်') : t('Enable', 'ဖွင့်ရန်')) +
                      '</div>')) +
              '</div>',
        )
        .filter(Boolean)
      return items.length
        ? '<section class="section"><h2>' +
            label +
            ' · ' +
            items.length +
            '</h2>' +
            items.join('') +
            '</section>'
        : ''
    }
    $('#list').innerHTML =
      group('users', t('Accounts', 'အကောင့်များ')) +
        group('pending', t('Without login', 'အကောင့်မဖွင့်ရသေးသူများ')) || '<p>No matches</p>'
  }
  $('#find').oninput = $('#kind').onchange = draw
  draw()
}
function editAccount(op, i) {
  const activate = op === 'activate',
    toggle = op === 'toggle',
    u = records[activate ? 'pending' : 'users'][i]
  const title = activate
    ? t('Create login', 'အကောင့်ဖွင့်ရန်')
    : toggle
      ? u.enabled
        ? t('Disable account', 'အကောင့်ပိတ်ရန်')
        : t('Enable account', 'အကောင့်ဖွင့်ရန်')
      : t('Reset password', 'စကားဝှက်အသစ် သတ်မှတ်ရန်')
  modal.innerHTML =
    '<div class="row"><h2>' +
    title +
    '</h2><button type="button" data-close aria-label="Close">✕</button></div><p>' +
    esc(u.name) +
    ' · ' +
    labels[u.kind] +
    '</p><form>' +
    (activate ? phone(u.phone, u.kind === 'driver' ? 'readonly' : '') + email(u.email) : '') +
    (op === 'reset'
      ? '<label>' + t('Identity check', 'လူမှန်စစ်ဆေးနည်း') +
        '<select name="verification" required><option value="">—</option><option value="in-person">' +
        t('Verified in person', 'ကိုယ်တိုင်လာရောက်စစ်ဆေးပြီး') +
        '</option><option value="callback">' + t('Called registered phone and checked records', 'မှတ်ပုံတင်ဖုန်းသို့ ပြန်ခေါ်ပြီး မှတ်တမ်းစစ်ပြီး') +
        '</option></select></label>' : '') +
    (toggle
      ? ''
      : pass('password', t('Temporary password · 10+ characters · 24h', 'ယာယီစကားဝှက် · ၁၀ လုံးအနည်းဆုံး · ၂၄ နာရီ'))) +
    submit(title) +
    '</form>'
  modal.showModal()
  bind($('#modal form'), async (data) => {
    await api(op, {
      ...data,
      id: u.id,
      subject: u.subject,
      kind: u.kind,
      enabled: !u.enabled,
      revision: records.revision,
    })
    modal.close()
    records = await api('users')
    directory()
  })
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.hasAttribute('data-eye')) {
    const f = b.previousElementSibling
    f.type = f.type === 'password' ? 'text' : 'password'
    b.innerHTML = icon(f.type === 'password' ? 'eye' : 'eye-off')
    b.setAttribute('aria-label', f.type === 'password' ? 'Show password' : 'Hide password')
  }
  if (b.hasAttribute('data-recovery')) {
    let phone = ''
    try { phone = String((await api('terms')).support || '').replace(/[ ()-]/g, '') } catch {}
    modal.innerHTML = '<h2>' + t('Password recovery', 'စကားဝှက်ပြန်ယူရန်') + '</h2><p>' +
      t('Contact the office for an identity check. Change the temporary password within 24 hours. Never share your current password.',
        'ရုံးကို ဆက်သွယ်၍ လူမှန်ကြောင်း စစ်ဆေးပါ။ ယာယီစကားဝှက်ကို ၂၄ နာရီအတွင်း ပြောင်းပါ။ လက်ရှိစကားဝှက်ကို မည်သူ့ကိုမျှ မပေးပါနှင့်။') +
      '</p>' + (/^\+?\d{7,15}$/.test(phone) ? '<a href="tel:' + phone + '">' + phone + '</a>' :
        t('Please visit the office.', 'ရုံးသို့ လာရောက်ပါ။')) +
      '<button class="primary" data-close>' + t('Close','ပိတ်ရန်') + '</button>'
    if (!modal.open) modal.showModal()
  }
  if (b.hasAttribute('data-terms')) {
    const terms = await api('terms')
    modal.innerHTML =
      '<h2>' +
      t('Rules & refunds', 'စည်းမျဉ်းနှင့် ငွေပြန်အမ်းခြင်း') +
      '</h2><p style="white-space:pre-wrap;margin:18px 0">' +
      esc(terms.rules) +
      '<br><br>' +
      esc(terms.refunds) +
      '</p><button class="primary" data-close>' +
      t('Close', 'ပိတ်ရန်') +
      '</button>'
    modal.showModal()
  }
  if (b.hasAttribute('data-close')) modal.close()
  if (b.dataset.op) editAccount(b.dataset.op, +b.dataset.i)
  if (b.hasAttribute('data-out')) {
    await api('logout', {})
    location.replace(route('login'))
  }
})
async function main() {
  document.documentElement.lang = my ? 'my' : 'en'
  $('#lang').textContent = t('မြန်မာ', 'English')
  $('#lang').onclick = () => {
    localStorage.setItem('evgo.lang', my ? 'en' : 'my')
    location.reload()
  }
  if (location.pathname.startsWith('/connect')) {
    document.title = 'EV GO · ' + t('All apps', 'အက်ပ်များ')
    root.innerHTML =
      '<h1>' +
      t('Choose your app', 'အက်ပ် ရွေးချယ်ပါ') +
      '</h1><div class="apps">' +
      Object.keys(labels)
        .map(
          (k, i) =>
            '<a class="appcard" href="/' +
            k +
            '/"><img src="/passenger/assets/' +
            ['journey', 'Mandalay', 'Yangon'][i] +
            '.png" alt=""><div class="row"><div><h2>' +
            labels[k] +
            '</h2><small>' +
            [
              t('Book and track your ride', 'လက်မှတ်ဝယ်ရန်'),
              t('Manage your trips', 'ခရီးစဉ် စီမံရန်'),
              t('Bookings and operations', 'ရုံးလုပ်ငန်းများ'),
            ][i] +
            '</small></div>' +
            icon('arrow-right', 22) +
            '</div></a>',
        )
        .join('') +
      '</div>'
    return
  }
  try {
    me = await api('me')
  } catch (e) {
    if (e.status === 401) return login()
    throw e
  }
  if (me.temporary || q.get('mode') === 'password') return security()
  if (q.get('mode') === 'users' && role === 'office') {
    records = await api('users')
    return directory()
  }
  location.replace(home())
}
main().catch((e) => {
  root.innerHTML = '<p class="error">' + esc(e.message) + '</p><a href="/connect/">All apps</a>'
})
