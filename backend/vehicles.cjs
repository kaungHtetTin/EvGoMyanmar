// Keep permanent vehicle IDs for historical trips and private photos.
const { isDeepStrictEqual: equal } = require('node:util')
const { eligible } = require('./eligibility.cjs')
const actions = ['saveCar', 'assignCar', 'archiveCar', 'restoreCar']
const open = (t) => ['Pending', 'Scheduled', 'Active'].includes(t.status)

function apply(s, staff, action, p) {
  const { check, requireAccess } = require('./auth.cjs')
  const ref = Number(p.ref)
  const creating = action === 'saveCar' && (p.ref === 0 || p.ref === '0')
  const id = creating ? Math.max(0, ...s.cars.map((c) => c.id)) + 1 : ref
  const car = s.cars.find((v) => v.id === id)
  check(creating || car, 'Vehicle not found.')
  check(Boolean(car?.archive) === (action === 'restoreCar'), 'Check the vehicle archive status.')
  const driver = s.drivers.find((d) => d.car === id)
  const busy = () => s.trips.some((t) => t.car === id && open(t))
  const free = () => check(!busy(), 'Resolve pending, scheduled or active trips first.')
  const details = { car: id }
  if (action === 'saveCar') {
    let data = p.vehicle
    // Old tabs submit the list. Only the intended record may differ.
    const list = p.changes?.cars
    if (list !== undefined) {
      check(
        Array.isArray(list) && list.length === s.cars.length + Number(creating),
        'Check the vehicle list.',
      )
      for (const [i, item] of s.cars.entries()) {
        requireAccess(item === car ? list[i]?.id === id : equal(item, list[i]))
      }
      data = creating ? list.at(-1) : list[s.cars.indexOf(car)]
      check(data?.id === id, 'Refresh the vehicle list.')
    }
    check(data && typeof data.active === 'boolean' && Array.isArray(data.rows), 'Check vehicle details.')
    check(!data.archive && !data.photo, 'Use the vehicle controls.')
    const values = { active: data.active, rows: [...data.rows] }
    for (const key of ['model', 'plate', 'color']) {
      const value = data[key]
      check(
        typeof value === 'string' && value.trim() && value.length <= 110 && !/[<>]/.test(value),
        'Enter a valid model, plate and color.',
      )
      values[key] = value.trim()
    }
    if (creating) s.cars.push({ id, ...values })
    else {
      if (car.active && !values.active) free()
      details.fields = Object.keys(values).filter((key) => !equal(car[key], values[key]))
      Object.assign(car, values)
    }
    if (p.attachments?.vehicle) details.photo = true
  } else if (action === 'restoreCar') {
    car.active = car.archive.wasActive
    delete car.archive
  } else {
    free()
    details.previousDriver = driver?.id || 0
    if (action === 'archiveCar') {
      check(
        !s.trips.some((t) => t.car === id && t.status === 'Completed' && !t.batch),
        'Settle completed trips before deleting this vehicle.',
      )
      check(
        typeof p.reason === 'string' && p.reason.trim() && p.reason.length <= 250,
        'Enter a reason up to 250 characters.',
      )
      car.archive = {
        by: staff.id,
        at: new Date().toISOString(),
        reason: p.reason.trim(),
        wasActive: car.active,
      }
      car.active = false
    } else {
      check(
        Number.isSafeInteger(p.driver) && p.driver >= 0 && p.driver !== (driver?.id || 0),
        'Choose a different driver.',
      )
      if (p.driver) {
        const target = s.drivers.find((d) => d.id === p.driver)
        check(car.active && eligible(target) && !target.car, 'Choose an available, approved driver.')
        check(
          !s.trips.some((t) => open(t) && t.driver === target.id),
          'Resolve the driver’s open trips first.',
        )
        target.car = id
      }
      details.driver = p.driver
    }
    if (driver) driver.car = 0
  }
  const operation = creating ? 'createCar' : action
  const change = action === 'assignCar' ? ' · Driver #' + details.previousDriver + ' → #' + p.driver : ''
  s.logs.unshift({
    user: staff.name,
    at: new Date().toISOString(),
    details,
    text: operation + ' · Vehicle #' + id + change,
  })
  return id
}
module.exports = { actions, apply }
