# Light Game: the human experiment

A machine shows one of two symbols, a blue circle or a red triangle, and then turns on its left or its right
light. The participant predicts the light with a key press (`F` left, `J` right) and gets one cent for a correct
prediction. The participant is told nothing else about the task.

It is the task space of `../tasks.py`: the probability of the right light depends on the cell of the last two
symbols, and a task is a partition of the four cells. The light is the reward of `tasks.py` (right = 1).

The page is plain HTML and JavaScript on jsPsych 8.5, with no build step. The look and the flow follow
`../prediction-experiment-main`.

## Run it

```
cd human_experiment
python3 -m http.server 8000        # then open http://localhost:8000/?debug
node test/check_tasks.js           # checks of the generated trials; ends with "all checks passed"
```

| URL parameter | effect |
|---|---|
| `?debug` | blocks of 5 trials (`debugBlockTrials`), no warning on leaving the page; saved as `debug = true` |
| `?seed=7` | fixes the order of the runs, the tasks and every trial |
| `PROLIFIC_PID`, `STUDY_ID`, `SESSION_ID` | saved as `participant_id`, `study_id`, `session_id` |

Without a data server (`dataPipeId` empty) nothing is uploaded: the last page has a button that downloads the csv.

## Design

A participant does 3 runs, one of each type, in random order. A run is one machine: 2 blocks of 50 trials with no
break and no signal between them. The type says what changes at the second block.

| run type | first block | second block |
|---|---|---|
| `representation` | a task, levels drawn at random | another task, levels drawn at random |
| `reward` | a task, levels drawn at random | the same task, reversed: every P(right) becomes 1 - P(right) |
| `observation` | a task, levels drawn at random; `p_switch = 0.5` | the same task and levels; `p_switch` is 0.25 or 0.75, at random |

- **Tasks and levels** are those of `tasks.py`, without `separate`: `merge`, `recent`, `previous`, `parity`;
  P(right) is 0.2 or 0.8 for the one or two sets of cells. Every task has two variants: which set gets 0.8.
- **No task comes twice in a session.** The three runs use all four tasks, each once: two in the `representation`
  run, one in each of the others.
- **Symbols** follow a two-state Markov chain: the symbol differs from the one before with probability
  `p_switch`. At 0.5 the symbols are independent and fair, as in `tasks.py`. The chain runs on through a run.
- **The first trial of a run** has no symbol before it. One is drawn (fair) and saved as `prev_obs`, but never
  shown, so the first light of a run cannot be predicted.
- **Runs are separated** by a page: "Machine 1 of 3 is done! ... The next machine is a new one."
- **The machine**: the screen and the two lights are plugged into one base, which holds the mechanism (two
  gears). Wires run from the gears to the lights, and from the screen into the gears. The machine of each run
  has its own colour (violet, green, orange, in random order: `machine_color`); the practice machine is gray.
- **The screen is a tape** of the last 5 symbols of the run (`tapeLength`), all of the same size, the newest on
  the right. It starts empty with every machine and is never cleared within a run.
- **A round counter** ("Round 12 of 100") is in the top right corner. It counts within the machine.
- **A trial**: the tape moves one place to the left in 250 ms: the new symbol comes in on the right, the oldest
  leaves on the left. The keys are open from the start of this move. The key press darkens the chosen side; for
  500 ms the gears turn (a third of a turn of the large one), and in the second half of it a signal runs from
  them along a wire to the light that will turn on; the light is on for 900 ms (a correct prediction shows a
  coin, which leaves in the last 400 ms); 100 ms later the next symbol comes in.
- **Instructions**: two practice rounds in which the light follows the choice (the first correct, the second
  wrong), one with each symbol. The coin of the first one counts: the bonus is 1 cent plus 1 cent per correct
  prediction. The participant is then told that "the symbols can give you clues about which light will turn on"
  and that the screen keeps the last 5 symbols, and nothing else about the task.

Flow: browser check (window of 850 x 650, no phones), consent, instructions, warning not to refresh, the 3 runs,
survey, upload, last page.

## Files

| file | content |
|---|---|
| `js/config.js` | every parameter: tasks, levels, run types, block length, `pSwitch`, timing, keys, data server |
| `js/consent.js` | the consent text: the form of `prediction-experiment-main`, adapted to an informal pilot |
| `js/tasks.js` | `makeSession(seed, config)`: all trials of a participant |
| `js/plugin-machine.js` | the jsPsych plugin: one round of the machine, or a page of instructions over it |
| `js/experiment.js` | the timeline, the data that is saved, the upload |
| `css/experiment.css` | the look |
| `lib/` | jsPsych 8.5.0 and three of its plugins, copied from npm |
| `test/check_tasks.js` | checks of `tasks.js` on 6,000 sessions |

## Data

One csv per participant, one row per page or round. The rounds of the task are the rows with
`phase == 'main'` and `mode == 'round'` (300 per participant). All counts start at 0.

| column | content |
|---|---|
| `participant_id`, `study_id`, `session_id` | from Prolific's URL; without it, `participant_id` is a random string |
| `seed` | with `version`, it reproduces every trial: `makeSession(seed, CONFIG)` |
| `run_order` | the run types in the order they were done |
| `version`, `debug`, `start_time` | `version` of `config.js`; opened with `?debug`; start, UTC |
| `n_loads` | how often this browser has opened the study; above 1, the participant has restarted it |
| `bonus_points` | coins at the end, the practice coin included |
| `run`, `block`, `trial`, `trial_in_run`, `trial_in_block` | position of the round |
| `run_type` | `representation`, `reward` or `observation` |
| `machine_color` | the colour of the machine of this run: `violet`, `green` or `orange` |
| `task`, `partition` | the task of the block, and the label of the set of each cell 00, 01, 10, 11 |
| `p_right_00`, `p_right_01`, `p_right_10`, `p_right_11` | P(right light) of each cell (written o_{t-1} o_t) in this block |
| `p_switch` | P(symbol differs from the one before) in this block |
| `obs`, `symbol` | the symbol shown: 0 = `circle`, 1 = `triangle` |
| `prev_obs`, `cell`, `p_right` | the symbol before; the cell `obs + 2 prev_obs`; P(right light) on this round |
| `light` | the light that turned on: `left` or `right` |
| `choice`, `key` | the predicted light, and the key pressed |
| `correct` | `choice == light` |
| `rt` | ms to the key press, from the moment the new symbol starts to come in (it is in place 250 ms later) |
| `bonus` | coins after this round |
| `time_elapsed` | ms from the start of the study to the end of the row |
| `phase`, `mode`, `page`, `trial_type` | what the row is. `phase`: `instructions` or `main`; `mode`: `round` or `page` |
| `forced` | practice rounds: `correct` or `incorrect` |
| `survey_difficulty`, `survey_fun`, `survey_pattern`, `survey_feedback` | the survey row |
| `width`, `height`, `browser`, `os`, `vsync_rate`, ... | the browser-check row |

## Before collecting data

1. For a study with recruited or paid participants, put the consent form approved for it in `js/consent.js`.
   The present one is for an informal pilot.
2. Set `completionUrl` in `js/config.js` if participants come from Prolific (see below).
3. Check the open choices below.

## Hosting, for free

- **Page**: GitHub Pages. Put the content of this folder in a public repository and turn on Pages for its main
  branch. The study is then at `https://<user>.github.io/<repository>/`.
- **Data**: GitHub Pages cannot store data. [DataPipe](https://pipe.jspsych.org) takes the csv from the browser
  and writes it to storage of your own: Google Drive, Zenodo or a Dataverse (it no longer writes to the OSF).
  DataPipe and a Google Drive of 15 GB are free. Connect the storage in DataPipe's account settings, create an
  experiment, turn on "Accept new data", and put its experiment ID in `dataPipeId`. The ID is public in the
  repository, so also turn on DataPipe's data validation and session limit.
- **Prolific**: set the study URL to
  `https://<user>.github.io/<repository>/?PROLIFIC_PID={{%PROLIFIC_PID%}}&STUDY_ID={{%STUDY_ID%}}&SESSION_ID={{%SESSION_ID%}}`
  and put the completion URL of the study in `completionUrl`.

The data are uploaded once, on the last page (`upload` in `js/experiment.js`, a POST to DataPipe's `/api/data/`).
A participant who leaves before it leaves no data. DataPipe's jsPsych extension (`@jspsych/extension-pipe`) can
instead send every trial as it happens; it is not used here.

## Choices made while writing the code

Not discussed. Change them in `js/config.js` if they are wrong.

- **`p_switch` is the probability that the symbol changes.** At 0.25 the symbol mostly repeats, at 0.75 it mostly
  alternates. Every run starts at 0.5; only the second block of the `observation` run has another value.
- **The tasks are drawn at random from all four** (`runTasks`), independently for each participant, without a
  repeat within a session. A `representation` run gets an ordered pair of different tasks (12 pairs).
- **A run is presented as a new machine.** The participant is told that there are 3 machines of 100 rounds, and
  that the next machine is a new one. The change between the blocks of a run is not announced.
- **The chosen side turns dark gray**, not blue as in `prediction-experiment-main`, because blue is the colour of
  a symbol.
- **Timing** is that of `prediction-experiment-main` (500 + 400 + 100 ms), after the 500 ms of the signal.
- **The signal starts at the gears, not at the symbol.** The screen is wired into the same mechanism as the
  lights, but nothing moves from the symbol to the light: the picture says that the symbols and the lights
  belong to one mechanism, without saying that the symbol of this round is what turns the light on. The gears
  look the same after every turn, so they show no state.
- **The tape shows what was shown, and no more.** All its symbols have the same size, and none is marked. The
  symbol drawn before the first trial of a run (`prev_obs` of that trial) is not on it.
- **The colours of the machines are drawn at random** for each participant, after the trials: `makeSession` gives
  the same trials for a seed as it did without colours.
- **The clue sentence says "can"**: on a `merge` machine the symbols tell nothing.
- **Nothing is counterbalanced by hand.** The symbols, the lights and the levels are symmetric in the task space,
  and the levels are assigned at random.
