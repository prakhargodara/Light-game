// The timeline: consent, instructions, the runs of the machine, survey, upload of the data.
//
// URL parameters: ?debug (short blocks, no warning on leaving the page), ?seed=N (fixes all trials),
// and Prolific's PROLIFIC_PID, STUDY_ID, SESSION_ID.

const jsPsych = initJsPsych()

const url = new URLSearchParams(window.location.search)
const debug = url.has('debug')
const config = debug ? { ...CONFIG, blockTrials: CONFIG.debugBlockTrials } : CONFIG
const seed = url.has('seed') ? Number(url.get('seed')) : crypto.getRandomValues(new Uint32Array(1))[0]
const participant = url.get('PROLIFIC_PID') ?? jsPsych.randomization.randomID(12)
const session = makeSession(seed, config)

const bonus = jsPsychMachine.bonus
bonus.centsPerPoint = config.centsPerPoint
const pointValue = config.centsPerPoint === 1 ? 'one cent' : `${config.centsPerPoint} cents`

document.title = config.title

// how often this browser has opened the study: above 1, the participant has restarted it
const countLoads = () => {
  try {
    const n = Number(localStorage.getItem('light-game-loads') ?? 0) + 1
    localStorage.setItem('light-game-loads', n)
    return n
  } catch {
    return null   // storage is blocked
  }
}

jsPsych.data.addProperties({
  participant_id: participant,
  study_id: url.get('STUDY_ID'),
  session_id: url.get('SESSION_ID'),
  version: config.version,
  debug,
  seed,
  run_order: session.order.join(' '),
  start_time: new Date().toISOString(),
  n_loads: countLoads(),
})

const warnOnLeave = (event) => {
  event.preventDefault()
  event.returnValue = ''
}

const SYMBOLS = ['circle', 'triangle']   // symbol 0, symbol 1
const SIDES = ['left', 'right']          // light 0, light 1
const key = side => `<kbd>${config.keys[side].toUpperCase()}</kbd>`

// a page of text with buttons, coloured by `classes`. Its html is not saved.
const htmlPage = (name, classes, options) => ({
  type: jsPsychHtmlButtonResponse,
  button_html: (choice, i) => `<button class="btn ${classes[i]}">${choice}</button>`,
  button_layout: 'flex',
  save_trial_parameters: { stimulus: false },
  data: { page: name },
  ...options,
})

// ---------- browser ----------

const browserCheck = {
  type: jsPsychBrowserCheck,
  skip_features: ['webaudio', 'webcam', 'microphone'],
  minimum_width: config.minWidth,
  minimum_height: config.minHeight,
  inclusion_function: data => !data.mobile,
  exclusion_message: data => data.mobile
    ? '<p>You need a desktop or laptop computer with a keyboard to take part in this study.</p>'
    : '<p>Your browser window is too small for this study.</p>',
}

// ---------- consent ----------

let consented = false

const consent = {
  timeline: [
    htmlPage('consent', ['btn-primary', 'btn-red'], {
      stimulus: `
        <h2>We need your consent to proceed</h2>
        <div class="consent-text">${CONSENT_HTML}</div>
        <h4>Do you understand and consent to these terms?</h4>`,
      choices: ['&check; I agree', '&times; I do not want to participate'],
      css_classes: ['consent'],
      on_finish: (data) => { consented = data.response === 0 },
    }),
    {
      timeline: [htmlPage('consent_sure', ['btn-primary', 'btn-red'], {
        stimulus: `
          <h1>Are you sure?</h1>
          <p class="gray">Clicking the abort button will end the experiment.</p>`,
        choices: ['&larr; Back to consent', '&times; Abort Experiment'],
        css_classes: ['page'],
        on_finish: (data) => {
          if (data.response === 1) jsPsych.abortExperiment('<div class="aborted">the experiment has been aborted</div>')
        },
      })],
      conditional_function: () => !consented,
    },
  ],
  loop_function: () => !consented,
}

// ---------- instructions ----------

// history: the symbols on the tape of the practice machine
const page = (prompt, options = {}) => ({
  type: jsPsychMachine,
  mode: 'page',
  prompt,
  slots: config.tapeLength,
  data: { phase: 'instructions' },
  ...options,
})

// a round in which the light follows the choice
const practice = (prompt, symbol, forced, history) => ({
  type: jsPsychMachine,
  prompt,
  symbol,
  forced,
  history,
  slots: config.tapeLength,
  keys: config.keys,
  timing: { ...config.timing, signal: 2 * config.timing.signal, feedbackIn: 1000 },   // slower, to be seen
  data: { phase: 'instructions' },
})

const practiceSymbols = jsPsych.randomization.shuffle(SYMBOLS)
const nRuns = session.runs.length
const runTrials = 2 * config.blockTrials

const instructions = [
  page("Want to play a game? It's a fun one!", {
    machine: false,
    buttons: ['Yes', 'Definitely'],
    on_start: () => { if (!debug) window.addEventListener('beforeunload', warnOnLeave) },
  }),
  practice(
    `This machine shows a new symbol, then turns on one of its lights.<br>
     Guess which light: left ${key('left')} or right ${key('right')}`,
    practiceSymbols[0], 'correct', [],
  ),
  page('You guessed the light and found a coin!', { delay: 1000, history: practiceSymbols.slice(0, 1) }),
  page(`Each coin is worth <span class="green">${pointValue}!</span>`, { delay: 1000, arrow: true, history: practiceSymbols.slice(0, 1) }),
  practice(`Try again! (${key('left')} or ${key('right')})`, practiceSymbols[1], 'incorrect', practiceSymbols.slice(0, 1)),
  page('Dang, wrong light...', { delay: 1000, history: practiceSymbols }),
  page(
    `But you don't have to guess blindly:<br>
     the symbols can give you <span class="green">clues</span> about which light will turn on.`,
    { delay: 2000, history: practiceSymbols },
  ),
  page(
    `That's it! On each round, a new symbol comes in from the right, and the machine then turns on one of its
     lights. The screen keeps the last ${config.tapeLength} symbols.
     The symbols can give you clues about which light it will be.
     If you guess the light, you get ${pointValue}!
     <br><br>
     You will play on ${nRuns} machines, for ${runTrials} rounds each. Good luck!`,
    { machine: false, buttons: ['Continue'], delay: 3000, width: 480 },
  ),
]

const noReturn = htmlPage('warning', ['btn-red'], {
  stimulus: `
    <div class="card card-yellow">
      <h3>Warning!</h3>
      Please do not refresh the page or close the browser window during the study.
      <br>
      Your progress would be lost!
    </div>`,
  choices: ['I will not refresh the page'],
})

// ---------- the runs ----------

// what the machine of run r shows when `shown` trials of the run have come: its tape, its counter, its colour
const machineOf = (run, r, shown) => ({
  history: run.trials.slice(Math.max(0, shown - config.tapeLength), shown).map(t => SYMBOLS[t.obs]),
  slots: config.tapeLength,
  counter: `Round ${Math.min(shown + 1, runTrials)} of ${runTrials}`,
  color: config.machineColors[session.colors[r]],
})

const round = (run, r, trial, i) => {
  const block = run.blocks[trial.block]
  return {
    type: jsPsychMachine,
    ...machineOf(run, r, i),
    symbol: SYMBOLS[trial.obs],
    light: SIDES[trial.light],
    keys: config.keys,
    timing: config.timing,
    data: {
      phase: 'main',
      run: r,                                   // all counts start at 0
      run_type: run.type,
      machine_color: session.colors[r],
      block: trial.block,
      trial: r * runTrials + i,
      trial_in_run: i,
      trial_in_block: trial.trialInBlock,
      task: block.task,
      partition: config.tasks[block.task].join(''),
      p_right_00: block.cellP[0],               // P(right light) of each cell o_{t-1} o_t in this block
      p_right_01: block.cellP[1],
      p_right_10: block.cellP[2],
      p_right_11: block.cellP[3],
      p_switch: block.pSwitch,
      obs: trial.obs,
      prev_obs: trial.prevObs,
      cell: trial.cell,
      p_right: trial.pRight,
    },
  }
}

const fade = (direction, duration, run, r) => ({
  type: jsPsychMachine,
  mode: 'page',
  ...machineOf(run, r, direction === 'in' ? 0 : run.trials.length),
  fade: direction,
  duration,
  data: { phase: 'main' },
})

const rest = r => htmlPage('rest', ['btn-primary'], {
  stimulus: () => `
    <h1>Machine ${r + 1} of ${nRuns} is done!</h1>
    <p>Your bonus so far is ${bonus.dollars}.</p>
    <p>Take a short break if you like. The next machine is a new one.</p>`,
  choices: ['Continue'],
  enable_button_after: 2000,
  css_classes: ['page'],
})

const runs = session.runs.flatMap((run, r) => [
  fade('in', 1000, run, r),
  ...run.trials.map((trial, i) => round(run, r, trial, i)),
  fade('out', 1500, run, r),
  ...(r < nRuns - 1 ? [rest(r)] : []),
])

// ---------- survey ----------

const radios = (name, question, options) => `
  <div>
    <h4>${question}</h4>
    ${options.map(o => `<label><input type="radio" name="${name}" value="${o}"> ${o}</label>`).join('')}
  </div>`

const textarea = (name, question) => `
  <div>
    <h4>${question}</h4>
    <textarea name="${name}" rows="3"></textarea>
  </div>`

const survey = {
  type: jsPsychSurveyHtmlForm,
  preamble: `
    <h1>You're done!</h1>
    <p>Thanks for participating! We have a few quick questions before you go.</p>`,
  html: [
    radios('difficulty', 'How difficult was the experiment?', ['too easy', 'just right', 'too hard']),
    radios('fun', 'How fun was the experiment?', ['worse than average', 'typical', 'better than average']),
    textarea('pattern', 'Did you notice a pattern in which light turned on?'),
    textarea('feedback', 'Do you have any other feedback? (optional)'),
  ].join(''),
  button_label: 'Submit',
  css_classes: ['survey'],
  on_finish: (data) => {
    ['difficulty', 'fun', 'pattern', 'feedback'].forEach((name) => { data[`survey_${name}`] = data.response[name] ?? '' })
  },
}

// ---------- upload and last page ----------

const fileName = attempt => `${participant}_${Date.now()}${attempt > 1 ? `_try${attempt}` : ''}.csv`

const upload = async (attempt) => {
  const response = await fetch('https://pipe.jspsych.org/api/data/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: '*/*' },
    body: JSON.stringify({
      experimentID: config.dataPipeId,
      filename: fileName(attempt),
      data: jsPsych.data.get().csv(),
    }),
    signal: AbortSignal.timeout(30000),
  })
  const result = await response.json()
  if (!response.ok || result.error) throw new Error(result.message ?? result.error)
}

const submitLabel = config.completionUrl.includes('prolific') ? 'Submit to Prolific' : 'Submit Study'
const submitButton = config.completionUrl ? `<button class="btn btn-primary" id="submit">${submitLabel}</button>` : ''
const downloadButton = '<button class="btn btn-blue" id="download">Download data</button>'

const save = async (attempt = 1) => {
  const show = (html) => {
    const status = document.querySelector('#save')
    status.innerHTML = html
    status.querySelector('#retry')?.addEventListener('click', () => save(attempt + 1))
    status.querySelector('#download')?.addEventListener('click', () => jsPsych.data.get().localSave('csv', fileName(1)))
    status.querySelector('#submit')?.addEventListener('click', () => {
      window.removeEventListener('beforeunload', warnOnLeave)
      window.location.href = config.completionUrl
    })
  }

  if (!config.dataPipeId) {
    window.removeEventListener('beforeunload', warnOnLeave)
    show(`
      <div class="card card-gray">
        <p>No data server is set (dataPipeId in js/config.js), so nothing was uploaded.</p>
        ${downloadButton}
      </div>`)
    return
  }

  show('<p>Please wait for your data to be saved...</p><div class="spinner"></div>')
  try {
    await upload(attempt)
  } catch (error) {
    console.error(error)
    const reason = debug ? `<p class="gray">Debug: ${error.message}</p>` : ''
    if (attempt < 3) {
      show(`
        <p>Your data has not been saved yet. Please try again.</p>
        ${reason}
        <button class="btn btn-blue" id="retry">Try saving again</button>`)
    } else {
      show(`
        <p>
          We're having trouble saving your data. Please download it and send the file to ${config.contactEmail}
          to make sure you are credited.
        </p>
        <div class="jspsych-btn-group-flex">${downloadButton}${submitButton}</div>`)
    }
    return
  }
  window.removeEventListener('beforeunload', warnOnLeave)
  show(config.completionUrl
    ? `<p>Your data has been saved. Click the button below to complete the study.</p>${submitButton}`
    : '<p>Your data has been saved. Thank you for participating! You can close this window.</p>')
}

const completion = htmlPage('completion', [], {
  stimulus: () => `
    <h1>Thanks!</h1>
    <p>You have completed the study. Your final bonus is ${bonus.dollars}.</p>
    <div id="save"></div>`,
  choices: [],
  css_classes: ['page'],
  on_load: () => {
    jsPsych.data.addProperties({ bonus_points: bonus.points })
    save()
  },
})

jsPsych.run([browserCheck, consent, ...instructions, noReturn, ...runs, survey, completion])
