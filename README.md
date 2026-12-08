# One Step at a Time

An HCI coursework prototype comparing a written Manual with an Interactive guide for simulated PC maintenance. Users replace RAM or a graphics card by clicking parts in photographs rather than working on physical hardware.

The current working prototype is `prototypes/v4`. This is a research prototype, not a validated guide for repairing a real computer.

## Features

Both modes share a clickable Hardware panel on the right:

- **Manual:** the left panel shows the complete written procedure, including safety notices. Correct actions advance automatically. Error feedback is generic.
- **Interactive guide:** the left panel shows the current instruction and a highlighted reference photo. Users click the matching part on Hardware, then confirm each substep with Next (Finish on the last substep). This mode also provides a slide-out task list, Back/Redo controls, more specific error feedback and blocking safety dialogs.

The guide photo is not clickable. Hardware has no target highlight in either mode. A neutral page tour explains both modes without recording a task attempt.

The project investigates whether step-by-step visual guidance can support task performance compared with a manual. This README describes the implementation, not evidence that either condition performs better.

## Requirements and tested environment

- Node.js and npm for the local server.
- A browser. Manual development checks were performed in Firefox on Ubuntu, on personal and laboratory machines. Other browsers are not claimed as tested.
- Internet access for the initial dependency installation and, if using nodeenv, downloading Node.js.

Reported environments:

| Environment | Operating system | Node.js | npm | Firefox |
| --- | --- | --- | --- | --- |
| Development machine | Ubuntu | 26.13.0 | 11.20.0 | 157.0.1 |
| Laboratory machine (via nodeenv) | Ubuntu | 26.14.0 | 11.21.3 | 161.0 |

These are the versions reported as used, not minimum requirements or a guarantee of compatibility with other versions.

Python 3, pip and working `venv` support are needed only for the optional laboratory setup below, not for running the application itself.

Dependencies are declared in `prototypes/v4/package.json`; `package-lock.json` records dependency resolution. No compilation or frontend build step is required.

## Install and run

Starting in the repository root, with Node.js and npm available:

```bash
cd prototypes/v4
npm install
npm start
```

Open `http://localhost:3000` in the browser. Keep the terminal running; press Ctrl+C to stop the server.

Expected terminal output:

```text
Server is listening on port 3000...
```

The browser should show the One Step at a Time main menu with Replace RAM and Replace graphics card. Express serves the files in `prototypes/v4/public/`; the maintenance simulation runs in the browser.

### Laboratory setup without a system-wide Node.js installation

The implementation lead used Python and nodeenv to set up a local Node.js environment on an Ubuntu laboratory machine. The following instructions place both environments inside `prototypes/v4`:

```bash
cd prototypes/v4
python3 -m venv .venv
source .venv/bin/activate
python -m pip install nodeenv
nodeenv --node=lts --prebuilt .nodeenv
source .nodeenv/bin/activate
node --version
npm --version
command -v node
npm install
npm start
```

These activation commands are for Bash-compatible shells. `command -v node` should identify the executable inside `.nodeenv/bin/`.

The `lts` selector is not a fixed version and may resolve differently when the commands are repeated. The laboratory environment used for testing was reported as Node.js 26.14.0 with npm 11.21.3; record the actual versions printed by your installation.

For subsequent launches, from the repository root:

```bash
cd prototypes/v4
source .nodeenv/bin/activate
npm start
```

After stopping the server, `deactivate_node` exits the Node.js environment. If the Python environment is also active, `deactivate` exits it.

The `.venv/`, `.nodeenv/` and `node_modules/` directories are local setup artefacts, not source files, and are excluded through `.gitignore`. If Python reports missing `venv`/`ensurepip` support or downloads are blocked, assistance from the lab administrator may be needed.

## Use the application

1. Select Replace RAM or Replace graphics card.
2. Follow or skip the neutral page tour. It can be replayed using Page tour while no attempt is running.
3. Choose Manual or Interactive guide before pressing Start. Mode switching is locked during an attempt.
4. Perform actions by clicking the relevant areas on Hardware, on the right. Some substeps require multiple distinct target clicks.
5. In Interactive guide, press Next after completing every substep. Back reviews completed actions; Redo resets the viewed action and everything after it. The task list is informational and does not allow skipping ahead.
6. Use Pause/Resume for a break. Pressing Start again restarts an active attempt; End run asks for confirmation before aborting it.
7. Complete or end the attempt, then use Export log to download JSON. You can return to the menu and collect further attempts before exporting.

Export before refreshing or closing the page: attempt data is held in browser memory, not persisted by the server.

## Repository layout

This tree describes the working prototype. It is not an inventory of all repository content.

```text
README.md
prototypes/
  v4/
    package.json
    package-lock.json
    server.js
    public/
      index.html
      app.js
      style.css
      tour.js
      procedures/
        ram.json
        gpu.json
      images/            # Maintenance simulation photographs
```

Earlier prototypes (v1 to v3.1) are development iterations kept in `prototypes/`, all implemented with Perplexity. v1 provided the clickable-zone procedure (loaded from `raw.json`) with hazard warnings and error counting. v2 added a secondary distraction task, blocking safety warnings, a task list and log export. v3 and v3.1 added the procedure menu with RAM and GPU replacement, the Manual and Interactive guide modes, and the confirm-then-Next flow with Back and Redo. v4 is the current version: it simplifies the layout into two equal panels, adds a slide-out task list, gives each RAM module its own step, and adds the page tour in `tour.js`. The secondary task is not part of v4.

## Log export

Export log downloads a file named `procedure-log-<timestamp>.json`. It contains export metadata, the procedure definitions loaded during the page lifetime and collected sessions. Session events record actions, errors, navigation, pauses and other interactions.

Interpretation details of the implementation:

- `elapsedMs` and completed-session `durationMs` include pauses and image-loading time; they are not automatically adjusted active-task times.
- Event indices are zero-based; `stepId` preserves the identifier from the procedure JSON.
- Session outcomes distinguish `completed`, `aborted` and `restarted`; a session exported while active can still be `running`.
- Redo changes current progress but does not erase historical events or errors.
## Evaluation

We compared two instruction formats, a text **Manual** and an **Interactive guide**, using two simulated PC maintenance tasks: **Replace RAM** and **Replace graphics card**.

### Study design

We used a within-subject design with 8 participants: each participant used both formats, one for each task. Each participant followed one of four protocols, which set the order of the formats and tasks. Each protocol was used for 2 participants.

| Protocol | First task | Second task |
|---|---|---|
| A | Replace RAM with the Manual | Replace graphics card with the Interactive guide |
| B | Replace RAM with the Interactive guide | Replace graphics card with the Manual |
| C | Replace graphics card with the Manual | Replace RAM with the Interactive guide |
| D | Replace graphics card with the Interactive guide | Replace RAM with the Manual |

This balanced the order:

- 4 participants started with the Manual and 4 started with the Interactive guide.
- 4 participants started with Replace RAM and 4 started with Replace graphics card.

Before the two tasks, participants practised with both formats. Practice runs are not included in the results.

We used two questionnaires:

- **NASA Task Load Index (NASA-TLX):** measures workload. Participants filled in an adapted Raw NASA-TLX after each task.
- **System Usability Scale (SUS):** measures usability. Participants filled it in once, about the Interactive guide only.

### Summary

| Questionnaire | What it covers | Responses | Result |
|---|---|---|---|
| SUS (higher is better) | Interactive guide | 8 | **62.5 / 100**, below the common benchmark of 68 |
| NASA-TLX (lower is better) | All tasks, both formats combined | 16 | **29.9 / 100**, fairly low workload |

#### Usability of the Interactive guide (SUS)

- Usability is "OK" but needs improvement. The SUS score is not a percentile.
- Opinions differed widely: 3 of the 8 participants gave the guide a SUS score of 90 or more, while the other 5 gave it less than 60.
- The best-rated SUS statements were about how well the functions were integrated, low complexity and quick learning (68.8 out of 100 each).
- The worst-rated SUS statements were about wanting to use the guide frequently and how much participants had to learn before starting (56.3 out of 100 each).

#### Workload across both formats (NASA-TLX)

- Effort had the highest workload score (37.5 out of 100). In 5 of 16 responses, participants had to work hard or extremely hard.
- In only 8 of 16 responses did participants complete the task with no more than small problems.
- Physical demand had the lowest workload score (18.8 out of 100).

#### Recommendations

1. Hold short follow-up interviews to find out what makes the Interactive guide hard to use.
2. Consider adding a quick-start tutorial.
3. Test again after the changes.

### Anonymised user testing results

Results are shown only as combined figures to protect participants' anonymity.

#### SUS: Interactive guide

*How much do you agree with each statement about the Interactive guide?* (8 responses)

| # | Statement | Type | Average (1–5) | Score /100 |
|---|---|---|---|---|
| 1 | I think that I would like to use the Interactive guide frequently. | Positive | 3.25 | 56.3 |
| 2 | I found the Interactive guide unnecessarily complex. | Negative | 2.25 | 68.8 |
| 3 | I thought the Interactive guide was easy to use. | Positive | 3.38 | 59.4 |
| 4 | I think that I would need the support of a technical person to be able to use the Interactive guide. | Negative | 2.50 | 62.5 |
| 5 | I found the various functions in the Interactive guide were well integrated. | Positive | 3.75 | 68.8 |
| 6 | I thought there was too much inconsistency in the Interactive guide. | Negative | 2.38 | 65.6 |
| 7 | I would imagine that most people would learn to use the Interactive guide very quickly. | Positive | 3.75 | 68.8 |
| 8 | I found the Interactive guide very cumbersome to use. | Negative | 2.63 | 59.4 |
| 9 | I felt very confident using the Interactive guide. | Positive | 3.38 | 59.4 |
| 10 | I needed to learn a lot of things before I could get going with the Interactive guide. | Negative | 2.75 | 56.3 |
| | **Overall** | | | **62.5** |

<details>
<summary>Response distribution and scoring method</summary>

**Response distribution**

"Disagree" and "Agree" include the "Strongly" responses. For statements 2, 4, 6, 8 and 10, disagreeing is the good result.

| # | Disagree | Neutral | Agree |
|---|---|---|---|
| 1 | 12.5% | 50% | 37.5% |
| 2 | 50% | 37.5% | 12.5% |
| 3 | 37.5% | 25% | 37.5% |
| 4 | 50% | 12.5% | 37.5% |
| 5 | 0% | 37.5% | 62.5% |
| 6 | 50% | 50% | 0% |
| 7 | 12.5% | 25% | 62.5% |
| 8 | 50% | 12.5% | 37.5% |
| 9 | 37.5% | 0% | 62.5% |
| 10 | 50% | 12.5% | 37.5% |

**Scoring method**

Each answer was given a number from 1 (Strongly disagree) to 5 (Strongly agree). Scores out of 100 were then calculated as follows:

- Positive statements: (average − 1) ÷ 4 × 100
- Negative statements: (5 − average) ÷ 4 × 100
- Overall: average of the 10 statement scores

</details>

#### NASA-TLX: both formats combined

The table shows all six NASA-TLX ratings (16 responses each). In the questionnaire, these are questions 7–12. Questions 1–6 are not workload ratings: 1–4 cover age and consent, and 5–6 record the format and task (8 responses for each format and each task).

Answer options are scored 0, 25, 50, 75 and 100, then averaged. **Lower is better.**

| Rating | Responses per option (best to worst) | Score /100 |
|---|---|---|
| Mental demand | 3, 6, 5, 2, 0 | 34.4 |
| Physical demand | 7, 6, 3, 0, 0 | 18.8 |
| Time pressure | 4, 7, 4, 1, 0 | 28.1 |
| Performance (0 = full success) | 3, 5, 6, 2, 0 | 35.9 |
| Effort | 3, 8, 0, 4, 1 | 37.5 |
| Frustration | 7, 4, 3, 2, 0 | 25.0 |
| **Overall** | | **29.9** |




## Development checks and limitations

The implementation lead manually checked the interface and behaviour against requirements during development in Firefox on Ubuntu, on personal and laboratory machines, and adjusted clickable regions in the procedure JSON. These development checks are distinct from the participant study, which is covered by the evaluation lead.

There is no automated test suite; `npm test` is not implemented.

The application simulates maintenance using predefined procedure data, photographs and click regions. It does not detect physical work or verify that real safety precautions were performed.

The local Express server serves static files only; it has no session database or log-upload endpoint. Changing photos or their framing can require recalibrating polygon coordinates.

## AI-use statement

This statement covers the implementation lead's prototype implementation and this README.

Perplexity was the only AI assistant used by the implementation lead. The lead developed the concept and intended behaviour, including the state-machine approach, and supplied the implementation ideas and requested changes. All implementation code, in every prototype version (v1, v2, v3, v3.1 and v4), was generated through Perplexity rather than manually authored by the implementation lead. The lead manually adjusted/debugged clickable-zone coordinates in the procedure JSON files and manually tested the resulting interface and behaviour against requirements.

AI-generated implementation files in v4 include:

- `prototypes/v4/server.js`
- `prototypes/v4/public/app.js`
- `prototypes/v4/public/tour.js`
- `prototypes/v4/public/index.html`
- `prototypes/v4/public/style.css`

The same applies to the corresponding files in earlier versions. The procedure JSON files were AI-assisted, with click regions manually adjusted by the implementation lead. The dependency lockfile is generated tooling output, not manually authored application code.

This README was drafted using Perplexity from the supplied source files and coursework briefs. Local environment setup instructions were also prepared with Perplexity assistance.
