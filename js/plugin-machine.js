// jsPsych plugin for the machine: a screen that shows a symbol, wired to a left and a right light.
//
//   mode 'round'   The machine shows `symbol`. The participant predicts a light with a key. The chosen side
//                  darkens, a signal runs from the screen along the wire to the light `light`, that light
//                  turns on, and a correct prediction earns a coin.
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
      // round
      symbol: { type: P.STRING, default: null },         // 'circle' or 'triangle'
      light: { type: P.STRING, default: null },          // 'left' or 'right'
      forced: { type: P.STRING, default: null },         // 'correct' or 'incorrect': the light follows the choice
      keys: { type: P.OBJECT, default: { left: 'f', right: 'j' } },
      timing: { type: P.OBJECT, default: { selection: 0, signal: 300, feedbackIn: 500, feedbackOut: 400, wait: 100 } },  // ms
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
      rt: { type: P.INT },             // ms from the symbol (round) or the page to the response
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
  const wire = side => `<div class="wire" data-side="${side}"><div></div></div>`
  const machine = () => `
    <div class="bonus">Bonus: <span>${bonus.dollars}</span></div>
    <div class="machine">${light('left')}${wire('left')}<div class="screen"></div>${wire('right')}${light('right')}</div>`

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
      if (!(trial.symbol in SYMBOLS)) throw new Error(`machine: unknown symbol ${trial.symbol}`)
      if (!trial.forced && !['left', 'right'].includes(trial.light)) throw new Error(`machine: unknown light ${trial.light}`)

      el.innerHTML = `<div class="stage">${machine()}${trial.prompt ? `<div class="prompt"><div>${trial.prompt}</div></div>` : ''}</div>`
      el.querySelector('.screen').innerHTML = SYMBOLS[trial.symbol]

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

          // the signal: the symbol pulses, and the wire fills from the screen to the light that will turn on
          const signal = timing.signal ?? 0
          el.querySelector('.machine').style.setProperty('--signal', `${signal}ms`)
          el.querySelector('.screen').classList.add('signal')
          el.querySelector(`.wire[data-side="${lit}"]`).classList.add('signal')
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
          el.querySelector('.screen').innerHTML = ''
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
        ${trial.machine ? machine() : ''}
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
