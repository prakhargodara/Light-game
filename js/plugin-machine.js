// jsPsych plugin for the machine: a screen that shows the last symbols as a tape, and a left and a right light,
// all three plugged into one base that holds the mechanism (two gears).
//
//   mode 'round'   The tape moves one place to the left: `symbol` enters on the right, the oldest symbol leaves
//                  on the left. The participant predicts a light with a key. The chosen side darkens, the gears
//                  turn, then a signal runs from them along the wire to the light `light`, that light turns
//                  on, and a correct prediction earns a coin. Nothing runs from the symbols.
//   mode 'page'    Text (`prompt`) over the idle machine. It ends with a button, with the space bar, or by
//                  itself after `duration`.
//
// The bonus is shared by all trials: jsPsychMachine.bonus.

var jsPsychMachine = (function (jspsych) {
  'use strict'

  const P = jspsych.ParameterType

  const info = {
    name: 'machine',
    version: '1.0.0',
    parameters: {
      mode: { type: P.STRING, default: 'round' },
      prompt: { type: P.HTML_STRING, default: null },    // text above the machine; in a round, until the choice
      history: { type: P.STRING, array: true, default: [] },   // the symbols before this round (page: on the tape), oldest first
      slots: { type: P.INT, default: 5 },                // symbols that the tape shows
      counter: { type: P.HTML_STRING, default: null },   // text in the top right corner, e.g. 'Round 3 of 100'
      color: { type: P.OBJECT, default: null },          // { frame, panel }: css colours of this machine; null = gray
      // round
      symbol: { type: P.STRING, default: null },         // 'circle' or 'triangle'
      light: { type: P.STRING, default: null },          // 'left' or 'right'
      forced: { type: P.STRING, default: null },         // 'correct' or 'incorrect': the light follows the choice
      keys: { type: P.OBJECT, default: { left: 'f', right: 'j' } },
      timing: { type: P.OBJECT, default: { enter: 250, selection: 0, signal: 500, feedbackIn: 500, feedbackOut: 400, wait: 100 } },  // ms
      // page
      machine: { type: P.BOOL, default: true },          // show the machine and the bonus
      buttons: { type: P.STRING, array: true, default: [] },   // without buttons, the space bar continues
      delay: { type: P.INT, default: 0 },                // ms before the participant can continue
      duration: { type: P.INT, default: null },          // ms after which the page ends by itself
      fade: { type: P.STRING, default: null },           // 'in' or 'out': the machine fades during the page
      arrow: { type: P.BOOL, default: false },           // an arrow that points at the bonus
      width: { type: P.INT, default: null },             // px, width of the text
    },
    data: {
      mode: { type: P.STRING },
      symbol: { type: P.STRING },      // round: what the screen showed
      light: { type: P.STRING },       // round: the light that turned on
      choice: { type: P.STRING },      // round: the predicted light
      key: { type: P.STRING },         // round: the key pressed
      correct: { type: P.BOOL },       // round: choice === light
      forced: { type: P.STRING },      // round: see the parameter
      rt: { type: P.INT },             // ms to the response, from the moment the symbol starts to enter (round) or from the page
      bonus: { type: P.INT },          // round: points after this round
      response: { type: P.STRING },    // page: the button pressed, or 'space'
    },
  }

  const bonus = {
    points: 0,
    centsPerPoint: 1,
    get dollars() {
      return `$${(Math.round(this.points * this.centsPerPoint) / 100).toFixed(2)}`
    },
  }

  // both symbols cover about the same area
  const SYMBOLS = {
    circle: '<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="40" fill="#3b82f6" /></svg>',
    triangle: '<svg viewBox="0 0 120 120"><polygon points="60,9 112,99 8,99" fill="#ef4444" /></svg>',
  }
  const COIN = `<svg viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="11.5" fill="#78350f" /><circle cx="12" cy="12" r="9.8" fill="#f59e0b" />
    <circle cx="12" cy="12" r="6.6" fill="none" stroke="#78350f" stroke-width="1.3" />
  </svg>`
  const ARROW = `<svg class="arrow" viewBox="0 0 60 80">
    <defs><marker id="arrowhead" markerWidth="10" markerHeight="7" refX="8" refY="3.5" orient="auto">
      <polygon points="0 0, 10 3.5, 0 7" fill="currentColor" />
    </marker></defs>
    <line x1="45" y1="70" x2="10" y2="9" stroke="currentColor" stroke-width="3" marker-end="url(#arrowhead)" />
  </svg>`

  const light = side => `<div class="light" data-side="${side}"><div class="lamp"></div><div class="coin">${COIN}</div></div>`
  // a gear around (0, 0), tooth `phase` of a tooth to the right. A turn by whole teeth leaves it looking the same.
  const gear = (teeth, pitchRadius, phase) => {
    const step = 2 * Math.PI / teeth
    const height = 2 * pitchRadius / teeth
    const point = (r, a) => `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`
    const outline = Array.from({ length: teeth }, (_, i) => {
      const a = (i + phase) * step
      return [[-0.31, -1.15], [-0.14, 1], [0.14, 1], [0.31, -1.15]].map(([da, dr]) => point(pitchRadius + dr * height, a + da * step))
    }).flat()
    return `<path d="M ${outline.join(' L ')} Z" />`
  }
  // the base, under the row of 790 px: wires up to the screen and the lights, and the gears in the middle
  const WIRES = { left: 'M 336 77 H 114 Q 100 77 100 63 V 0', right: 'M 454 77 H 676 Q 690 77 690 63 V 0' }
  const BASE = `<svg class="base" viewBox="0 0 790 124">
    <rect class="panel" x="2" y="30" width="786" height="92" rx="14" />
    <path class="wire" d="M 395 -46 V 40" />
    ${Object.entries(WIRES).map(([side, d]) => `<path class="wire" d="${d}" />
    <path class="signal-wire" data-side="${side}" d="${d}" pathLength="1" />`).join('')}
    <rect class="gearbox" x="336" y="36" width="118" height="80" rx="10" />
    <g transform="translate(379 76)"><g class="gear gear-a">${gear(12, 24, 0)}<circle r="7.5" /></g></g>
    <g transform="translate(419 76)"><g class="gear gear-b">${gear(8, 16, 0.5)}<circle r="5.5" /></g></g>
  </svg>`
  // the tape: the last symbols in a row that ends at the right edge of the screen, the newest last. `enter`:
  // the tape starts one place to the right, with its last symbol out of sight, and moves in.
  const SCREEN = 330   // px, inner width of the screen
  const tape = (symbols, slots, enter) => `<div class="tape${enter ? ' enter' : ''}" style="--slot: ${SCREEN / slots}px">
    ${symbols.map(s => `<div class="slot">${SYMBOLS[s]}</div>`).join('')}</div>`
  // trial: the parameters `history`, `slots`, `counter`, `color`. symbol: the symbol that enters, if one does.
  const machine = (trial, symbol = null) => {
    const symbols = symbol === null ? trial.history.slice(-trial.slots) : [...trial.history.slice(-trial.slots), symbol]
    const colors = trial.color ? ` style="--frame: ${trial.color.frame}; --panel: ${trial.color.panel}"` : ''
    return `
    <div class="bonus">Bonus: <span>${bonus.dollars}</span></div>
    ${trial.counter ? `<div class="counter">${trial.counter}</div>` : ''}
    <div class="machine"${colors}>
      <div class="modules">${light('left')}<div class="screen">${tape(symbols, trial.slots, symbol !== null)}</div>${light('right')}</div>
      ${BASE}
    </div>`
  }

  class MachinePlugin {
    constructor(jsPsych) {
      this.jsPsych = jsPsych
    }

    trial(display_element, trial) {
      if (trial.mode === 'round') this.round(display_element, trial)
      else if (trial.mode === 'page') this.page(display_element, trial)
      else throw new Error(`machine: unknown mode ${trial.mode}`)
    }

    round(el, trial) {
      const { pluginAPI } = this.jsPsych
      const { keys, timing } = trial
      const sleep = ms => new Promise(resolve => pluginAPI.setTimeout(resolve, ms))
      const side = name => el.querySelector(`.light[data-side="${name}"]`)
      if (![trial.symbol, ...trial.history].every(s => s in SYMBOLS)) throw new Error(`machine: unknown symbol in ${[...trial.history, trial.symbol]}`)
      if (!trial.forced && !['left', 'right'].includes(trial.light)) throw new Error(`machine: unknown light ${trial.light}`)

      // the tape moves in while the keys are already open: rt counts from the start of the move
      el.innerHTML = `<div class="stage">${machine(trial, trial.symbol)}${trial.prompt ? `<div class="prompt"><div>${trial.prompt}</div></div>` : ''}</div>`
      el.querySelector('.tape').style.setProperty('--enter', `${timing.enter ?? 0}ms`)

      pluginAPI.getKeyboardResponse({
        valid_responses: [keys.left, keys.right],
        callback_function: async ({ key, rt }) => {
          const choice = key.toLowerCase() === keys.right ? 'right' : 'left'
          const other = choice === 'right' ? 'left' : 'right'
          const lit = trial.forced ? (trial.forced === 'correct' ? choice : other) : trial.light
          const correct = choice === lit

          el.querySelector('.prompt')?.remove()
          side(choice).classList.add('selected')
          await sleep(timing.selection)

          // the signal: the gears turn, and in its second half the wire fills from them to the light that will turn on
          const signal = timing.signal ?? 0
          el.querySelector('.machine').style.setProperty('--signal', `${signal}ms`)
          el.querySelector('.machine').classList.add('signal')
          el.querySelector(`.signal-wire[data-side="${lit}"]`).classList.add('signal')
          await sleep(signal)

          if (correct) {
            bonus.points += 1
            el.querySelector('.bonus span').textContent = bonus.dollars
            side(lit).classList.add('coin-in')
          }
          side(lit).classList.add('on')
          await sleep(timing.feedbackIn)
          side(lit).classList.replace('coin-in', 'coin-out')
          await sleep(timing.feedbackOut)

          el.querySelectorAll('.light').forEach((x) => { x.className = 'light' })
          el.querySelectorAll('.signal').forEach((x) => { x.classList.remove('signal') })
          await sleep(timing.wait)

          this.jsPsych.finishTrial({
            mode: 'round',
            symbol: trial.symbol,
            light: lit,
            choice,
            key: key.toLowerCase(),
            correct,
            forced: trial.forced,
            rt,
            bonus: bonus.points,
          })
        },
      })
    }

    page(el, trial) {
      const { pluginAPI } = this.jsPsych
      const start = performance.now()
      const done = response => this.jsPsych.finishTrial({ mode: 'page', response, rt: Math.round(performance.now() - start) })

      const buttons = trial.buttons.map(b => `<button class="btn btn-primary" disabled>${b}</button>`).join('')
      const width = trial.width ? ` style="width: ${trial.width}px"` : ''
      el.innerHTML = `<div class="stage${trial.fade ? ` fade-${trial.fade}` : ''}">
        ${trial.machine ? machine(trial) : ''}
        ${trial.arrow ? ARROW : ''}
        <div class="prompt">
          ${trial.prompt ? `<div${width}>${trial.prompt}</div>` : ''}
          ${buttons ? `<div class="buttons">${buttons}</div>` : ''}
        </div>
      </div>`

      if (trial.duration !== null) pluginAPI.setTimeout(() => done(null), trial.duration)
      el.querySelectorAll('.prompt button').forEach((b) => {
        b.addEventListener('click', () => done(b.textContent))
      })
      pluginAPI.setTimeout(() => {
        el.querySelectorAll('.prompt button').forEach((b) => { b.disabled = false })
        if (trial.buttons.length || trial.duration !== null) return
        el.querySelector('.prompt').insertAdjacentHTML('beforeend', '<div class="hint">press space to continue.</div>')
        pluginAPI.getKeyboardResponse({ valid_responses: [' '], callback_function: () => done('space') })
      }, trial.delay)
    }
  }
  MachinePlugin.info = info
  MachinePlugin.bonus = bonus

  return MachinePlugin
})(jsPsychModule)
