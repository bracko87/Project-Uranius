import assert from 'node:assert/strict'
import { deriveObservedTrajectoryGapSeconds } from '../src/race-engine/integration/offlineMultiplayerRaceHub'

const path = [
  { riderIds: ['leader-a'], fromSecond: 0, toSecond: 30, fromKm: 0, toKm: .3 },
  { riderIds: ['leader-b'], fromSecond: 0, toSecond: 30, fromKm: 0, toKm: .3 },
  { riderIds: ['unrelated'], fromSecond: 0, toSecond: 30, fromKm: 0, toKm: .3 },
]

assert.equal(deriveObservedTrajectoryGapSeconds(path, ['leader-a', 'leader-b'], .2, 60), 40,
  'time gap is the elapsed time since the recorded leading path crossed the following group position')
assert.equal(deriveObservedTrajectoryGapSeconds(path, ['leader-a'], .3, 30), 0,
  'an exact recorded endpoint is an observed zero-second gap')
assert.equal(deriveObservedTrajectoryGapSeconds(path, ['unknown-rider'], .2, 60), null,
  'unrelated paths cannot supply a gap')
assert.equal(deriveObservedTrajectoryGapSeconds(path, ['leader-a'], .4, 60), null,
  'the hub does not extrapolate beyond recorded movement')
assert.equal(deriveObservedTrajectoryGapSeconds(path, ['leader-a'], .2, 29), null,
  'future movement cannot establish a past crossing')
assert.equal(deriveObservedTrajectoryGapSeconds([], ['leader-a'], .2, 60), null,
  'missing trajectory evidence is explicitly unavailable')
assert.equal(deriveObservedTrajectoryGapSeconds(path, [], .2, 60), null,
  'empty group membership is rejected as unavailable')

console.log('PASS BL4 observed trajectory gap: interpolation, endpoint, identity, future and unavailable controls')
