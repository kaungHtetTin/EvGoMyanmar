// Settings edits are isolated in a dialog. Live polling resumes when it closes.
const OfficeConfig = (() => {
  let tab = 'general',
    editor
  const labels = () => ({
    general: t('General', 'အထွေထွေ'),
    cities: t('Cities & areas', 'မြို့နှင့် နယ်မြေ'),
    routes: t('Routes & fares', 'လမ်းကြောင်းနှင့် ဈေးနှုန်း'),
    defaults: t('Business & parcels', 'လုပ်ငန်းနှင့် ပါဆယ်'),
  })
  function navigation() {
    return (
      '<div class="tabs configTabs">' +
      Object.entries(labels())
        .map(([key, name]) => btn('configTab:' + key, name, key === tab ? 'on' : ''))
        .join('') +
      '</div>'
    )
  }
  const editable = () => can('manageSettings') && can('settings')
  const controls = (i) => (editable() ? link('configEdit:' + i, t('Edit', 'ပြင်ရန်')) : '')
  const state = (active) => tag(active ? t('Open', 'ဖွင့်ထား') : t('Paused', 'ခေတ္တပိတ်'), active ? '' : 'wait')
  function content() {
    const cfg = S.business
    if (tab === 'general') return ''
    if (tab === 'defaults')
      return panel(
        labels().defaults,
        '<div class="pad even">' +
          card(
            '<h3>' +
              esc(cfg.brand) +
              '</h3>' +
              esc(cfg.address || '—') +
              line(t('Support', 'အကူအညီ'), esc(S.support || '—')) +
              line(t('Emergency', 'အရေးပေါ်'), esc(S.emergency || '—')) +
              link('configTab:general', t('Edit contacts in General', 'အထွေထွေတွင် ဖုန်းနံပါတ်ပြင်ရန်')),
          ) +
          card(
            line(t('Default seat', 'ပုံမှန်ခုံစျေး'), money(cfg.seat)) +
              line(t('Trip duration', 'ခရီးကြာချိန်'), cfg.duration + ' min') +
              line(t('Per parcel', 'တစ်ထုပ်လျှင်'), money(cfg.parcel)) +
              line(t('Parcel limit', 'ပါဆယ်အရေအတွက်'), cfg.limit),
          ) +
          '</div>',
        controls(0),
      )
    const cities = tab === 'cities'
    const headers = cities
      ? t(['City', 'Pickup', 'Drop-off', 'Radius', 'Status', ''], ['မြို့', 'ကြို', 'ပို့', 'အချင်းဝက်', 'အခြေအနေ', ''])
      : t(
          ['Route', 'Seat · MMK', 'Minutes', 'Parcel · MMK', 'Limit', 'Status', ''],
          ['လမ်းကြောင်း', 'ခုံစျေး', 'မိနစ်', 'ပါဆယ်ခ', 'အများဆုံး', 'အခြေအနေ', ''],
        )
    const rows = cfg[tab].map((x, i) => {
      if (cities)
        return [
          sub(esc(x.name), x.lat == null ? '' : x.lat + ', ' + x.lng),
          esc(x.pickup || '—'),
          esc(x.drop || '—'),
          x.radius ? x.radius + ' km' : '—',
          state(x.active),
          controls(i),
        ]
      const show = (k) => (x[k] === null ? '<span class="muted">' + fmt(cfg[k]) + ' *</span>' : fmt(x[k]))
      return [
        path(x),
        show('seat'),
        show('duration'),
        show('parcel'),
        show('limit'),
        state(!!Business.route(cfg, x)),
        controls(i),
      ]
    })
    return panel(
      labels()[tab] + ' <span class="num">' + rows.length + '</span>',
      (!cities
        ? '<small class="pad">' +
          t(
            '* Business default. Each direction is configured separately.',
            '* ပုံမှန်နှုန်းထား။ အသွားနှင့် အပြန် သီးခြားသတ်မှတ်ပါ။',
          ) +
          '</small>'
        : '') + table(headers, rows, 'configTable'),
      editable()
        ? action('configEdit:-1', cities ? t('New city', 'မြို့ထည့်ရန်') : t('New route', 'လမ်းကြောင်းထည့်ရန်'))
        : '',
    )
  }
  function pricing(x) {
    const input = (key, label) =>
      field(
        'cfg' + key,
        label,
        x[key] ?? '',
        'type="number" min="0" step="1" placeholder="' + S.business[key] + '"',
      )
    return fields(
      input('seat', t('Default seat · MMK', 'ခုံစျေး · ကျပ်')),
      input('duration', t('Minutes', 'ခရီးကြာချိန် · မိနစ်')),
      input('parcel', t('Per parcel · MMK', 'တစ်ထုပ် · ကျပ်')),
      input('limit', t('Parcel limit · 0–20', 'ပါဆယ် · ၀ မှ ၂၀')),
    )
  }
  function edit(i) {
    editor = { i, base: JSON.stringify(S.business) }
    const cfg = S.business,
      x = cfg[tab]?.[i] || {}
    const options = cfg.cities.map((c) => [c.name, c.name])
    let body
    if (tab === 'defaults')
      body =
        field('cfgbrand', t('Business name', 'လုပ်ငန်းအမည်'), cfg.brand) +
        field('cfgaddress', t('Office address', 'ရုံးလိပ်စာ'), cfg.address) +
        pricing(cfg)
    if (tab === 'cities')
      body =
        field('cfgname', t('City name', 'မြို့အမည်'), x.name) +
        fields(
          field('cfgpickup', t('Pickup areas', 'ကြိုပေးမည့်နေရာများ'), x.pickup),
          field('cfgdrop', t('Drop-off areas', 'ပို့ပေးမည့်နေရာများ'), x.drop),
        ) +
        fields(
          field('cfglat', t('Latitude', 'လတ္တီတွဒ်'), x.lat ?? '', 'type="number" step="any"'),
          field('cfglng', t('Longitude', 'လောင်ဂျီတွဒ်'), x.lng ?? '', 'type="number" step="any"'),
        ) +
        field(
          'cfgradius',
          t('Service radius · km', 'ဝန်ဆောင်မှု အချင်းဝက် · km'),
          x.radius ?? 0,
          'type="number" step="any" min="0"',
        ) +
        info(
          t(
            '0 allows any location. A radius checks map pins only. Addresses can still be entered without a pin.',
            '၀ ဆိုလျှင် ကန့်သတ်ချက်မရှိပါ။ မြေပုံ pin ကိုသာ စစ်ပါမည်။ လိပ်စာသာ ထည့်နိုင်သည်။',
          ),
        )
    if (tab === 'routes')
      body =
        fields(
          select('cfgfrom', t('From', 'ထွက်ခွာရာ'), options, x.from),
          select('cfgto', t('To', 'သွားမည့်နေရာ'), options, x.to ?? options[1]?.[0]),
        ) +
        pricing(x) +
        info(
          t(
            'Leave blank to inherit business defaults. Seat prices apply to new trips. Parcel fees apply to new bookings. Set limit to 0 to turn parcels off.',
            'ကွက်လပ်ထားလျှင် ပုံမှန်နှုန်းထား သုံးမည်။ ခုံစျေးသည် ခရီးစဉ်အသစ်၊ ပါဆယ်ခသည် လက်မှတ်အသစ်အတွက် ဖြစ်သည်။ အရေအတွက် ၀ ဖြင့် ပိတ်နိုင်သည်။',
          ),
        )
    if (tab !== 'defaults')
      body += box('cfgactive', t('Open for new bookings', 'အသစ်မှာယူခွင့်ပြုရန်'), x.active ?? true)
    popup(
      labels()[tab],
      body,
      actrow(
        i >= 0 && tab !== 'defaults' ? danger('configRemove', t('Remove', 'ဖယ်ရန်')) : '',
        btn('configSave', t('Save changes', 'သိမ်းရန်')),
      ),
    )
  }
  function save(remove) {
    if (!editor || editor.base !== JSON.stringify(S.business))
      return flash(t('Settings changed. Reopen the editor.', 'ပြောင်းထားပါသည်။ ပြန်ဖွင့်ပါ။'))
    const { i } = editor,
      cfg = clone(S.business),
      list = cfg[tab]
    const read = (k) => value('cfg' + k)
    const numberOrNull = (k) => (read(k) === '' ? null : Number(read(k)))
    if (remove) {
      if (tab === 'defaults' || !list[i] || !confirm(t('Remove this entry?', 'ဤစာရင်းကို ဖယ်မည်လား။'))) return
      list.splice(i, 1)
    } else {
      const rates = Object.fromEntries(
        ['seat', 'duration', 'parcel', 'limit'].map((k) => [k, numberOrNull(k)]),
      )
      if (tab === 'defaults') Object.assign(cfg, rates, { brand: read('brand'), address: read('address') })
      else {
        const active = $('#cfgactive').checked
        if (tab === 'cities') {
          const name = read('name').normalize('NFC')
          if (i >= 0)
            for (const r of cfg.routes) for (const k of ['from', 'to']) if (r[k] === list[i].name) r[k] = name
          list[i < 0 ? list.length : i] = {
            name,
            active,
            pickup: read('pickup'),
            drop: read('drop'),
            lat: numberOrNull('lat'),
            lng: numberOrNull('lng'),
            radius: numberOrNull('radius') ?? 0,
          }
        } else list[i < 0 ? list.length : i] = { from: read('from'), to: read('to'), active, ...rates }
      }
    }
    return live.send(
      'saveBusiness',
      { business: cfg },
      () => {
        dlg.close()
        toast(t('Settings saved', 'သိမ်းပြီးပါပြီ'))
      },
      flash,
    )
  }
  function actConfig(a, b) {
    if (a === 'configTab' && Object.hasOwn(labels(), b)) {
      tab = b
      render()
      return
    }
    if (!editable()) return denied()
    if (a === 'configEdit') return edit(Number(b))
    if (a === 'configSave' || a === 'configRemove') return save(a === 'configRemove')
  }
  return { navigation, content, actConfig }
})()
