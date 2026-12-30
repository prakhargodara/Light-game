// The task space of tasks.py, for runs of two blocks.
//
// Symbols follow a two-state Markov chain: o_t differs from o_{t-1} with probability pSwitch. The light is right
// with a probability set by the cell of the last two symbols, c_t = o_t + 2 o_{t-1}:
//
//     cell      0   1   2   3
//     o_{t-1}   0   0   1   1
//     o_t       0   1   0   1
//
// makeSession(seed, config) returns every trial of a participant. The same seed and config give the same trials.

// mulberry32: a seeded generator of uniform numbers in [0, 1)
const makeRng = (seed) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const shuffled = (xs, rng) => {
  const out = [...xs]
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const nSets = partition => new Set(partition).size

// one level per set of the partition; a task with one set draws one of its two levels
const drawLevels = (partition, config, rng) => {
  const levels = config.levels[nSets(partition)]
  return nSets(partition) === 1 ? [levels[Math.floor(rng() * levels.length)]] : shuffled(levels, rng)
}

// the reversal: every probability p becomes 1 - p, so the two lights trade places.
// 1 - p is replaced by the level of the task that equals it, to keep one exact value per level.
const reverseLevels = (levels, partition, config) => levels.map((p) => {
  const reversed = 1 - p
  return config.levels[nSets(partition)].find(q => Math.abs(q - reversed) < 1e-9) ?? reversed
})

const makeBlock = (task, levels, pSwitch, config) => ({
  task,
  pSwitch,
  cellP: config.tasks[task].map(k => levels[k]),   // P(right light) of the cells 00, 01, 10, 11
})

// The tasks of every run of a session: two for a representation run, one for the others. No task comes twice
// in a session. Sessions are drawn until one has no repeat, so all such sessions are equally likely.
const drawTasks = (order, config, rng) => {
  for (let attempt = 0; attempt < 10000; attempt += 1) {
    const tasks = order.map((type) => {
      const names = config.runTasks[type] ?? Object.keys(config.tasks)
      return type === 'representation' ? shuffled(names, rng).slice(0, 2) : [names[Math.floor(rng() * names.length)]]
    })
    if (new Set(tasks.flat()).size === tasks.flat().length) return tasks
  }
  throw new Error('runTasks: too few tasks for a session without a repeated task')
}

const makeBlocks = (type, tasks, config, rng) => {
  const draw = task => drawLevels(config.tasks[task], config, rng)
  if (type === 'representation') {
    const [a, b] = tasks
    return [makeBlock(a, draw(a), config.pSwitch, config), makeBlock(b, draw(b), config.pSwitch, config)]
  }
  const [task] = tasks
  const levels = draw(task)
  if (type === 'reward') {
    const reversed = reverseLevels(levels, config.tasks[task], config)
    return [makeBlock(task, levels, config.pSwitch, config), makeBlock(task, reversed, config.pSwitch, config)]
  }
  if (type === 'observation') {
    const changed = config.pSwitchChanged[Math.floor(rng() * config.pSwitchChanged.length)]
    return [makeBlock(task, levels, config.pSwitch, config), makeBlock(task, levels, changed, config)]
  }
  throw new Error(`unknown run type ${type}`)
}

const makeRun = (type, tasks, config, rng) => {
  const blocks = makeBlocks(type, tasks, config, rng)
  // the symbol before the first trial is never shown: the first light of a run cannot be predicted
  let prev = rng() < 0.5 ? 1 : 0
  const trials = blocks.flatMap((block, b) => Array.from({ length: config.blockTrials }, (_, i) => {
    const obs = rng() < block.pSwitch ? 1 - prev : prev
    const cell = obs + 2 * prev
    const trial = { block: b, trialInBlock: i, obs, prevObs: prev, cell, pRight: block.cellP[cell] }
    trial.light = rng() < trial.pRight ? 1 : 0     // 1 = right
    prev = obs
    return trial
  }))
  return { type, blocks, trials }
}

const checkConfig = (config) => {
  Object.entries(config.tasks).forEach(([name, partition]) => {
    const n = nSets(partition)
    if (partition.length !== 4) throw new Error(`task ${name}: a partition labels the 4 cells`)
    if (!partition.every(k => Number.isInteger(k) && k >= 0 && k < n)) throw new Error(`task ${name}: labels must be 0 .. ${n - 1}`)
    if (!config.levels[n] || (n > 1 && config.levels[n].length !== n)) throw new Error(`task ${name}: levels[${n}] must hold ${n} probabilities`)
    if (new Set(config.levels[n]).size !== config.levels[n].length) throw new Error(`levels[${n}] must hold different probabilities`)
    if (config.levels[n].includes(0.5)) throw new Error(`levels[${n}]: 0.5 does not change in the reward run`)
  })
  if (Object.keys(config.machineColors).length < config.runTypes.length) throw new Error('machineColors: one colour per run')
  if (!Array.isArray(config.pSwitchChanged) || !config.pSwitchChanged.length || config.pSwitchChanged.includes(config.pSwitch)) {
    throw new Error('pSwitchChanged must list values other than pSwitch')
  }
  config.runTypes.forEach((type) => {
    const names = config.runTasks[type] ?? Object.keys(config.tasks)
    const unknown = names.filter(name => !(name in config.tasks))
    if (unknown.length) throw new Error(`run ${type}: unknown tasks ${unknown}`)
    if (names.length < (type === 'representation' ? 2 : 1)) throw new Error(`run ${type}: too few tasks`)
  })
}

const makeSession = (seed, config) => {
  checkConfig(config)
  const rng = makeRng(seed)
  const order = shuffled(config.runTypes, rng)
  const tasks = drawTasks(order, config, rng)
  const runs = order.map((type, r) => makeRun(type, tasks[r], config, rng))
  // the colour of the machine of each run. Drawn last: the trials of a seed do not depend on the colours
  const colors = shuffled(Object.keys(config.machineColors), rng).slice(0, order.length)
  return { seed, order, colors, runs }
}

if (typeof module !== 'undefined') module.exports = { makeRng, makeSession }
