(() => {
  const GLYPHS = window.PORTFOLIO_ASCII?.glyphs ?? Array.from(".,:;!|/\\-_=+*()[]{}<>iIl1tLrsvxzYVXTUQ0O#%$&@M8");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const entrySelector = [
    ".section-heading h2",
    ".section-heading > p",
    ".project-kind",
    ".project-copy h3",
    ".project-copy p",
    ".skill-row h3",
    ".skill-row p",
    ".about-copy p",
    ".about-artwork h3",
    ".about-artwork-note",
    ".contact-section h2",
    ".contact-section > div > p",
    ".footer-signoff",
  ].join(",");
  const textStates = new WeakMap();
  const activeStates = new Set();
  const seenOnEntry = new WeakSet();
  const visibleOnScreen = new WeakSet();
  const pendingEntries = new Map();
  const pendingImages = new WeakSet();
  let frameRequest = 0;
  let sequence = 0;

  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const smoothstep = (value) => value * value * (3 - 2 * value);
  const getText = (element) => (element.innerText || element.textContent || "").replace(/\s+/g, " ").trim();

  function createTextState(element) {
    const source = getText(element);
    if (!source) return null;

    const style = window.getComputedStyle(element);
    const overlay = document.createElement("span");
    overlay.className = "ascii-scramble-overlay";
    overlay.setAttribute("aria-hidden", "true");
    overlay.textContent = source;
    overlay.style.color = style.color;
    overlay.style.setProperty("--ascii-effect-color", style.color);
    overlay.style.fontFamily = style.fontFamily;
    overlay.style.fontSize = style.fontSize;
    overlay.style.fontStyle = style.fontStyle;
    overlay.style.fontWeight = style.fontWeight;
    overlay.style.fontStretch = style.fontStretch;
    overlay.style.fontVariant = style.fontVariant;
    overlay.style.fontKerning = style.fontKerning;
    overlay.style.fontFeatureSettings = style.fontFeatureSettings;
    overlay.style.letterSpacing = style.letterSpacing;
    overlay.style.wordSpacing = style.wordSpacing;
    overlay.style.lineHeight = style.lineHeight;
    overlay.style.textAlign = style.textAlign;
    overlay.style.textIndent = style.textIndent;
    overlay.style.textTransform = style.textTransform;
    overlay.style.whiteSpace = style.whiteSpace;
    overlay.style.textWrap = style.textWrap;

    element.classList.add("ascii-text-effect");
    element.appendChild(overlay);

    const state = {
      element,
      overlay,
      source,
      chars: Array.from(source),
      seed: sequence++ * 31,
      mode: "idle",
      startAt: 0,
      duration: 0,
      delay: 0,
      lastPaintAt: 0,
      lastProgress: -1,
    };
    textStates.set(element, state);
    return state;
  }

  function getState(element) {
    return textStates.get(element) || createTextState(element);
  }

  function restoreText(state) {
    if (!state) return;
    state.element.classList.remove("is-ascii-active");
    state.overlay.remove();
    state.mode = "idle";
    activeStates.delete(state);
    textStates.delete(state.element);
  }

  function drawGlyphText(state, progress, tick) {
    const front = progress * (state.chars.length + 9) - 9;
    let index = 0;
    const output = state.chars.map((character) => {
      const currentIndex = index++;
      if (/\s/.test(character)) return character;
      if (currentIndex < front - 2) return character;

      const distance = currentIndex - front;
      const movingFront = distance >= -2 && distance <= 8;
      const glyphIndex = (state.seed + currentIndex * 17 + (movingFront ? tick * 7 : 0)) % GLYPHS.length;
      return GLYPHS[glyphIndex];
    });
    state.overlay.textContent = output.join("");
    state.lastPaintAt = performance.now();
    state.lastProgress = progress;
  }

  function scheduleFrame() {
    if (!frameRequest && activeStates.size) frameRequest = window.requestAnimationFrame(animateFrame);
  }

  function animateFrame(now) {
    frameRequest = 0;
    for (const state of Array.from(activeStates)) {
      if (state.mode !== "timed") continue;
      if (now < state.startAt + state.delay) continue;

      const rawProgress = clamp((now - state.startAt - state.delay) / state.duration);
      const progress = smoothstep(rawProgress);
      if (rawProgress >= 1) {
        restoreText(state);
        continue;
      }
      if (now - state.lastPaintAt >= 48 || state.lastProgress < 0) {
        drawGlyphText(state, progress, Math.floor(now / 56));
      }
    }
    if (activeStates.size) scheduleFrame();
  }

  function startTimedReveal(element, duration, delay = 0) {
    if (reducedMotion.matches) return;
    const state = getState(element);
    if (!state) return;
    state.mode = "timed";
    state.startAt = performance.now();
    state.duration = duration;
    state.delay = delay;
    state.seed = sequence++ * 31;
    state.lastPaintAt = 0;
    state.lastProgress = -1;
    element.classList.add("is-ascii-active");
    activeStates.add(state);
    drawGlyphText(state, 0, Math.floor(state.startAt / 56));
    scheduleFrame();
  }

  function setScrollProgress(element, progress) {
    const amount = clamp(progress);
    const existing = textStates.get(element);
    if (reducedMotion.matches || amount <= 0 || amount >= 1) {
      if (existing?.mode === "scroll") restoreText(existing);
      return;
    }

    const state = getState(element);
    if (!state) return;
    if (state.mode !== "scroll") {
      if (state.mode === "timed") activeStates.delete(state);
      state.mode = "scroll";
      state.seed = sequence++ * 31;
      state.lastPaintAt = 0;
      state.lastProgress = -1;
      element.classList.add("is-ascii-active");
    }
    const now = performance.now();
    if (now - state.lastPaintAt >= 48 || Math.abs(amount - state.lastProgress) >= 0.008) {
      drawGlyphText(state, amount, Math.floor(now / 56));
    }
  }

  function staggerDelay(element) {
    const group = element.closest(".project-row, .skill-row, .section-heading, .about-body, .contact-section");
    if (!group) return 0;
    const siblings = Array.from(group.querySelectorAll(entrySelector));
    return Math.min(120, Math.max(0, siblings.indexOf(element)) * 45);
  }

  const entryTargets = Array.from(document.querySelectorAll(entrySelector));
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const element = entry.target;
        if (entry.isIntersecting && entry.intersectionRatio >= 0.2) {
          visibleOnScreen.add(element);
          if (seenOnEntry.has(element) || pendingEntries.has(element) || reducedMotion.matches) return;
          const timer = window.setTimeout(() => {
            pendingEntries.delete(element);
            if (!visibleOnScreen.has(element) || reducedMotion.matches) return;
            seenOnEntry.add(element);
            startTimedReveal(element, 420, 0);
          }, staggerDelay(element));
          pendingEntries.set(element, timer);
          return;
        }

        visibleOnScreen.delete(element);
        const timer = pendingEntries.get(element);
        if (timer) {
          window.clearTimeout(timer);
          pendingEntries.delete(element);
        }
        const state = textStates.get(element);
        if (state?.mode === "timed") restoreText(state);
      });
    }, { threshold: [0, 0.2] });
    entryTargets.forEach((element) => observer.observe(element));
  }

  const hoverTargets = document.querySelectorAll(
    ".site-nav a, .wordmark-name, .wordmark-detail, .project-copy h3, .back-to-top, .contact-section > div > p"
  );
  hoverTargets.forEach((element) => {
    if (!element.matches(entrySelector)) getState(element);
    if (finePointer.matches) {
      element.addEventListener("pointerenter", () => startTimedReveal(element, 200));
    }
    element.addEventListener("focusin", () => startTimedReveal(element, 200));
  });

  document.querySelectorAll(".social-link").forEach((link) => {
    const mark = document.createElement("span");
    mark.className = "ascii-icon-glyph";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = link.dataset.asciiMark || GLYPHS[0];
    link.appendChild(mark);
  });

  document.querySelectorAll(".project-gallery-control").forEach((control, index) => {
    const glyph = document.createElement("span");
    glyph.className = "gallery-ascii-glyph";
    glyph.setAttribute("aria-hidden", "true");
    glyph.textContent = GLYPHS[(index * 7 + 16) % GLYPHS.length];
    control.appendChild(glyph);
  });

  function paintImageAscii(image, host) {
    const imageRect = image.getBoundingClientRect();
    const hostRect = host.getBoundingClientRect();
    if (imageRect.width < 12 || imageRect.height < 12) return;

    host.querySelectorAll(":scope > .ascii-image-overlay").forEach((oldCanvas) => oldCanvas.remove());
    const canvas = document.createElement("canvas");
    canvas.className = "ascii-image-overlay";
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.left = `${imageRect.left - hostRect.left}px`;
    canvas.style.top = `${imageRect.top - hostRect.top}px`;
    canvas.style.width = `${imageRect.width}px`;
    canvas.style.height = `${imageRect.height}px`;

    const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.ceil(imageRect.width * pixelRatio);
    canvas.height = Math.ceil(imageRect.height * pixelRatio);
    const context = canvas.getContext("2d");
    if (!context) return;

    let columns = Math.max(8, Math.floor(imageRect.width / 8));
    let rows = Math.max(8, Math.floor(imageRect.height / 11));
    const cellReduction = Math.min(1, Math.sqrt(1400 / (columns * rows)));
    columns = Math.max(8, Math.floor(columns * cellReduction));
    rows = Math.max(8, Math.floor(rows * cellReduction));

    const sampler = document.createElement("canvas");
    sampler.width = columns;
    sampler.height = rows;
    const samplerContext = sampler.getContext("2d", { willReadFrequently: true });
    if (!samplerContext) return;
    samplerContext.fillStyle = "#050505";
    samplerContext.fillRect(0, 0, columns, rows);

    const imageAspect = image.naturalWidth / image.naturalHeight;
    const gridAspect = columns / rows;
    let drawWidth = columns;
    let drawHeight = rows;
    if (imageAspect > gridAspect) drawHeight = columns / imageAspect;
    else drawWidth = rows * imageAspect;
    const drawX = (columns - drawWidth) / 2;
    const drawY = (rows - drawHeight) / 2;

    try {
      samplerContext.drawImage(image, drawX, drawY, drawWidth, drawHeight);
      const pixels = samplerContext.getImageData(0, 0, columns, rows).data;
      const cellWidth = imageRect.width / columns;
      const cellHeight = imageRect.height / rows;
      const fontSize = Math.min(cellWidth * 1.15, cellHeight * 0.82);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.font = `400 ${fontSize}px "IBM Plex Mono", monospace`;
      context.textAlign = "center";
      context.textBaseline = "middle";

      for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
          const offset = (row * columns + column) * 4;
          const luminance = (pixels[offset] * 0.2126 + pixels[offset + 1] * 0.7152 + pixels[offset + 2] * 0.0722) / 255;
          const contrast = Math.abs(luminance - 0.5) * 2;
          if (contrast < 0.12) continue;
          const glyphIndex = Math.min(GLYPHS.length - 1, Math.floor(contrast * (GLYPHS.length - 1)));
          context.fillStyle = luminance > 0.5 ? "rgba(5, 5, 5, 0.9)" : "rgba(245, 245, 242, 0.92)";
          context.fillText(GLYPHS[glyphIndex], (column + 0.5) * cellWidth, (row + 0.5) * cellHeight);
        }
      }
    } catch {
      return;
    }

    host.appendChild(canvas);
    window.requestAnimationFrame(() => {
      canvas.classList.add("is-resolving");
    });
    window.setTimeout(() => canvas.remove(), 380);
  }

  function revealImage(image) {
    if (!image || reducedMotion.matches) return;
    const host = image.closest(".project-slide, .about-artwork-frame");
    if (!host) return;
    if (!image.complete || !image.naturalWidth) {
      if (pendingImages.has(image)) return;
      pendingImages.add(image);
      image.addEventListener("load", () => {
        pendingImages.delete(image);
        revealImage(image);
      }, { once: true });
      image.addEventListener("error", () => pendingImages.delete(image), { once: true });
      return;
    }
    paintImageAscii(image, host);
  }

  if ("IntersectionObserver" in window) {
    const imageObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const image = entry.target.querySelector("img");
        if (image) revealImage(image);
        imageObserver.unobserve(entry.target);
      });
    }, { threshold: 0.35 });
    document.querySelectorAll(".about-artwork-frame").forEach((frame) => imageObserver.observe(frame));
  }

  function handleReducedMotionChange() {
    if (!reducedMotion.matches) return;
    activeStates.forEach(restoreText);
    pendingEntries.forEach((timer) => window.clearTimeout(timer));
    pendingEntries.clear();
    document.querySelectorAll(".ascii-image-overlay").forEach((canvas) => canvas.remove());
  }

  if (typeof reducedMotion.addEventListener === "function") {
    reducedMotion.addEventListener("change", handleReducedMotionChange);
  } else {
    reducedMotion.addListener(handleReducedMotionChange);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) activeStates.forEach(restoreText);
  });

  window.PORTFOLIO_ASCII_EFFECTS = Object.freeze({
    setScrollProgress,
    revealImage,
  });
})();
