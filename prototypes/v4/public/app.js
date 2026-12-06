// One Step at a Time v3: two conditions (Manual / Interactive guide) sharing
// one hardware simulation. All UI text and comments are intentionally in English.
let IMAGES_DIR = "images/";
let COMPLETION_IMAGE = "full_case.jpg"; // Final photo inside images/; change this filename.
let DEFAULT_IMAGE = "full_case.jpg";

// Error pop-up texts. Manual keeps a generic message; the guide explains.
const MANUAL_ERROR_TEXT = "Wrong part. Try again.";
const GUIDE_MISS_TEXT = (a) => `Nothing to do there. Find the ${partName(a)} highlighted in the guide on the left.`;
const GUIDE_WRONG_TEXT = (clicked, a) => `This is the ${partName(clicked)}. For this step, use the ${partName(a)} highlighted in the guide on the left.`;

const $ = id => document.getElementById(id);
const SVG_NS = "http://www.w3.org/2000/svg";
const instructionEl = $("instruction"), feedbackEl = $("feedback");
const clickAreasEl = $("clickAreas"), machineImg = $("machine"), overlayEl = $("overlay");
const guideImg = $("guideImg"), guideOverlay = $("guideOverlay"), guideAreasEl = $("guideAreas");
const startBtn = $("startBtn"), backBtn = $("backBtn"), pauseBtn = $("pauseBtn");
const nextBtn = $("nextBtn"), redoBtn = $("redoBtn"), reviewStatus = $("reviewStatus");
const endBtn = $("endBtn"), menuBtn = $("menuBtn");
const exportBtn = $("exportBtn"), warningEl = $("errorWarning");
const tabButtons = [$("tabManual"), $("tabGuide")];

let mode = "manual"; // "manual" | "guide"; fixed for the duration of a run.
// Current procedure and run state.
let steps = [], procedureTitle = "";
let currentStep = 0, currentSubstep = 0;
let isRunning = false, isPaused = false, imageReady = false;
let errors = 0, clickedZones = new Set();
const sessions = [];
let session = null, sessionStart = 0;
let warningTimer, imageRequest = 0;
let procedureId = "", procedureRequest = 0;
const procedureCatalog = {};
// frontier is the first unconfirmed action. Earlier actions are read-only history.
let actionList = [], frontier = 0;
const actionProgress = new Map();
const acknowledgedHazards = new Set();
let navigationLocked = false, navigationTimer;
const IDLE_GUIDE_TEXT = "Guide highlights the target. Perform actions on Hardware (right).";
let drawerOpen = false;
function actionIndex() {
  return actionList.findIndex(p => p.si === currentStep && p.ui === currentSubstep);
}
function isReviewing() { return mode === "guide" && actionIndex() < frontier; }
function actionDone() { return clickedZones.size === currentAction().polygons.length; }
function syncCompletedSteps() {
  completedSteps.clear();
  steps.forEach((step, si) => {
    if (actionList.filter(p => p.si === si).every(p => actionList.indexOf(p) < frontier)) completedSteps.add(si);
  });
}
function renderNavigation() {
  const active = mode === "guide" && isRunning;
  const blocked = !active || isPaused || hazardOpen || $("tourDialog").open || !imageReady || navigationLocked;
  backBtn.disabled = blocked || actionIndex() <= 0;
  nextBtn.disabled = blocked || (!isReviewing() && !actionDone());
  redoBtn.disabled = blocked || !isReviewing();
  redoBtn.style.visibility = active && isReviewing() ? "visible" : "hidden";
  nextBtn.textContent = active && actionIndex() === actionList.length - 1 ? "Finish" : "Next";
  reviewStatus.textContent = !active ? IDLE_GUIDE_TEXT : isReviewing()
    ? `Viewing completed step ${currentStep + 1}.${currentSubstep + 1}. Redo resets this and all later substeps.`
    : actionDone() ? "Action completed. Press Next to confirm." : "Click the matching part on the right, then press Next.";
  reviewStatus.classList.toggle("reviewing", active && isReviewing());
}
function lockNavigation() {
  clearTimeout(navigationTimer); navigationLocked = true; renderNavigation();
  navigationTimer = setTimeout(() => { navigationLocked = false; renderNavigation(); }, 400);
}
function visitAction(index) {
  const p = actionList[index]; showAction(p.si, p.ui);
}

function partName(a) {
  return a.partName || (a.target ? a.target.replace(/-/g, " ") : "correct part");
}

// ---------- Safety warning dialog (Interactive guide only) ----------
const hazardDialog = $("hazardDialog"), doneBtn = $("hazardDone");
let hazardOpen = false, hazardShownAt = 0, previousFocus = null;
function showHazard(a) {
  setTaskDrawer(false, false);
  hazardOpen = true; hazardShownAt = performance.now();
  previousFocus = document.activeElement;
  $("hazardText").textContent = a.hazardText || a.text;
  $("workspace").inert = true;
  hazardDialog.showModal(); doneBtn.focus();
  renderNavigation();
  logEvent("hazard_shown", { text: a.hazardText || a.text });
}
doneBtn.addEventListener("click", function acknowledgeHazard() {
  logEvent("hazard_acknowledged", { responseMs: Math.round(performance.now() - hazardShownAt) });
  acknowledgedHazards.add(actionIndex());
  hazardOpen = false; hazardDialog.close(); $("workspace").inert = false;
  renderNavigation();
  if (previousFocus && previousFocus.isConnected) previousFocus.focus();
});
hazardDialog.addEventListener("cancel", e => e.preventDefault());

// ---------- Tabs ----------
// Switching is only allowed while no run is active, so one log session
// always belongs to exactly one condition.
function setMode(next) {
  if (isRunning || $("tourDialog").open || next === mode) return;
  mode = next;
  $("workspace").dataset.mode = mode;
  tabButtons.forEach(b => b.setAttribute("aria-selected", String(b.dataset.mode === mode)));
  resetLeftSide();
  renderTabs(); fitScenes();
}
function renderTabs() {
  endBtn.disabled = !isRunning;
  $("tourBtn").disabled = isRunning || hazardOpen || !steps.length;
  $("tourBtn").title = isRunning ? "Finish or end the run before replaying the tour." : "Replay the tour of both modes";
  menuBtn.disabled = isRunning;
  renderNavigation();
  tabButtons.forEach(b => { b.disabled = isRunning; });
  $("tabHint").textContent = isRunning ? "Tabs are locked during a run. Finish or use End run to switch." : "";
}
tabButtons.forEach(b => b.addEventListener("click", () => setMode(b.dataset.mode)));

// Before Start: no instructions, no highlights, neutral photos.
function resetLeftSide() {
  setTaskDrawer(false, false);
  $("workspace").classList.remove("guide-photo-visible");
  taskListStarted = false; completedSteps.clear(); renderTaskList();
  $("manualList").hidden = true; $("manualPlaceholder").hidden = false;
  guideAreasEl.replaceChildren();
  instructionEl.textContent = "Press Start to begin.";
  if (!isRunning) {
    setPhoto(guideImg, guideOverlay, IMAGES_DIR + DEFAULT_IMAGE);
    setPhoto(machineImg, overlayEl, IMAGES_DIR + DEFAULT_IMAGE);
    clickAreasEl.replaceChildren();
    if (steps.length) feedbackEl.textContent = `${procedureTitle} — ready to start.`;
  }
}

// ---------- Manual (static text, no progress state) ----------
function renderManual() {
  const list = $("manualList");
  list.replaceChildren();
  steps.forEach(step => {
    const item = document.createElement("li");
    const title = document.createElement("span");
    title.textContent = step.title || step.substeps[0].text;
    item.appendChild(title);
    if (step.substeps.length > 1) {
      // Sequential substeps are listed so the required order is stated in the text.
      const sub = document.createElement("ol");
      step.substeps.forEach(a => {
        const li = document.createElement("li");
        li.textContent = a.text;
        sub.appendChild(li);
      });
      item.appendChild(sub);
    }
    step.substeps.filter(a => a.hazard).forEach(a => {
      // Hazards are plain text here: no dialog in the Manual condition.
      const w = document.createElement("span");
      w.className = "manual-warning";
      w.textContent = `Warning: ${a.hazardText || a.text}`;
      item.appendChild(w);
    });
    list.appendChild(item);
  });
  $("manualPlaceholder").hidden = true;
  list.hidden = false;
  list.parentElement.scrollTop = 0;
}

// Checklist state describes the current attempt, not historical log events.
// It is only shown in the Interactive guide condition.
let taskListStarted = false;
const completedSteps = new Set();
function resetTaskList() {
  taskListStarted = true;
  completedSteps.clear();
  renderTaskList();
}
function renderTaskList() {
  const panel = $("taskListPanel"), list = $("taskList");
  panel.hidden = !taskListStarted;
  $("taskToggle").disabled = !taskListStarted;
  if (!taskListStarted) { setTaskDrawer(false, false); return; }
  list.replaceChildren();
  steps.forEach((step, index) => {
    const item = document.createElement("li");
    const done = completedSteps.has(index);
    const active = isRunning && index === currentStep;
    item.className = `task-item${done ? " completed" : ""}${active ? " current" : ""}`;
    if (active) item.setAttribute("aria-current", "step");
    const mark = document.createElement("span");
    mark.className = "task-mark";
    mark.textContent = done ? "✓" : String(index + 1);
    mark.setAttribute("aria-hidden", "true");
    const text = document.createElement("span");
    text.textContent = step.title || step.substeps[0].text || `Step ${index + 1}`;
    const status = document.createElement("span");
    status.className = "sr-only";
    status.textContent = done ? "Completed: " : active ? "Current: " : "Not completed: ";
    item.append(mark, status, text);
    list.appendChild(item);
  });
  $("taskListProgress").textContent = `Completed: ${completedSteps.size} / ${steps.length} · Remaining: ${steps.length - completedSteps.size}`;
}

// Normalize once so rendering does not need separate legacy/new branches.
// ---------- Procedure data validation ----------
function normalizeSteps(raw) {
  if (!Array.isArray(raw) || !raw.length) throw new Error("steps must be a non-empty array.");
  return raw.map((step, i) => {
    const actions = step.substeps === undefined ? [step] : step.substeps;
    if (!Array.isArray(actions) || !actions.length) throw new Error(`Step ${i + 1}: empty substeps.`);
    return { id: step.id ?? i + 1, title: step.title || step.text || "",
      substeps: actions.map((a, j) => {
        if (!a || typeof a.text !== "string" || !a.text.trim()) throw new Error(`Step ${i + 1}/${j + 1}: missing text.`);
        const polygons = a.polygons || (a.polygon ? [a.polygon] : null);
        if (!Array.isArray(polygons) || !polygons.length || polygons.some(p => typeof p !== "string" || !p.trim())) {
          throw new Error(`Step ${i + 1}/${j + 1}: invalid polygons.`);
        }
        if (a.currentOnly !== undefined && typeof a.currentOnly !== "boolean") throw new Error("currentOnly must be true or false.");
        if (a.image !== undefined && (typeof a.image !== "string" || !a.image.trim())) throw new Error("image must be a filename.");
        if (a.hazard !== undefined && typeof a.hazard !== "boolean") throw new Error("hazard must be true or false.");
        if (a.hazardText !== undefined && (typeof a.hazardText !== "string" || !a.hazardText.trim())) throw new Error("hazardText must be non-empty text.");
        if (a.partName !== undefined && (typeof a.partName !== "string" || !a.partName.trim())) throw new Error("partName must be non-empty text.");
        return { ...a, polygons, currentOnly: a.currentOnly === true };
      })
    };
  });
}
function currentAction() { return steps[currentStep].substeps[currentSubstep]; }

// Timestamps include pauses and loading. Separate events allow their subtraction.
// All indices are zero-based; stepId preserves the procedure's own identifier.
// ---------- Session logging ----------
function logEvent(event, details = {}) {
  if (!session || session.status !== "running") return;
  session.events.push({ event, mode, elapsedMs: Math.round(performance.now() - sessionStart),
    stepIndex: currentStep, stepId: steps[currentStep].id,
    substepIndex: currentSubstep, actionIndex: actionIndex(), ...details });
}
function closeSession(status) {
  if (!session || session.status !== "running") return;
  logEvent(({ completed: "procedure_complete", restarted: "procedure_restart", aborted: "procedure_abort" })[status], { errors });
  session.status = status;
  session.endedAt = new Date().toISOString();
  session.durationMs = Math.round(performance.now() - sessionStart);
  session.errors = errors;
  session.errorsByKind = {
    wrongPart: session.events.filter(e => e.event === "wrong_click" && e.kind === "wrong_part").length,
    miss: session.events.filter(e => e.event === "wrong_click" && e.kind === "miss").length
  };
}

function hideWarning() {
  clearTimeout(warningTimer);
  warningEl.hidden = true;
  warningEl.textContent = "";
}
// One non-modal toast; subsequent errors replace it and reset its timeout.
function showWarning(message) {
  clearTimeout(warningTimer);
  warningEl.textContent = message;
  warningEl.hidden = false;
  warningTimer = setTimeout(hideWarning, 3000);
}

// ---------- Procedure menu and loading ----------
async function loadProcedure(url) {
  const request = ++procedureRequest;
  startBtn.disabled = true;
  $("menuStatus").textContent = "Loading procedure...";
  document.querySelectorAll("[data-procedure]").forEach(b => b.disabled = true);
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not load ${url} (${response.status}).`);
    const data = await response.json();
    if (request !== procedureRequest) return;
    const nextSteps = data.draft === true ? [] : normalizeSteps(data.steps);
    ++imageRequest;
    steps = nextSteps;
    actionList = steps.flatMap((step, si) => step.substeps.map((a, ui) => ({ si, ui })));
    frontier = 0; actionProgress.clear(); acknowledgedHazards.clear();
    procedureId = data.id || url;
    procedureTitle = data.title || "Procedure";
    IMAGES_DIR = data.imagesDir || "images/";
    if (!IMAGES_DIR.endsWith("/")) IMAGES_DIR += "/";
    DEFAULT_IMAGE = data.defaultImage || "full_case.jpg";
    COMPLETION_IMAGE = data.completionImage || DEFAULT_IMAGE;
    procedureCatalog[procedureId] = { ...data, source: url };
    currentStep = 0; currentSubstep = 0; errors = 0;
    isRunning = false; isPaused = false; imageReady = false;
    clickedZones.clear(); hideWarning(); resetLeftSide();
    $("manualList").replaceChildren();
    $("procedureHeading").textContent = procedureTitle;
    $("mainMenu").hidden = true; $("workspace").hidden = false;
    startBtn.disabled = !steps.length;
    if (!steps.length) {
      const message = data.draftMessage || "This procedure is not ready yet.";
      $("manualPlaceholder").textContent = message;
      $("guidePlaceholder").textContent = message;
      feedbackEl.textContent = message;
    } else {
      $("manualPlaceholder").textContent = "Press Start to show the instructions.";
      $("guidePlaceholder").textContent = "Press Start to show the instructions.";
      preloadImages();
    }
    renderTabs(); fitScenes();
    $("procedureHeading").focus();
    $("menuStatus").textContent = "";
    if (steps.length) window.dispatchEvent(new Event("procedure-ready"));
  } catch (error) {
    if (request !== procedureRequest) return;
    console.error(error);
    $("menuStatus").textContent = error.message;
  } finally {
    if (request === procedureRequest) document.querySelectorAll("[data-procedure]").forEach(b => b.disabled = false);
  }
}
function returnToMenu() {
  if (isRunning || hazardOpen) return;
  ++imageRequest;
  hideWarning(); resetLeftSide();
  $("workspace").hidden = true; $("mainMenu").hidden = false;
  $("menuExportBtn").disabled = !sessions.length;
  $("menuHeading").focus();
}
menuBtn.addEventListener("click", returnToMenu);
document.querySelectorAll("[data-procedure]").forEach(button => {
  button.addEventListener("click", () => loadProcedure(button.dataset.procedure));
});
function preloadImages() {
  const urls = new Set(steps.flatMap(s => s.substeps.map(a => IMAGES_DIR + (a.image || DEFAULT_IMAGE))));
  urls.add(IMAGES_DIR + COMPLETION_IMAGE);
  urls.forEach(url => { const img = new Image(); img.src = url; });
}

// Puts the same loaded photo into a scene and matches the SVG coordinates.
function setPhoto(img, overlay, src, width, height) {
  img.src = src;
  if (width && height) overlay.setAttribute("viewBox", `0 0 ${width} ${height}`);
}

// ---------- Hardware side (right, clickable, never highlighted) ----------
// Order inside the SVG = stacking order:
// 1) a photo-sized miss area at the bottom, 2) areas of other steps,
// 3) areas of the current substep on top. Non-current currentOnly areas
// are not created at all.
function createClickAreas(width, height) {
  clickAreasEl.replaceChildren();
  const miss = document.createElementNS(SVG_NS, "rect");
  miss.setAttribute("x", 0); miss.setAttribute("y", 0);
  miss.setAttribute("width", width); miss.setAttribute("height", height);
  miss.setAttribute("class", "miss-area");
  miss.addEventListener("click", handleMissClick);
  clickAreasEl.appendChild(miss);

  const activeAreas = [];
  steps.forEach((step, si) => step.substeps.forEach((a, ui) => {
    const active = si === currentStep && ui === currentSubstep;
    if (a.currentOnly && !active) return;
    a.polygons.forEach((points, zi) => {
      const area = document.createElementNS(SVG_NS, "polygon");
      area.setAttribute("points", points);
      area.setAttribute("class", "click-area");
      area.dataset.step = si; area.dataset.substep = ui; area.dataset.zone = zi;
      area.addEventListener("click", () => handleAreaClick(si, ui, zi));
      if (active) activeAreas.push(area); else clickAreasEl.appendChild(area);
    });
  }));
  activeAreas.forEach(a => clickAreasEl.appendChild(a));
}

// ---------- Guide side (left, highlighted, never clickable) ----------
function createGuideAreas() {
  guideAreasEl.replaceChildren();
  currentAction().polygons.forEach((points, zi) => {
    const area = document.createElementNS(SVG_NS, "polygon");
    area.setAttribute("points", points);
    area.setAttribute("class", "guide-area");
    area.dataset.zone = zi;
    guideAreasEl.appendChild(area);
  });
  refreshGuideStyles();
}
function refreshGuideStyles() {
  Array.from(guideAreasEl.children).forEach(area => {
    const done = clickedZones.has(Number(area.dataset.zone));
    area.classList.toggle("target", !done);
    area.classList.toggle("done", done);
  });
}

// The Manual condition does not reveal the current position.
function updateFeedback() {
  if (isPaused) { feedbackEl.textContent = "Paused."; return; }
  if (mode === "manual") { feedbackEl.textContent = `Errors: ${errors}`; return; }
  const a = currentAction(), count = steps[currentStep].substeps.length;
  const sub = count > 1 ? ` · Substep ${currentSubstep + 1} of ${count}` : "";
  const progress = a.polygons.length > 1 ? ` · Clicked ${clickedZones.size}/${a.polygons.length}` : "";
  feedbackEl.textContent = `Step ${currentStep + 1} of ${steps.length}${sub}${progress} · Errors: ${errors}`;
}

// Wait for each action's own image before enabling zones. A request token
// discards late responses after Back or Restart. Failed images never leave
// clickable polygons on an unrelated old photo.
function showAction(si, ui) {
  setTaskDrawer(false, false);
  currentStep = si; currentSubstep = ui;
  clickedZones = new Set(mode === "guide" ? (actionProgress.get(actionIndex()) || []) : []);
  imageReady = false;
  renderTaskList(); renderTabs();
  hideWarning(); clickAreasEl.replaceChildren(); guideAreasEl.replaceChildren();
  const request = ++imageRequest, a = currentAction();
  instructionEl.textContent = a.text;
  feedbackEl.textContent = isPaused ? "Paused." : "Loading image...";
  logEvent("substep_enter", { image: a.image || DEFAULT_IMAGE });
  const image = new Image();
  image.onload = () => {
    if (request !== imageRequest || !isRunning) return;
    const w = image.naturalWidth, h = image.naturalHeight;
    setPhoto(machineImg, overlayEl, image.src, w, h);
    setPhoto(guideImg, guideOverlay, image.src, w, h);
    imageReady = true;
    createClickAreas(w, h);
    if (mode === "guide") { createGuideAreas(); $("workspace").classList.add("guide-photo-visible"); }
    updateFeedback(); renderNavigation(); fitScenes();
    logEvent("substep_ready", { image: a.image || DEFAULT_IMAGE });
    if (a.hazard && mode === "guide" && !isReviewing() && !acknowledgedHazards.has(actionIndex())) showHazard(a);
  };
  image.onerror = () => {
    if (request !== imageRequest || !isRunning) return;
    feedbackEl.textContent = `Could not load ${a.image || DEFAULT_IMAGE}. Check images/ and restart.`;
    logEvent("image_error", { image: a.image || DEFAULT_IMAGE });
  };
  image.src = IMAGES_DIR + (a.image || DEFAULT_IMAGE);
}
function nextAction() {
  if (currentSubstep + 1 < steps[currentStep].substeps.length) showAction(currentStep, currentSubstep + 1);
  else if (currentStep + 1 < steps.length) showAction(currentStep + 1, 0);
  else finishProcedure();
}
function canClick() { return isRunning && !isPaused && !hazardOpen && !$("tourDialog").open && imageReady && (mode !== "guide" || (!isReviewing() && !actionDone())); }
function registerError(kind, details, guideMessage) {
  errors += 1;
  logEvent("wrong_click", { kind, ...details, errors });
  updateFeedback();
  showWarning(mode === "guide" ? guideMessage : MANUAL_ERROR_TEXT);
}
// Click on the photo outside every part area.
function handleMissClick(event) {
  if (!canClick()) return;
  const p = overlayEl.createSVGPoint(); p.x = event.clientX; p.y = event.clientY;
  const ctm = overlayEl.getScreenCTM();
  const pt = ctm ? p.matrixTransform(ctm.inverse()) : { x: null, y: null };
  registerError("miss", { x: pt.x === null ? null : Math.round(pt.x), y: pt.y === null ? null : Math.round(pt.y) },
    GUIDE_MISS_TEXT(currentAction()));
}
function handleAreaClick(si, ui, zi) {
  if (!canClick()) return;
  const details = { clickedStepIndex: si, clickedSubstepIndex: ui, zoneIndex: zi };
  if (si !== currentStep || ui !== currentSubstep) {
    const clicked = steps[si].substeps[ui];
    registerError("wrong_part", { ...details, clickedTarget: clicked.target || null },
      GUIDE_WRONG_TEXT(clicked, currentAction()));
    return;
  }
  if (clickedZones.has(zi)) { logEvent("repeat_click", details); return; }
  clickedZones.add(zi);
  if (mode === "guide") actionProgress.set(actionIndex(), [...clickedZones]);
  logEvent("correct_click", details);
  refreshGuideStyles(); updateFeedback();
  if (clickedZones.size === currentAction().polygons.length) {
    if (mode === "guide") {
      logEvent("part_clicked_correct");
      renderNavigation();
      return;
    }
    logEvent("substep_complete");
    if (currentSubstep === steps[currentStep].substeps.length - 1) {
      completedSteps.add(currentStep);
      renderTaskList();
      logEvent("step_complete");
    }
    nextAction();
  }
}
function finishProcedure() {
  closeSession("completed");
  isRunning = false; isPaused = false; imageReady = false;
  renderTaskList(); renderTabs();
  pauseBtn.textContent = "Pause";
  hideWarning(); clickAreasEl.replaceChildren(); guideAreasEl.replaceChildren();
  instructionEl.textContent = "Procedure complete!";
  const summary = `Procedure complete! Total errors: ${errors}. Use Export log to save results.`;
  feedbackEl.textContent = summary;

  // Load the final state separately from interactive substeps.
  const request = ++imageRequest;
  const image = new Image();
  image.onload = () => {
    if (request !== imageRequest || isRunning) return;
    setPhoto(machineImg, overlayEl, image.src, image.naturalWidth, image.naturalHeight);
    setPhoto(guideImg, guideOverlay, image.src, image.naturalWidth, image.naturalHeight);
    fitScenes();
  };
  image.onerror = () => {
    if (request !== imageRequest || isRunning) return;
    feedbackEl.textContent = `${summary} Could not load final image: ${IMAGES_DIR + COMPLETION_IMAGE}`;
    console.error("Could not load final image:", IMAGES_DIR + COMPLETION_IMAGE);
  };
  image.src = IMAGES_DIR + COMPLETION_IMAGE;
}

// ---------- Run controls ----------
startBtn.addEventListener("click", function startRun() {
  if (!steps.length || hazardOpen || $("tourDialog").open) return;
  if (isRunning) closeSession("restarted");
  $("workspace").classList.remove("guide-photo-visible");
  currentStep = 0; currentSubstep = 0; errors = 0;
  frontier = 0; actionProgress.clear(); acknowledgedHazards.clear();
  clearTimeout(navigationTimer); navigationLocked = false;
  isRunning = true; isPaused = false; pauseBtn.textContent = "Pause";
  renderTabs();
  sessionStart = performance.now();
  session = { procedureId, sessionId: `${Date.now()}-${sessions.length + 1}`, mode, startedAt: new Date().toISOString(), status: "running", events: [] };
  sessions.push(session); exportBtn.disabled = false;
  if (mode === "guide") resetTaskList();
  else renderManual();
  logEvent("procedure_start"); showAction(0, 0);
});
// History navigation never repeats actions or reopens safety warnings.
backBtn.addEventListener("click", function goBack() {
  if (backBtn.disabled) return;
  logEvent("step_back", { destinationActionIndex: actionIndex() - 1 });
  lockNavigation(); visitAction(actionIndex() - 1);
});
nextBtn.addEventListener("click", function confirmAction() {
  if (nextBtn.disabled) return;
  lockNavigation();
  if (isReviewing()) {
    logEvent("history_next", { destinationActionIndex: actionIndex() + 1 });
    visitAction(actionIndex() + 1); return;
  }
  logEvent("step_confirmed");
  logEvent("substep_complete");
  if (currentSubstep === steps[currentStep].substeps.length - 1) logEvent("step_complete");
  frontier = actionIndex() + 1;
  syncCompletedSteps();
  nextAction();
});
redoBtn.addEventListener("click", function redoAction() {
  if (redoBtn.disabled) return;
  const index = actionIndex();
  logEvent("step_redo", { invalidatedFromActionIndex: index, previousFrontier: frontier });
  frontier = index;
  for (const key of [...actionProgress.keys()]) if (key >= index) actionProgress.delete(key);
  for (const key of [...acknowledgedHazards]) if (key >= index) acknowledgedHazards.delete(key);
  syncCompletedSteps();
  lockNavigation(); visitAction(index);
});
pauseBtn.addEventListener("click", function togglePause() {
  if (!isRunning || hazardOpen) return;
  isPaused = !isPaused;
  pauseBtn.textContent = isPaused ? "Resume" : "Pause";
  logEvent(isPaused ? "pause" : "resume"); hideWarning(); renderTabs();
  if (imageReady || isPaused) updateFeedback();
  else feedbackEl.textContent = "Image not ready. Wait for loading or check image errors.";
});
endBtn.addEventListener("click", function endRun() {
  if (!isRunning || hazardOpen) return;
  const wasPaused = isPaused; isPaused = true;
  const openedAt = performance.now();
  logEvent("end_confirmation_open");
  const confirmed = window.confirm("End this run? You cannot resume it. The log will remain available for export.");
  isPaused = wasPaused;
  logEvent("end_confirmation_close", { confirmed, durationMs: Math.round(performance.now() - openedAt) });
  if (!confirmed) return;
  closeSession("aborted");
  isRunning = false; isPaused = false; imageReady = false;
  ++imageRequest; pauseBtn.textContent = "Pause";
  hideWarning(); clickedZones.clear(); resetLeftSide();
  renderTabs(); fitScenes();
  feedbackEl.textContent = "Run ended. Export the log, return to the menu, or start a new run.";
});

// ---------- JSON export ----------
function exportLogs() {
  if (!sessions.length) return;
  logEvent("log_export");
  const payload = { schemaVersion: 6, prototypeVersion: "v3-two-mode-tour-clean",
    exportedAt: new Date().toISOString(), procedures: procedureCatalog,
    timing: "elapsedMs includes pauses/loading; indices are zero-based",
    errorKinds: "wrong_part = click on another part's area; miss = click on the photo outside every part area",
    sessions };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = `procedure-log-${Date.now()}.json`;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
exportBtn.addEventListener("click", exportLogs);
$("menuExportBtn").addEventListener("click", exportLogs);
// No persistence is implied: export before refreshing or closing this tab.
window.addEventListener("beforeunload", event => {
  if (!sessions.length) return;
  event.preventDefault(); event.returnValue = "";
});

// ---------- Stable photo sizing, shared by live UI and neutral tour preview ----------
function fitScenes(root = $("workspace")) {
  if (root.hidden) return;
  const savedMode = root.dataset.mode;
  const boxes = [];
  const measure = selector => {
    const box = root.querySelector(selector);
    if (box.clientWidth > 4 && box.clientHeight > 4) boxes.push([box.clientWidth, box.clientHeight]);
  };
  try {
    root.dataset.mode = "guide";
    measure(".guide-box"); measure(".hardware-box");
    root.dataset.mode = "manual";
    measure(".hardware-box");
  } finally { root.dataset.mode = savedMode; }
  if (!boxes.length) return;
  const view = root.querySelector(".hardware-overlay").viewBox.baseVal;
  const ratio = view.width && view.height ? view.width / view.height : 2016 / 2112;
  const width = Math.floor(Math.min(...boxes.map(([w,h]) => Math.min(w - 4, (h - 4) * ratio))));
  const height = Math.floor(width / ratio);
  if (width < 1 || height < 1) return;
  root.querySelectorAll(".hardware-scene, .guide-scene").forEach(scene => {
    if (scene.style.width !== `${width + 4}px`) scene.style.width = `${width + 4}px`;
    if (scene.style.height !== `${height + 4}px`) scene.style.height = `${height + 4}px`;
  });
}
const fitLiveScenes = () => fitScenes();
machineImg.addEventListener("load", fitLiveScenes);
guideImg.addEventListener("load", fitLiveScenes);
window.addEventListener("resize", fitLiveScenes);
const sceneObserver = new ResizeObserver(fitLiveScenes);
sceneObserver.observe($("hardwareBox")); sceneObserver.observe($("guideBox"));

// ---------- Informational task drawer ----------
function setTaskDrawer(open, restoreFocus = true) {
  const next = Boolean(open && mode === "guide" && taskListStarted && !hazardOpen && !$("tourDialog").open);
  const changed = drawerOpen !== next;
  drawerOpen = next;
  document.querySelector(".instructions-side").classList.toggle("drawer-open", next);
  $("taskToggle").setAttribute("aria-expanded", String(next));
  $("taskToggle").setAttribute("aria-label", next ? "Close task list" : "Open task list");
  $("taskToggle").title = next ? "Close task list" : "Open task list";
  $("taskToggle").firstElementChild.textContent = next ? "‹" : "›";
  $("drawerScrim").hidden = !next;
  $("taskListPanel").inert = !next;
  if (changed) logEvent(next ? "task_list_open" : "task_list_close");
  if (next) {
    $("taskClose").focus();
    $("taskList").querySelector('[aria-current="step"]')?.scrollIntoView({ block: "nearest" });
  } else if (changed && restoreFocus && !$("taskToggle").disabled) $("taskToggle").focus();
}
$("taskToggle").addEventListener("click", () => setTaskDrawer(!drawerOpen));
$("taskClose").addEventListener("click", () => setTaskDrawer(false));
$("drawerScrim").addEventListener("click", () => setTaskDrawer(false));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && drawerOpen && !hazardOpen && !$("tourDialog").open) {
    event.preventDefault(); setTaskDrawer(false);
  }
});

renderTabs();
