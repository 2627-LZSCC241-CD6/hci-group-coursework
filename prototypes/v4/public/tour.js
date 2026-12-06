// Neutral, two-mode page tour. Live procedure state and logs are never changed.
(() => {
  "use strict";
  const el = id => document.getElementById(id);
  const dialog = el("tourDialog"), preview = el("tourPreview");
  const card = el("tourCard"), spotlight = el("tourSpotlight");
  const seenKey = "one-step-two-mode-tour-v2";
  let seen = false, index = 0, entries = [], demo = null, savedFocus = null;
  try { seen = sessionStorage.getItem(seenKey) === "seen"; } catch (_) { /* Page-lifetime fallback. */ }

  // Keep the correction local to onboarding. The real task drawer is unchanged.
  const style = document.createElement("style");
  style.id = "page-tour-corrections";
  style.textContent = `
    #tourPreview { isolation: isolate; z-index: 0; }
    #tourSpotlight { z-index: 10; }
    #tourCard { z-index: 11; background: #fff; color: #1e293b; }
    #tourPreview .drawer-scrim { display: none !important; }
    #tourPreview .task-list-panel { transition: none; }
    #tourPreview .tour-example-error {
      position: fixed; left: 24px; bottom: 24px; z-index: 5;
      width: 440px; max-width: calc(100vw - 48px);
      padding: 22px 26px; border: 2px solid #991b1b; border-radius: 10px;
      background: #b91c1c; color: #fff; font: 700 22px/1.4 Arial, sans-serif;
      box-shadow: 0 6px 20px #0004; pointer-events: none;
    }
    #tourPreview .tour-example-safety {
      position: fixed; z-index: 5; inset: 24px 24px auto auto;
      width: 400px; max-width: calc(100vw - 48px);
      max-height: calc(100dvh - 48px); overflow: auto;
      padding: 20px; border: 2px solid #dc2626; border-radius: 8px;
      background: #fff7ed; color: #7c2d12; font-size: 18px;
    }
    #tourPreview .tour-example-safety h3 { margin-top: 0; }
    #tourPreview .tour-example-safety button {
      padding: 12px 18px; border: 0; border-radius: 6px;
      background: #2563eb; color: white; font-size: 18px;
    }
  `;
  document.getElementById(style.id)?.remove();
  document.head.appendChild(style);

  const examples = [
    "Select rectangle A.",
    "Select rectangle B.",
    "Select rectangle C."
  ];
  const neutralPhoto = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="2016" height="2112" viewBox="0 0 2016 2112">
      <rect width="2016" height="2112" fill="#f1f5f9"/>
      <text x="1008" y="200" text-anchor="middle" font-family="Arial" font-size="80" fill="#475569">NEUTRAL EXAMPLE</text>
      <g fill="#cbd5e1" stroke="#64748b" stroke-width="8">
        <rect x="240" y="450" width="650" height="600"/>
        <rect x="1100" y="540" width="620" height="320"/>
        <rect x="650" y="1220" width="740" height="240"/>
      </g>
      <g text-anchor="middle" dominant-baseline="middle" font-family="Arial" font-size="100" fill="#334155">
        <text x="565" y="750">A</text><text x="1410" y="700">B</text><text x="1020" y="1340">C</text>
      </g>
      <text x="1008" y="1770" text-anchor="middle" font-family="Arial" font-size="65" fill="#64748b">Example of clickable areas</text>
    </svg>`);

  function demoEl(id) { return demo.querySelector(`[data-tour-id="${id}"]`); }

  function buildEntries(first) {
    const second = first === "manual" ? "guide" : "manual";
    const blocks = {
      manual: [
        {
          target: "tabManual", title: "Manual: written instructions",
          text: "Manual shows the complete written procedure. Here you see a neutral example with rectangles A, B and C. Choose your mode before Start; the tabs are locked during a run."
        },
        {
          target: "manualView", title: "Read all steps in order",
          text: "The left panel is a scrollable manual. It stays as a written reference: it does not highlight your current position or tick off completed steps. Read the order and carry out the actions on the right."
        },
        {
          target: "hardwareBox", title: "Manual: click on Hardware",
          text: "For this example, the first instruction would mean clicking rectangle A on the right. Correct actions advance automatically in Manual; there is no Next button to confirm them. Some actions need more than one target click. Wrong-part and empty-area clicks count as errors."
        },
        {
          target: "exampleError", stage: "error", title: "Manual: a general error message",
          text: "In a real run, a wrong action shows a red message at the bottom left: Wrong part. Try again. In Manual, it does not identify the wrong part or tell you which part to use. Check the written instructions and try again. This example message adds no error to your results."
        },
        {
          target: "manualList", title: "Manual: notices stay in the text",
          text: "Safety notices appear alongside the written instructions in Manual, not as pop-up dialogs. Keep reading the manual as you work. The notice shown here is only a neutral example."
        }
      ],
      guide: [
        {
          target: "tabGuide", title: "Interactive guide: one substep at a time",
          text: "Interactive guide presents the current substep and highlights its target. This is the same neutral rectangle example. All practice views in this tour are non-interactive and create no attempt or errors."
        },
        {
          target: "guideBox", title: "Guide shows; Hardware performs",
          text: "The left picture highlights rectangle A for the example instruction below it. The Guide picture is a visual reference, not a clickable task area. Match that location on the right."
        },
        {
          target: "hardwareBox", title: "Guide: click the matching part",
          text: "Click the matching part on Hardware. Wrong-part and empty-area clicks count as errors in a real run. Hardware itself has no target highlight. This tour does not ask you to perform a real procedure step."
        },
        {
          target: "exampleError", stage: "error", title: "Guide: a more precise error message",
          text: "The red message at the bottom left gives more detail in Guide: it names the part you clicked and the part needed for this substep. If you click an empty area, it says Nothing to do there and directs you to the highlighted part. This neutral preview does not record an error."
        },
        {
          target: "guideNav", stage: "confirmed", title: "Confirm every substep with Next",
          text: "This preview shows a correct click: the Guide target is green and Next is enabled. After clicking all targets for the current substep, press Next to confirm it. On the final substep, this button says Finish."
        },
        {
          target: "guideNav", stage: "history", title: "Back reviews; Redo resets",
          text: "Back lets you inspect completed substeps without repeating the action. Next moves forward through history. Redo resets the viewed substep and everything after it, so those actions must be completed again. Logged errors are not erased."
        },
        {
          target: "taskToggle", title: "Open the task list",
          text: "After Start, use this arrow at the left edge of Guide to open the task list. It slides over Guide without changing picture sizes. It is a reference list, not a way to jump ahead."
        },
        {
          target: "taskListPanel", stage: "drawer", title: "Track progress, then close the list",
          text: "The neutral example list shows completed, current and remaining steps. In a real run, close it with the arrow, Close, a click on the shaded Guide area, or Escape. It closes when you navigate to another substep."
        },
        {
          target: "exampleSafety", stage: "safety", title: "Guide safety warnings need Done",
          text: "In Interactive guide, safety warnings appear in a dialog and block task actions until you press Done. This neutral preview only illustrates the notice: continue the tour using Next below."
        }
      ]
    };
    const name = value => value === "manual" ? "Manual" : "Interactive guide";
    const part = (mode, number) => blocks[mode].map((step, i, all) => ({
      ...step, mode, label: `Part ${number} of 2 · ${name(mode)} · ${i + 1}/${all.length}`
    }));
    return [
      ...part(first, 1),
      {
        mode: first, target: second === "manual" ? "tabManual" : "tabGuide",
        title: "Now explore the other mode", label: "Switching modes",
        text: `Next switches this example to ${name(second)}. Both modes get their own walkthrough. When the tour ends or is skipped, your original page is restored unchanged.`
      },
      ...part(second, 2),
      {
        mode: second, target: "startBtn", title: "Run controls work in both modes", label: "Shared controls",
        text: "Start begins a real attempt; pressing it again restarts it. Pause/Resume lets you take a break. End run asks before stopping permanently. Return to the main menu after finishing or ending a run."
      },
      {
        mode: second, target: "exportBtn", title: "Save your results", label: "Shared controls",
        text: "Export log saves your collected attempts as JSON. Logs stay in memory while this page remains open, so export before refreshing or closing it. The neutral tour adds no attempts, clicks, errors or timing events."
      },
      {
        mode: first, target: "tourBtn", title: "Back to your original mode", label: "Ready",
        text: "The example is back in the mode where this tour began. Done returns to your unchanged page. This tour appears once per tab session; replay it with Page tour while no attempt is running. Skip tour or Escape also returns to your original page."
      }
    ];
  }

  function buildPreview() {
    demo = el("workspace").cloneNode(true);
    demo.hidden = false;
    demo.inert = true;
    demo.querySelectorAll("[id]").forEach(node => {
      node.dataset.tourId = node.id;
      node.id = `tour-demo-${node.id}`;
    });
    demo.id = "tour-demo-workspace";
    demo.querySelectorAll("[aria-controls], [aria-labelledby], [aria-describedby]").forEach(node => {
      ["aria-controls", "aria-labelledby", "aria-describedby"].forEach(attr => {
        if (node.hasAttribute(attr)) {
          node.setAttribute(attr, node.getAttribute(attr).split(/\s+/).map(id => `tour-demo-${id}`).join(" "));
        }
      });
    });
    demo.querySelectorAll("[aria-live]").forEach(node => node.removeAttribute("aria-live"));
    demo.classList.add("guide-photo-visible");
    demoEl("procedureHeading").textContent = "Interface example";
    demoEl("tabHint").textContent = "";
    demoEl("manualPlaceholder").hidden = true;
    demoEl("manualList").hidden = false;
    demoEl("manualList").replaceChildren(...examples.map((text, i) => {
      const li = document.createElement("li");
      li.textContent = text;
      if (i === 0) {
        const notice = document.createElement("span");
        notice.className = "manual-warning";
        notice.textContent = "Example notice: read the label before selecting a rectangle.";
        li.appendChild(notice);
      }
      return li;
    }));
    ["machine", "guideImg"].forEach(id => {
      demoEl(id).src = neutralPhoto;
      demoEl(id).alt = "Example of clickable areas: rectangles A, B and C";
    });
    ["overlay", "guideOverlay"].forEach(id => demoEl(id).setAttribute("viewBox", "0 0 2016 2112"));
    demoEl("clickAreas").replaceChildren();
    const area = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    area.setAttribute("points", "240,450 890,450 890,1050 240,1050");
    area.setAttribute("class", "guide-area target");
    demoEl("guideAreas").replaceChildren(area);
    demoEl("taskToggle").disabled = false;
    demoEl("taskListPanel").hidden = false;
    demoEl("taskListProgress").textContent = "Example only · Completed: 1 / 3 · Remaining: 2";
    demoEl("taskList").replaceChildren(...examples.map((text, i) => {
      const li = document.createElement("li"), mark = document.createElement("span"), label = document.createElement("span");
      li.className = `task-item${i === 0 ? " completed" : i === 1 ? " current" : ""}`;
      mark.className = "task-mark";
      mark.textContent = i === 0 ? "✓" : String(i + 1);
      label.textContent = text;
      li.append(mark, label);
      return li;
    }));
    const safety = document.createElement("div");
    safety.dataset.tourId = "exampleSafety";
    safety.className = "tour-example-safety";
    const title = document.createElement("h3"), text = document.createElement("p"), done = document.createElement("button");
    title.textContent = "Example safety warning";
    text.textContent = "Read the label before selecting a rectangle. This is only an example notice.";
    done.type = "button";
    done.textContent = "Done";
    safety.append(title, text, done);
    safety.hidden = true;
    const error = document.createElement("div");
    error.dataset.tourId = "exampleError";
    error.className = "tour-example-error";
    error.hidden = true;
    demo.append(safety, error);
    preview.replaceChildren(demo);
  }

  function renderExample(entry) {
    demo.dataset.mode = entry.mode;
    demo.querySelectorAll(".tab").forEach(tab => tab.setAttribute("aria-selected", String(tab.dataset.mode === entry.mode)));
    const done = entry.stage === "confirmed" || entry.stage === "history";
    demoEl("guideAreas").firstElementChild.setAttribute("class", `guide-area ${done ? "done" : "target"}`);
    demoEl("instruction").textContent = "Example: select rectangle A on Hardware, then press Next.";
    demoEl("reviewStatus").textContent = entry.stage === "history"
      ? "Example: viewing a completed substep. Redo resets it and later actions."
      : done ? "Example action completed. Press Next to confirm." : "Example only: use Hardware on the right, not Guide.";
    demoEl("reviewStatus").classList.toggle("reviewing", entry.stage === "history");
    demoEl("feedback").textContent = "Neutral example only — no run or errors recorded.";
    demoEl("nextBtn").disabled = !done;
    demoEl("nextBtn").textContent = "Next";
    demoEl("backBtn").disabled = entry.stage !== "history";
    demoEl("redoBtn").disabled = entry.stage !== "history";
    demoEl("redoBtn").style.visibility = entry.stage === "history" ? "visible" : "hidden";
    const drawer = entry.stage === "drawer";
    demo.querySelector(".instructions-side").classList.toggle("drawer-open", drawer);
    // The tour supplies the only dimming layer. Do not double-dim the Guide.
    demoEl("drawerScrim").hidden = true;
    demoEl("taskToggle").setAttribute("aria-expanded", String(drawer));
    demoEl("taskToggle").firstElementChild.textContent = drawer ? "‹" : "›";
    demoEl("exampleSafety").hidden = entry.stage !== "safety";
    const error = demoEl("exampleError");
    error.hidden = entry.stage !== "error";
    error.textContent = entry.mode === "manual"
      ? "Wrong part. Try again."
      : "This is rectangle B. For this step, use rectangle A highlighted in the guide on the left.";
    fitScenes(demo);
  }

  function startTour() {
    if (dialog.open || el("workspace").hidden || !el("endBtn").disabled || el("startBtn").disabled || el("hazardDialog").open) return;
    savedFocus = document.activeElement;
    entries = buildEntries(el("workspace").dataset.mode);
    index = 0;
    buildPreview();
    dialog.showModal();
    renderStep();
    el("tourNext").focus();
  }

  function renderStep() {
    const entry = entries[index];
    renderExample(entry);
    el("tourTitle").textContent = entry.title;
    el("tourText").textContent = entry.text;
    el("tourProgress").textContent = `${entry.label} · Tour ${index + 1}/${entries.length}`;
    el("tourBack").disabled = index === 0;
    el("tourNext").textContent = index === entries.length - 1 ? "Done" : "Next";
    demoEl(entry.target).scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    positionCard();
  }

  function positionCard() {
    if (!dialog.open) return;
    const r = demoEl(entries[index].target).getBoundingClientRect();
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const left = Math.max(4, r.left - 4), top = Math.max(4, r.top - 4);
    const right = Math.min(vw - 4, r.right + 4), bottom = Math.min(vh - 4, r.bottom + 4);
    Object.assign(spotlight.style, {
      left: `${left}px`, top: `${top}px`, width: `${Math.max(1, right-left)}px`, height: `${Math.max(1, bottom-top)}px`
    });
    const cw = card.offsetWidth, ch = card.offsetHeight, gap = 14;
    let x, y;
    if (vw-right >= cw+gap+12) { x = right+gap; y = top; }
    else if (left >= cw+gap+12) { x = left-gap-cw; y = top; }
    else if (vh-bottom >= ch+gap+12) { x = left; y = bottom+gap; }
    else if (top >= ch+gap+12) { x = left; y = top-gap-ch; }
    else { x = (vw-cw)/2; y = (vh-ch)/2; }
    card.style.left = `${Math.max(12, Math.min(x, vw-cw-12))}px`;
    card.style.top = `${Math.max(12, Math.min(y, vh-ch-12))}px`;
  }

  function finishTour() {
    if (!dialog.open) return;
    seen = true;
    try { sessionStorage.setItem(seenKey, "seen"); } catch (_) { /* Page-lifetime fallback. */ }
    dialog.close();
    preview.replaceChildren();
    demo = null;
    entries = [];
    if (savedFocus?.isConnected) savedFocus.focus({ preventScroll: true });
  }

  el("tourBtn").addEventListener("click", startTour);
  el("tourNext").addEventListener("click", () => {
    if (index === entries.length - 1) finishTour();
    else { index += 1; renderStep(); }
  });
  el("tourBack").addEventListener("click", () => {
    if (index > 0) { index -= 1; renderStep(); }
  });
  el("tourSkip").addEventListener("click", finishTour);
  dialog.addEventListener("cancel", event => { event.preventDefault(); finishTour(); });
  window.addEventListener("procedure-ready", () => {
    if (!seen) requestAnimationFrame(startTour);
  });
  window.addEventListener("resize", () => {
    if (dialog.open) { fitScenes(demo); positionCard(); }
  });
  preview.addEventListener("scroll", positionCard, true);
})();
