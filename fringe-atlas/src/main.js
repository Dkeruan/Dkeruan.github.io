import { createFieldRenderer } from "./field-renderer.js";
import {
  balanceDescription,
  clampSource,
  DEFAULT_STATE,
  displacementAt,
  DOMAIN,
  formatCoordinate,
  relativeIntensityAt,
} from "./wave-model.js";

const $ = (selector) => document.querySelector(selector);
const field = $(".field");
const stage = $("#field-stage");
const canvas = $("#field-canvas");
const asciiField = $("#ascii-field");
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
let lastAsciiDraw = 0;
let asciiDrawPending = false;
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
  if (view !== "surface" && view !== "intensity" && view !== "ascii") return;
  state.view = view;
  field.dataset.view = view;
  stage.dataset.view = view;
  $("#field-view-title").textContent = {
    surface: "SURFACE HEIGHT",
    intensity: "RELATIVE INTENSITY",
    ascii: "ASCII · RELATIVE INTENSITY",
  }[view];

  document.querySelectorAll(".view-button").forEach((button) => {
    const active = button.dataset.view === view;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });

  const timeIsVisible = view === "surface";
  $("#motion-state").textContent = timeIsVisible ? (state.running ? "RUNNING" : "PAUSED") : "TIME-INDEPENDENT";
  $("#time-readout").parentElement.hidden = !timeIsVisible;
  $(".clock-separator").hidden = !timeIsVisible;
  $("#play-toggle").disabled = !timeIsVisible;
  updateAccessibleSummary();
  requestDraw(true);
}

function showWebGLFallback(error) {
  if (!fallback) return;
  fallback.hidden = false;
  fallback.textContent = "WebGL 2 could not start. The ASCII intensity map remains available; reload the page to try the 3D field again.";
  canvas.setAttribute("aria-hidden", "true");
  if (state) {
    state.view = "ascii";
    field.dataset.view = "ascii";
    stage.dataset.view = "ascii";
    document.querySelectorAll(".view-button").forEach((button) => {
      const active = button.dataset.view === "ascii";
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    $("#field-view-title").textContent = "ASCII · RELATIVE INTENSITY";
    $("#motion-state").textContent = "TIME-INDEPENDENT";
    $("#time-readout").parentElement.hidden = true;
    $("#play-toggle").disabled = true;
    updateAccessibleSummary();
  }
  if (error) console.warn("Fringe Atlas graphics fallback:", error.message);
  requestDraw(true);
}

function updateAccessibleSummary() {
  const viewNames = {
    surface: "moving surface height",
    intensity: "stationary relative intensity",
    ascii: "ASCII-shaded relative intensity",
  };
  const sourceA = `A at x ${formatCoordinate(state.sourceA.x)}, z ${formatCoordinate(state.sourceA.z)}`;
  const sourceB = `B at x ${formatCoordinate(state.sourceB.x)}, z ${formatCoordinate(state.sourceB.z)}`;
  const message = `${viewNames[state.view]}. Relative phase ${Math.round(state.phaseDeg)} degrees. Wavelength ${state.wavelength.toFixed(2)} view units. Source B strength ${state.balance.toFixed(2)} relative to A. ${sourceA}; ${sourceB}.`;
  $("#field-status").textContent = message;
  canvas.setAttribute("aria-label", `A ${viewNames[state.view]} made by two coherent point sources. ${sourceA}; ${sourceB}. Move a source handle to reshape the field.`);
  sourceButtons.sourceA.setAttribute("aria-label", `Source A at x ${formatCoordinate(state.sourceA.x)}, z ${formatCoordinate(state.sourceA.z)}. Drag to move, or use the arrow keys to nudge it.`);
  sourceButtons.sourceB.setAttribute("aria-label", `Source B at x ${formatCoordinate(state.sourceB.x)}, z ${formatCoordinate(state.sourceB.z)}. Drag to move, or use the arrow keys to nudge it.`);
}

function updateReadouts() {
  $("#phase-value").textContent = `${Math.round(state.phaseDeg)}°`;
  $("#wavelength-value").textContent = state.wavelength.toFixed(2);
  $("#balance-value").textContent = state.balance.toFixed(2);
  $("#source-a-position").textContent = `${formatCoordinate(state.sourceA.x)}, ${formatCoordinate(state.sourceA.z)}`;
  $("#source-b-position").textContent = `${formatCoordinate(state.sourceB.x)}, ${formatCoordinate(state.sourceB.z)}`;
  $("#field-readout").textContent = balanceDescription(state.balance);
  $("#motion-state").textContent = state.view === "surface"
    ? (state.running ? "RUNNING" : "PAUSED")
    : "TIME-INDEPENDENT";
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
      projected = renderer.project(source, state.view);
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

function drawAscii() {
  if (state.view !== "ascii" || !sceneVisible || document.hidden) return;
  const stageWidth = stage.clientWidth;
  if (stageWidth < 1) return;

  const glyphWidth = 7.2;
  const cols = Math.max(34, Math.min(96, Math.floor((stageWidth - 24) / glyphWidth)));
  const rows = Math.max(14, Math.round(cols * 0.395));
  const ramp = " .:-=+*#%@";
  const lines = [];

  for (let row = 0; row < rows; row += 1) {
    const z = DOMAIN.maxZ - (row / Math.max(1, rows - 1)) * (DOMAIN.maxZ - DOMAIN.minZ);
    let line = "";
    for (let col = 0; col < cols; col += 1) {
      const x = DOMAIN.minX + (col / Math.max(1, cols - 1)) * (DOMAIN.maxX - DOMAIN.minX);
      const intensity = relativeIntensityAt(x, z, state);
      const level = Math.pow(intensity, 0.78);
      const glyphIndex = Math.min(ramp.length - 1, Math.floor(level * (ramp.length - 1)));
      line += ramp[glyphIndex];
    }
    lines.push(line);
  }

  asciiField.textContent = lines.join("\n");
  lastAsciiDraw = performance.now();
  asciiDrawPending = false;
}

function requestDraw(force = false) {
  if (!sceneVisible || document.hidden) return;
  if (state.view === "ascii") {
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    if (force || performance.now() - lastAsciiDraw > 65) {
      if (!asciiDrawPending) {
        asciiDrawPending = true;
        requestAnimationFrame(drawAscii);
      }
    } else if (!asciiDrawPending) {
      asciiDrawPending = true;
      window.setTimeout(() => {
        asciiDrawPending = false;
        drawAscii();
      }, 70);
    }
    positionSourceMarkers();
    return;
  }

  if (!renderer) {
    drawAscii();
    return;
  }
  if (!animationFrame) animationFrame = requestAnimationFrame(drawFrame);
  if (force && animationFrame) {
    cancelAnimationFrame(animationFrame);
    animationFrame = requestAnimationFrame(drawFrame);
  }
}

function drawFrame(now) {
  animationFrame = 0;
  if (!sceneVisible || document.hidden) return;
  const time = getElapsed(now);
  renderer?.draw(state, time);
  positionSourceMarkers();
  if (state.view === "surface") $("#time-readout").textContent = time.toFixed(2);
  if (state.view === "surface" && state.running) animationFrame = requestAnimationFrame(drawFrame);
}

function updateParameter() {
  updateReadouts();
  requestDraw(true);
}

function applyPointerPosition(key, event) {
  const point = renderer
    ? renderer.screenToPlane(event.clientX, event.clientY, state.view)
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
