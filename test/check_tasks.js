// Checks of the trials that js/tasks.js generates. Run from this folder's parent: node test/check_tasks.js
const CONFIG = require('../js/config.js')
const { makeSession } = require('../js/tasks.js')

const N = 6000                                   // sessions
let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? `   ${detail}` : ''}`)
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
// |observed - expected| within 4 standard errors of a proportion
const near = (k, n, p) => Math.abs(k / n - p) < 4 * Math.sqrt(p * (1 - p) / n) + 1e-12
const fmt = x => x.toFixed(4)
// the same for a frequency over trials that are not independent (a block has its own probabilities, a symbol
// follows the one before): the unit is the session, and the standard error is that of the means of the sessions
const nearMean = (xs, expected) => {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length - 1))
  return [Math.abs(mean - expected) < 4 * sd / Math.sqrt(xs.length), `${fmt(mean)}, standard error ${fmt(sd / Math.sqrt(xs.length))} over ${xs.length} sessions`]
}

check('the same seed gives the same session', same(makeSession(5, CONFIG), makeSession(5, CONFIG)))
check('another seed gives another session', !same(makeSession(5, CONFIG), makeSession(6, CONFIG)))

const sessions = Array.from({ length: N }, (_, seed) => makeSession(seed, CONFIG))
const runs = sessions.flatMap(s => s.runs)
const ofType = type => runs.filter(run => run.type === type)
const names = Object.keys(CONFIG.tasks)
const levelsOf = block => CONFIG.levels[new Set(CONFIG.tasks[block.task]).size]

// ---- structure ----
check('every session has every run type once',
  sessions.every(s => same([...s.order].sort(), [...CONFIG.runTypes].sort()) && s.runs.every((run, r) => run.type === s.order[r])))
const orders = {}
sessions.forEach((s) => { orders[s.order.join(' ')] = (orders[s.order.join(' ')] ?? 0) + 1 })
check('the 6 orders of the runs are equally likely',
  Object.keys(orders).length === 6 && Object.values(orders).every(k => near(k, N, 1 / 6)),
  Object.values(orders).map(k => fmt(k / N)).join(' '))
const colorNames = Object.keys(CONFIG.machineColors)
check('every run of a session has its own machine colour',
  sessions.every(s => s.colors.length === s.runs.length && new Set(s.colors).size === s.colors.length && s.colors.every(c => colorNames.includes(c))))
const firstColor = colorNames.map(c => sessions.filter(s => s.colors[0] === c).length)
check('the colour of the first machine: all equally likely',
  firstColor.every(k => near(k, N, 1 / colorNames.length)), colorNames.map((c, i) => `${c} ${fmt(firstColor[i] / N)}`).join(', '))
const noColors = { ...CONFIG, machineColors: { a: {}, b: {}, c: {}, d: {} } }
check('the colours do not change the trials of a seed',
  [5, 6, 7].every(seed => same(makeSession(seed, CONFIG).runs, makeSession(seed, noColors).runs)))
check('a run is 2 blocks of blockTrials trials',
  runs.every(run => run.blocks.length === 2 && run.trials.length === 2 * CONFIG.blockTrials
    && run.trials.every((t, i) => t.block === Math.floor(i / CONFIG.blockTrials) && t.trialInBlock === i % CONFIG.blockTrials)))
check('the probabilities of a block are its levels, equal exactly within the sets of its task',
  runs.every(run => run.blocks.every((block) => {
    const part = CONFIG.tasks[block.task]
    return block.cellP.every(p => levelsOf(block).includes(p))
      && part.every((a, i) => part.every((b, j) => (a === b) === (block.cellP[i] === block.cellP[j])))
  })))

check('no task comes in two runs of a session; a session has 4 different tasks',
  sessions.every((s) => {
    const perRun = s.runs.map(run => [...new Set(run.blocks.map(block => block.task))])
    return new Set(perRun.flat()).size === perRun.flat().length && perRun.flat().length === 4
  }))
check('the tasks are merge, recent, previous and parity', names.join(' ') === 'merge recent previous parity')

// ---- what changes at the second block ----
check('representation: another task, the same pSwitch',
  ofType('representation').every(({ blocks: [a, b] }) => a.task !== b.task && a.pSwitch === CONFIG.pSwitch && b.pSwitch === CONFIG.pSwitch))
check('reward: the same task and pSwitch, every P(right) becomes 1 - P(right)',
  ofType('reward').every(({ blocks: [a, b] }) => a.task === b.task && a.pSwitch === CONFIG.pSwitch && b.pSwitch === CONFIG.pSwitch
    && a.cellP.every((p, c) => Math.abs(b.cellP[c] - (1 - p)) < 1e-12 && b.cellP[c] !== p)))
check('observation: the same task and probabilities, pSwitch becomes one of pSwitchChanged',
  ofType('observation').every(({ blocks: [a, b] }) => a.task === b.task && same(a.cellP, b.cellP)
    && a.pSwitch === CONFIG.pSwitch && CONFIG.pSwitchChanged.includes(b.pSwitch)))
const changedTo = CONFIG.pSwitchChanged.map(p => ofType('observation').filter(run => run.blocks[1].pSwitch === p).length)
check('observation: the values of pSwitchChanged are equally likely',
  changedTo.every(k => near(k, N, 1 / CONFIG.pSwitchChanged.length)),
  CONFIG.pSwitchChanged.map((p, i) => `${p}: ${fmt(changedTo[i] / N)}`).join(', '))
check('every run starts with pSwitch', runs.every(run => run.blocks[0].pSwitch === CONFIG.pSwitch))

// ---- trials ----
check('cell = o_t + 2 o_{t-1}, the symbols chain, P(right) is that of the cell',
  runs.every(run => run.trials.every((t, i) => t.cell === t.obs + 2 * t.prevObs
    && (i === 0 || t.prevObs === run.trials[i - 1].obs)
    && t.pRight === run.blocks[t.block].cellP[t.cell])))

// ---- frequencies ----
const firstTasks = {}
runs.forEach((run) => { firstTasks[run.blocks[0].task] = (firstTasks[run.blocks[0].task] ?? 0) + 1 })
check('first block: all tasks equally likely',
  names.every(name => near(firstTasks[name], runs.length, 1 / names.length)),
  names.map(name => `${name} ${fmt(firstTasks[name] / runs.length)}`).join(', '))
const pairs = {}
ofType('representation').forEach(({ blocks: [a, b] }) => { pairs[`${a.task}>${b.task}`] = (pairs[`${a.task}>${b.task}`] ?? 0) + 1 })
const nPairs = names.length * (names.length - 1)
check(`representation: the ${nPairs} ordered pairs of tasks are equally likely`,
  Object.keys(pairs).length === nPairs && Object.values(pairs).every(k => near(k, N, 1 / nPairs)),
  `${fmt(Math.min(...Object.values(pairs)) / N)} to ${fmt(Math.max(...Object.values(pairs)) / N)}, expected ${fmt(1 / nPairs)}`)
const firstHigh = runs.filter(run => run.blocks[0].cellP[0] > 0.5).length
check('cell 00 of the first block: P(right) above 0.5 in half of the runs',
  near(firstHigh, runs.length, 0.5), fmt(firstHigh / runs.length))

// counts over all trials: [hits, trials]
const count = (table, key, hit) => {
  table[key] ??= [0, 0]
  table[key][0] += hit ? 1 : 0
  table[key][1] += 1
}
const before = {}, switches = {}, lights = {}
runs.forEach(run => run.trials.forEach((t, i) => {
  if (i === 0) count(before, 'all', t.prevObs === 1)
  count(switches, run.blocks[t.block].pSwitch, t.obs !== t.prevObs)
  count(lights, t.pRight, t.light === 1)
}))
const perSession = value => sessions.map((s) => {
  const trials = s.runs.flatMap(run => run.trials)
  return trials.reduce((a, t) => a + t[value], 0) / trials.length
})
const report = (name, table, expected) => Object.keys(table).sort().forEach((key) => {
  const [k, n] = table[key]
  const p = expected ?? Number(key)
  check(expected === undefined ? `${name} = ${fmt(p)}` : name, near(k, n, p), `${fmt(k / n)} of ${n} trials`)
})
report('the symbol before the first trial is fair', before, 0.5)
check('both symbols are equally frequent', ...nearMean(perSession('obs'), 0.5))
report('P(symbol differs from the one before)', switches)
report('P(right light)', lights)
check('both lights are equally frequent', ...nearMean(perSession('light'), 0.5))

console.log(failed ? `${failed} checks FAILED` : 'all checks passed')
process.exit(failed ? 1 : 0)
