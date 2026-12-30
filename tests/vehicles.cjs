const assert = require('node:assert/strict')
const { command, seed } = require('../backend/domain.cjs')
const state = seed()
const office = (a, p) => command(state, 'office', 1, a, p)
const vehicle = { model: 'EV', color: 'Silver', plate: 'ABC-02', rows: [1, 4, 4], active: true }
const ref = office('saveCar', { ref: 0, vehicle })
const remove = () => office('archiveCar', { ref, reason: 'Retired' })
const driver = { id: 7, status: 'Approved', name: 'Test', car: 0, rate: 9 }
state.drivers.push(driver)
office('assignCar', { ref, driver: driver.id })
office('saveCar', { ref, vehicle: { ...vehicle, active: false } })
office('updateDriver', { ref: driver.id, car: ref, rate: 10 })
assert.equal(driver.car, ref)
office('saveCar', { ref, vehicle })
for (const status of ['Pending', 'Scheduled', 'Active']) {
  state.trips = [{ id: 10, status, driver: driver.id, car: ref, rate: 9, rows: vehicle.rows }]
  assert.throws(remove, /Resolve pending/)
  assert.throws(() => office('saveCar', { ref, vehicle: { ...vehicle, active: false } }), /Resolve pending/)
  assert.throws(() => office('assignCar', { ref, driver: 0 }), /Resolve pending/)
}
state.trips[0].status = 'Completed'
assert.throws(remove, /Settle completed/)
state.trips[0].batch = 1
state.batches = [{ id: 1, ids: [10], driver: driver.id }]
const before = structuredClone([state.trips, state.batches])
remove()
assert.equal(driver.car, 0)
assert.equal(state.cars[0].active, false)
office('restoreCar', { ref })
assert.deepEqual(state.cars[0], { id: ref, ...vehicle })
assert.equal(driver.car, 0)
assert.equal(driver.rate, 10)
assert.deepEqual([state.trips, state.batches], before)
console.log('Vehicle archive protects open trips, driver commission and settled history.')
