import { createFieldRenderer } from "./field-renderer.js";
import {
  clampSource,
  DEFAULT_STATE,
  displacementAt,
  DOMAIN,
  formatCoordinate,
} from "./wave-model.js";

const $ = (selector) => document.querySelector(selector);
const field = $(".field");
const stage = $("#field-stage");
const canvas = $("#field-canvas");
const fallback = $("#field-fallback");
const sourceButtons = {
  sourceA: $("#source-a"),
  sourceB: $("#source-b"),
};
const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

const state = {
  sourceA: { ...DEFAULT_STATE.sourceA },
  sourceB: { ...DEFAULT_STATE.sourceB },
  phaseDeg: DEFAULT_STATE.phaseDeg,
  wavelength: DEFAULT_STATE.wavelength,
  balance: DEFAULT_STATE.balance,
  view: DEFAULT_STATE.view,
  running: !reducedMotionQuery.matches,
};

let renderer = null;
let animationFrame = 0;
let sceneVisible = true;
let elapsedBeforePlay = 0;
let clockStartedAt = performance.now();
let activePointer = null;

try {
  renderer = createFieldRenderer(canvas, showWebGLFallback, () => requestDraw(true));
} catch (error) {
  showWebGLFallback(error);
}

function getElapsed(now = performance.now()) {
  return state.running ? Math.max(0, (now - clockStartedAt) / 1000) : elapsedBeforePlay;
}

function setView(view) {
  if (view !== "surface" && view !== "intensity") return;
  state.view = view;
  field.dataset.view = view;
  stage.dataset.view = view;
  $("#field-view-title").textContent = view === "surface" ? "HEIGHT" : "INTERFERENCE PATTERN";

  document.querySelectorAll(".view-button").forEach((button) => {
    const active = button.dataset.view === view;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });

  $("#play-toggle").disabled = view !== "surface";
  updateAccessibleSummary();
  requestDraw(true);
}

function showWebGLFallback(error) {
  if (!fallback) return;
  fallback.hidden = false;
  fallback.textContent = "The wave field could not start. Try a browser with WebGL 2 enabled.";
  canvas.setAttribute("aria-hidden", "true");
  document.querySelectorAll(".view-button, .range-control input, #source-a, #source-b, #play-toggle, #reset-button").forEach((control) => {
    control.disabled = true;
  });
  if (error) console.warn("Fringe Atlas graphics fallback:", error.message);
}

function updateAccessibleSummary() {
  const viewName = state.view === "surface" ? "moving wave height" : "still interference pattern";
  const sourceA = "A at x " + formatCoordinate(state.sourceA.x) + ", z " + formatCoordinate(state.sourceA.z);
  const sourceB = "B at x " + formatCoordinate(state.sourceB.x) + ", z " + formatCoordinate(state.sourceB.z);
  const message = viewName + ". Relative phase " + Math.round(state.phaseDeg)
    + " degrees. Wavelength " + state.wavelength.toFixed(2)
    + " view units. Source B strength " + state.balance.toFixed(2)
    + " relative to A. " + sourceA + "; " + sourceB + ".";
  $("#field-status").textContent = message;
  canvas.setAttribute("aria-label", "A " + viewName + " made by two coherent point sources. "
    + sourceA + "; " + sourceB + ". Move a source handle to reshape the field.");
  sourceButtons.sourceA.setAttribute("aria-label", "Source A at x " + formatCoordinate(state.sourceA.x)
    + ", z " + formatCoordinate(state.sourceA.z) + ". Drag to move, or use the arrow keys to nudge it.");
  sourceButtons.sourceB.setAttribute("aria-label", "Source B at x " + formatCoordinate(state.sourceB.x)
    + ", z " + formatCoordinate(state.sourceB.z) + ". Drag to move, or use the arrow keys to nudge it.");
}

function updateReadouts() {
  $("#phase-value").textContent = Math.round(state.phaseDeg) + "°";
  $("#wavelength-value").textContent = state.wavelength.toFixed(2);
  $("#balance-value").textContent = state.balance.toFixed(2);
  $("#source-a-position").textContent = formatCoordinate(state.sourceA.x) + ", " + formatCoordinate(state.sourceA.z);
  $("#source-b-position").textContent = formatCoordinate(state.sourceB.x) + ", " + formatCoordinate(state.sourceB.z);
  $("#play-label").textContent = state.running ? "PAUSE" : "PLAY";
  $("#play-toggle").classList.toggle("is-paused", !state.running);
  $("#play-toggle").setAttribute("aria-label", state.running ? "Pause the wave surface" : "Play the wave surface");
  updateAccessibleSummary();
}

function positionSourceMarkers() {
  for (const key of ["sourceA", "sourceB"]) {
    const button = sourceButtons[key];
    const source = state[key];
    let projected;
    if (renderer) {
      projected = renderer.project(source);
    } else {
      const rect = stage.getBoundingClientRect();
      projected = {
        x: ((source.x - DOMAIN.minX) / (DOMAIN.maxX - DOMAIN.minX)) * rect.width,
        y: ((DOMAIN.maxZ - source.z) / (DOMAIN.maxZ - DOMAIN.minZ)) * rect.height,
      };
    }
    button.style.left = `${projected.x}px`;
    button.style.top = `${projected.y}px`;
  }
}

function requestDraw(force = false) {
  if (!renderer || !sceneVisible || document.hidden) return;
  if (force && animationFrame) {
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }
  if (!animationFrame) animationFrame = requestAnimationFrame(drawFrame);
}


function drawFrame(now) {
  animationFrame = 0;
  if (!sceneVisible || document.hidden) return;
  const time = getElapsed(now);
  renderer?.draw(state, time);
  positionSourceMarkers();
  if (state.view === "surface" && state.running) animationFrame = requestAnimationFrame(drawFrame);
}

function updateParameter() {
  updateReadouts();
  requestDraw(true);
}

function applyPointerPosition(key, event) {
  const point = renderer
    ? renderer.screenToPlane(event.clientX, event.clientY)
    : (() => {
      const rect = stage.getBoundingClientRect();
      return {
        x: DOMAIN.minX + ((event.clientX - rect.left) / rect.width) * (DOMAIN.maxX - DOMAIN.minX),
        z: DOMAIN.maxZ - ((event.clientY - rect.top) / rect.height) * (DOMAIN.maxZ - DOMAIN.minZ),
      };
    })();
  if (!point) return;
  state[key] = clampSource(point);
  updateReadouts();
  requestDraw(true);
}

for (const [key, button] of Object.entries(sourceButtons)) {
  button.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    event.preventDefault();
    activePointer = { key, pointerId: event.pointerId };
    button.focus({ preventScroll: true });
    button.setPointerCapture(event.pointerId);
    applyPointerPosition(key, event);
  });

  button.addEventListener("pointermove", (event) => {
    if (!activePointer || activePointer.key !== key || activePointer.pointerId !== event.pointerId) return;
    applyPointerPosition(key, event);
  });

  const endDrag = (event) => {
    if (!activePointer || activePointer.key !== key || activePointer.pointerId !== event.pointerId) return;
    activePointer = null;
    updateAccessibleSummary();
  };
  button.addEventListener("pointerup", endDrag);
  button.addEventListener("pointercancel", endDrag);

  button.addEventListener("keydown", (event) => {
    const step = event.shiftKey ? 0.36 : 0.14;
    let dx = 0;
    let dz = 0;
    if (event.key === "ArrowLeft") dx = -step;
    if (event.key === "ArrowRight") dx = step;
    if (event.key === "ArrowUp") dz = step;
    if (event.key === "ArrowDown") dz = -step;
    if (!dx && !dz) return;
    event.preventDefault();
    state[key] = clampSource({ x: state[key].x + dx, z: state[key].z + dz });
    updateParameter();
  });
}

document.querySelectorAll(".view-button").forEach((button) => {
  button.addEventListener("click", () => setView(button.dataset.view));
});

$("#phase-slider").addEventListener("input", (event) => {
  state.phaseDeg = Number(event.currentTarget.value);
  updateParameter();
});

$("#wavelength-slider").addEventListener("input", (event) => {
  state.wavelength = Number(event.currentTarget.value);
  updateParameter();
});

$("#balance-slider").addEventListener("input", (event) => {
  state.balance = Number(event.currentTarget.value);
  updateParameter();
});

$("#play-toggle").addEventListener("click", () => {
  if (state.view !== "surface") return;
  const now = performance.now();
  if (state.running) {
    elapsedBeforePlay = getElapsed(now);
    state.running = false;
  } else {
    clockStartedAt = now - elapsedBeforePlay * 1000;
    state.running = true;
  }
  updateReadouts();
  requestDraw(true);
});

$("#reset-button").addEventListener("click", () => {
  state.sourceA = { ...DEFAULT_STATE.sourceA };
  state.sourceB = { ...DEFAULT_STATE.sourceB };
  state.phaseDeg = DEFAULT_STATE.phaseDeg;
  state.wavelength = DEFAULT_STATE.wavelength;
  state.balance = DEFAULT_STATE.balance;
  state.view = DEFAULT_STATE.view;
  elapsedBeforePlay = 0;
  clockStartedAt = performance.now();
  state.running = !reducedMotionQuery.matches;
  $("#phase-slider").value = String(state.phaseDeg);
  $("#wavelength-slider").value = String(state.wavelength);
  $("#balance-slider").value = String(state.balance);
  setView("surface");
  updateReadouts();
  requestDraw(true);
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    return;
  }
  requestDraw(true);
});

if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver((entries) => {
    sceneVisible = entries.some((entry) => entry.isIntersecting);
    if (!sceneVisible) {
      if (animationFrame) cancelAnimationFrame(animationFrame);
      animationFrame = 0;
    } else {
      requestDraw(true);
    }
  }, { threshold: 0.01 });
  observer.observe(stage);
}

reducedMotionQuery.addEventListener?.("change", (event) => {
  if (event.matches && state.running) {
    elapsedBeforePlay = getElapsed();
    state.running = false;
    updateReadouts();
    requestDraw(true);
  }
});

document.fonts?.ready.then(() => {
  updateReadouts();
  requestDraw(true);
});

updateReadouts();
setView(state.view);
