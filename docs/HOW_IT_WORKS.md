# How the v4 prototype works

This document describes the implementation in `prototypes/v4`. It explains the code as inspected.

## 1. Architecture

The application has a small static-file server and a browser-side simulation:

```text
npm start -> server.js -> Express serves public/ on port 3000
                              |
                              v
                         index.html
                         |-- style.css
                         |-- app.js -> procedures/*.json and images/*
                         `-- tour.js -> neutral interface preview
```

`server.js` uses `express.static(path.join(__dirname, "public"))`. It does not evaluate maintenance actions, store participant sessions or receive exported logs. `package.json` maps `npm start` to `node server.js`.

`index.html` supplies the main menu, two-panel workspace, controls and dialogs. It loads `app.js` before `tour.js`. `style.css` controls presentation. `app.js` loads procedure data and manages task state, interactions, photos, feedback and logging. `tour.js` manages onboarding separately.

## 2. State-machine approach

The state machine is implemented with state variables, guards and event handlers in plain JavaScript, not a dedicated state-machine library.

The central flow is:

```text
Menu -> procedure loading -> Ready -> Start -> Running
                                             |  ^
                                             v  |
                                             Paused
Running -> Completed / Aborted
Running -> Start again -> old session Restarted + new Running session
```

Image loading and a safety dialog additionally gate interaction. Completed-action review is a separate navigation context in Interactive guide, not another attempt.

Key variables:

| State | Purpose |
| --- | --- |
| `steps` | Normalised procedure steps and their substeps. |
| `currentStep`, `currentSubstep` | Current position, using zero-based indices. |
| `mode` | `manual` or `guide`; fixed during a run. |
| `isRunning`, `isPaused` | Whether an attempt is active and paused. |
| `imageReady` | Prevents clicks before the action photo has loaded. |
| `clickedZones` | Set of distinct target polygons clicked for the current action. |
| `actionList` | Flat ordered list mapping action indices to step/substep pairs. |
| `frontier` | First unconfirmed action in Interactive guide. Earlier actions are review history. |
| `actionProgress` | Saved clicked-zone state for guide actions. |
| `acknowledgedHazards` | Guide actions whose safety notice has been acknowledged. |
| `sessions`, `session` | All page-lifetime attempts and the currently referenced session. |

An action is a substep, not necessarily a whole numbered step. `actionDone()` compares the number of clicked distinct zones with the current action's polygon count.

`canClick()` requires an active, unpaused run, a ready image and no blocking hazard or tour. In Guide it also disallows action clicks while reviewing history or after all current targets have been clicked. These guards prevent UI events from advancing an invalid state.

## 3. Loading a procedure

`loadProcedure(url)` fetches the JSON selected by a main-menu button. `normalizeSteps()` checks that steps/substeps exist and have text and polygon strings, validates selected optional field types and normalises legacy forms. This is structural validation, not proof that the instructions are safe or the polygon geometry is accurate.

It then builds `actionList`, resets navigation/progress, reads procedure image settings and displays the workspace. Image preloading starts in the background. A `procedure-ready` event allows onboarding to react after a procedure is available.

Request counters prevent stale procedure or image responses from overwriting newer selections. Failures are reported rather than silently proceeding.

## 4. Procedure JSON

Files live in `public/procedures/`. A representative format is:

```json
{
  "id": "example",
  "title": "Example procedure",
  "imagesDir": "images/",
  "defaultImage": "full_case.jpg",
  "completionImage": "full_case.jpg",
  "steps": [
    {
      "id": 1,
      "title": "Select the example component.",
      "substeps": [
        {
          "text": "Select the example component on Hardware.",
          "target": "example-component",
          "partName": "example component",
          "image": "full_case.jpg",
          "polygons": ["100,100 200,100 200,200 100,200"],
          "hazard": false,
          "currentOnly": true
        }
      ]
    }
  ]
}
```

This is illustrative data, not a supplied runnable procedure or a real maintenance instruction.

- `id` identifies a procedure; `title` labels it. Missing image settings fall back to `images/` and `full_case.jpg` in the loader.
- A step groups one or more sequential `substeps`.
- `text` is the action instruction. `target` identifies the part, and `partName` supplies a readable name for feedback.
- `image` specifies the photo for the action. Its polygon coordinates must match that photo's coordinate system.
- Each `polygons` entry is an SVG point string. Every distinct polygon must be clicked for a multi-zone action; clicking one repeatedly does not complete the others.
- `hazard: true` enables a safety notice. `hazardText` supplies its wording, falling back to the action text if absent.
- `currentOnly: true` means the action's polygons are only created as click areas when that action is current. This helps keep large or overlapping regions from intercepting unrelated clicks.

The current RAM procedure splits removal and insertion into separate per-module substeps. The image sequence supplies visual states; the application is not manipulating a 3D hardware model.

## 5. Photos and clickable areas

`showAction(si, ui)` selects the action, clears stale areas and loads its photo. Only the successful load callback enables interaction, sets both image views and matches the SVG `viewBox` to the photo's natural dimensions. On failure it reports an image error and does not leave old click areas active.

`createClickAreas(width, height)` builds the right-hand Hardware SVG in layers:

1. A photo-sized rectangle for clicks outside every part region.
2. Non-current action polygons, except those marked `currentOnly`.
3. The current action's polygons on top.

Thus click classification is based on the configured regions and their stacking, not computer vision or recognition of physical components. Non-current regions come from procedure definitions and are not an exhaustive segmentation of the visible photo.

`handleAreaClick()` distinguishes the current action from another action's region. A new correct zone is recorded; another action's region increments `wrong_part`; a repeated correct zone is logged as `repeat_click` without another completion. `handleMissClick()` records `miss` for the background region and includes coordinates transformed into SVG space.

`createGuideAreas()` draws the current target only in the left reference photo. `refreshGuideStyles()` marks clicked targets as done. `fitScenes()` keeps Guide and Hardware photo sizing aligned as the layout changes.

## 6. Differences between modes

| Behaviour | Manual | Interactive guide |
| --- | --- | --- |
| Instructions | Complete static written procedure | Current substep and highlighted photo |
| Task actions | Click Hardware on the right | Click Hardware on the right |
| Advancement | Automatic after all action zones are clicked | Explicit Next/Finish confirmation |
| Error message | Generic | Identifies the clicked/required part where applicable |
| Safety notice | Text in the manual | Blocking dialog requiring Done |
| Review and redo | No guide navigation | Back, history Next and Redo |
| Task list | Not displayed | Slide-out progress reference |

Both modes enforce the encoded action order internally. The Manual does not reveal the current position through a progress checklist even though the simulation still tracks it.

## 7. Confirmation, review and Redo

In Guide, completing all target clicks enables Next. `confirmAction()` logs confirmation/completion, advances `frontier`, updates completed steps and loads the next action. The last confirmation finishes the procedure.

`goBack()` moves into already completed history. `isReviewing()` is true when the viewed action is before `frontier`; history is read-only. Next in history moves forward without performing the action again.

`redoAction()` moves `frontier` back to the viewed action and removes saved zone progress and hazard acknowledgements from that action onward. Those actions must then be completed again. Historical log events and accumulated errors remain intact.

The task drawer reports completed/current/remaining steps. `setTaskDrawer()` controls visibility, focus and open/close events. It is not a jump-ahead mechanism, and it closes when another action is shown.

## 8. Safety and run controls

`showHazard()` displays the current action's notice in Guide and blocks the workspace. Acknowledging Done records `hazard_acknowledged` with `responseMs`; it records acknowledgement of the notice, not physical compliance with a precaution. Manual displays warnings inline instead.

Start creates a session. Starting again while running closes the old session as `restarted` and creates a fresh attempt. Pause/Resume toggles the pause state. End run temporarily blocks task interaction while confirmation is open; accepting closes the attempt as `aborted`, while cancelling restores the prior pause state. Successful completion closes it as `completed`.

Mode changes and returning to the main menu are blocked during a run. Safety acknowledgement is required before the blocked controls can be used.

## 9. Neutral page tour

`tour.js` creates an inert cloned workspace with neutral rectangles A, B and C instead of the maintenance procedure. Preview IDs and ARIA references are remapped so they do not conflict with live controls. The walkthrough demonstrates both modes and their controls; it is not an interactive practice trial.

The tour has its own entries, index and preview rendering. It does not call task click handlers or create session events. A sessionStorage marker tracks whether onboarding has been seen for the tab session, with an in-memory fallback if storage is unavailable. Page tour allows replay outside a running attempt. Closing or skipping it restores focus to the live page without changing task progress.

## 10. Logging and JSON export

`logEvent(event, details)` writes only while a session has status `running`. Common event fields are:

- `event`, `mode`, `elapsedMs`;
- `stepIndex`, `stepId`, `substepIndex`, `actionIndex`;
- event-specific information such as clicked region, error kind or response time.

Relevant events include `procedure_start`, `substep_enter`, `substep_ready`, `correct_click`, `repeat_click`, `wrong_click`, `substep_complete`, `step_complete`, `step_confirmed`, `step_back`, `history_next`, `step_redo`, `pause`, `resume`, `hazard_shown`, `hazard_acknowledged`, `image_error`, `task_list_open` and `task_list_close`.

`closeSession(status)` records the terminal event (`procedure_complete`, `procedure_abort` or `procedure_restart`) and adds `endedAt`, `durationMs`, `errors` and `errorsByKind`. An active session has not yet received all those final summary fields.

`exportLogs()` constructs this top-level shape:

```text
schemaVersion: 6
prototypeVersion: "v4"
exportedAt: ISO timestamp
procedures: loaded procedure definitions with source URLs
timing: explanatory string about timing/indices
errorKinds: definitions of wrong_part and miss
sessions: array of attempts and their events
```

Each exported file includes a `schemaVersion` field identifying the structure of the log format produced by the prototype.

Export uses a browser Blob and temporary object URL to download `procedure-log-<timestamp>.json`. It does not upload data to the Express server. Sessions survive returning to the main menu, but not a page reload or close. A beforeunload handler requests a browser warning; it is not persistence.

### Timing and event notes

`elapsedMs` uses a monotonic performance timer relative to the run start. Pauses, loading, safety dialogs and end-confirmation time are included. `substep_enter` and `substep_ready` record when an action was entered and when its photo became ready.

Redo and history navigation create repeated visits to an action. Hazard acknowledgement time records the response to the dialog, not verified safe behaviour, and Manual has no matching hazard-acknowledgement dialog event.

## 11. Scope and provenance

The machine, action recognition and visual states are scripted screen simulations.

Implementation code and this documentation were generated/drafted with Perplexity under the implementation lead's direction. The lead supplied the concept, state-machine approach and desired behaviour, adjusted JSON click zones and manually checked the resulting interface. See the root README for the AI-use statement.
