// Every parameter of the experiment. The other files read them from here.
const CONFIG = {
  version: 'v7',              // saved with every row of the data; change it when the design changes

  // ---- task space: the one of tasks.py, without its task `separate` (one probability per cell) ----
  // A symbol is 0 (blue circle) or 1 (red triangle). The probability that the RIGHT light turns on depends on
  // the cell of the last two symbols, written o_{t-1} o_t. A task is a partition of the four cells into sets of
  // equal probability.
  tasks: {                    // name -> label of the set of each cell 00, 01, 10, 11
    merge:    [0, 0, 0, 0],   // one probability for all cells
    recent:   [0, 1, 0, 1],   // by o_t
    previous: [0, 0, 1, 1],   // by o_{t-1}
    parity:   [0, 1, 1, 0],   // by o_t xor o_{t-1}
  },
  levels: {                   // P(right light), by the number of sets of the partition
    1: [0.2, 0.8],
    2: [0.2, 0.8],
  },

  // ---- runs ----
  // A participant does one run of every type, in random order. A run is two blocks of trials on one machine,
  // with no break and no signal between them. The type says what changes at the second block:
  //   representation   the task: another partition, with probabilities drawn anew
  //   reward           the probabilities are reversed: the partition stays, every P(right) becomes 1 - P(right)
  //   observation      how the symbols follow each other (pSwitch becomes one of pSwitchChanged, drawn at
  //                    random): the task and its probabilities stay
  runTypes: ['representation', 'reward', 'observation'],
  runTasks: {                 // the tasks a run of each type draws from; null = all tasks.
                              // No task comes twice in a session: the three runs use all four tasks, each once
    representation: null,     // first and second block: two different tasks of this list
    reward: null,
    observation: null,
  },
  blockTrials: 50,            // trials per block
  pSwitch: 0.5,               // P(symbol differs from the one before). 0.5: independent, fair symbols
  pSwitchChanged: [0.25, 0.75],   // the same, in the second block of the observation run: one of these

  // ---- trial ----
  keys: { left: 'f', right: 'j' },
  tapeLength: 5,              // the screen shows the last symbols of the run as a tape, the newest on the right
  machineColors: {            // one per run, in random order: css colours of the frame and of the panel. Not blue,
                              // red or yellow, the colours of the symbols and of the lit lamp. Practice: gray
    violet: { frame: '#6d28d9', panel: '#ede9fe' },
    green:  { frame: '#15803d', panel: '#dcfce7' },
    orange: { frame: '#c2410c', panel: '#ffedd5' },
  },
  timing: {                   // ms, as in prediction-experiment-main, plus the tape and the signal
    enter: 250,               // the tape moves: the new symbol comes in. The keys are open from its start
    selection: 0,             // choice shown alone
    signal: 500,              // the gears turn; in the second half the signal runs from them to the light
    feedbackIn: 500,          // light on
    feedbackOut: 400,         // light on, coin leaves
    wait: 100,                // light off before the next symbol
  },
  centsPerPoint: 1,           // bonus for a correct prediction

  // ---- page ----
  title: 'Light Game',
  minWidth: 850,              // smallest browser window, in px
  minHeight: 650,
  debugBlockTrials: 5,        // trials per block when the page is opened with ?debug

  // ---- data and completion ----
  dataPipeId: 'qtbUbjCiWDzn', // experiment ID from pipe.jspsych.org. Empty: nothing is uploaded, the last page
                              // offers the data as a download
  completionUrl: '',          // where the last button leads, e.g.
                              // 'https://app.prolific.com/submissions/complete?cc=XXXXXXXX'. Empty: no button
  contactEmail: 'prakhargodara@gmail.com',   // in the consent form, and shown when the upload fails
}

if (typeof module !== 'undefined') module.exports = CONFIG
