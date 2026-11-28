(() => {
  const GLYPHS = Array.from(".,:;!|/\\-_=+*()[]{}<>iIl1tLrsvxzYVXTUQ0O#%$&@M8");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const textStates = new WeakMap();
  let sequence = 0;

  const clamp = (value) => Math.min(1, Math.max(0, value));
  const smoothstep = (value) => value * value * (3 - 2 * value);

  function createTextState(element) {
    const source = (element.innerText || element.textContent || "").replace(/\s+/g, " ").trim();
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
    overlay.style.letterSpacing = style.letterSpacing;
    overlay.style.wordSpacing = style.wordSpacing;
    overlay.style.lineHeight = style.lineHeight;
    overlay.style.textAlign = style.textAlign;
    overlay.style.whiteSpace = style.whiteSpace;
    element.classList.add("ascii-text-effect");
    element.appendChild(overlay);

    const state = {
      element,
      overlay,
      chars: Array.from(source),
      seed: sequence++ * 31,
      lastPaintAt: 0,
      lastProgress: -1,
    };
    textStates.set(element, state);
    return state;
  }

  function restoreText(state) {
    state.element.classList.remove("is-ascii-active");
    state.overlay.remove();
    textStates.delete(state.element);
  }

  function drawGlyphText(state, progress, tick) {
    const front = progress * (state.chars.length + 9) - 9;
    let index = 0;
    state.overlay.textContent = state.chars.map((character) => {
      const currentIndex = index++;
      if (/\s/.test(character) || currentIndex < front - 2) return character;
      const distance = currentIndex - front;
      const movingFront = distance >= -2 && distance <= 8;
      const glyphIndex = (state.seed + currentIndex * 17 + (movingFront ? tick * 7 : 0)) % GLYPHS.length;
      return GLYPHS[glyphIndex];
    }).join("");
    state.lastPaintAt = performance.now();
    state.lastProgress = progress;
  }

  function setScrollProgress(element, progress) {
    if (!element?.closest(".site-header")) return;
    const amount = clamp(progress);
    const existing = textStates.get(element);
    if (reducedMotion.matches || amount <= 0 || amount >= 1) {
      if (existing) restoreText(existing);
      return;
    }

    const state = existing || createTextState(element);
    if (!state) return;
    element.classList.add("is-ascii-active");
    const now = performance.now();
    if (now - state.lastPaintAt >= 48 || Math.abs(amount - state.lastProgress) >= 0.008) {
      drawGlyphText(state, smoothstep(amount), Math.floor(now / 56));
    }
  }

  window.PORTFOLIO_ASCII_EFFECTS = Object.freeze({ setScrollProgress });
})();
