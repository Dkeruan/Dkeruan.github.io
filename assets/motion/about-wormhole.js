(() => {
  const track = document.querySelector("[data-about-wormhole]");
  const stage = track?.querySelector(".about-wormhole-stage");
  const canvas = stage?.querySelector("canvas");
  const about = document.querySelector("#about");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (
    !track ||
    !stage ||
    !canvas ||
    !about ||
    document.documentElement.classList.contains("is-section-entry") ||
    document.documentElement.classList.contains("is-about-navigation") ||
    reducedMotion.matches
  ) return;

  const context = canvas.getContext("2d", { alpha: false });
  if (!context) return;

  const targetCanvas = document.createElement("canvas");
  const targetContext = targetCanvas.getContext("2d", { willReadFrequently: true });
  if (!targetContext) return;

  // Grid shape and camera trajectory are adapted from the supplied plunge demo.
  const grid = {
    width: 600,
    height: 420,
    spokes: 21,
    rings: 9,
    spokeSegments: 120,
    ringSegments: 180,
    depth: 1.1,
    curvature: 0.45,
    innerRadius: 0.02,
    outerRadius: 1.25,
    ringSpacing: 1.15,
    perspective: 0.6,
    zoom: 2.45,
    centerX: 300,
    centerY: 210,
    startElevation: 35.264 * Math.PI / 180,
    endDistance: 0.015,
    acceleration: 3,
    alignTime: 0.55,
    duration: 5,
    ringSpeed: 2.5,
  };
  const glyphs = Array.from(".,:;!|/\\-_=+*()[]{}<>iIl1tLrsvxzYVXTUQ0O#%$&@M8");
  const densityRamp = Array.from(".,:;!|/\\-_+=*#%$&@M8");
  const glyphIndices = new Map(glyphs.map((glyph, index) => [glyph, index]));
  const aboutText = [
    about.querySelector(".section-heading h2"),
    about.querySelector(".about-copy > p:first-child"),
    about.querySelector(".about-artwork h3"),
    about.querySelector(".about-artwork-note"),
  ].filter(Boolean);
  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
  const lerp = (start, end, amount) => start + (end - start) * amount;
  const smoothstep = (low, high, value) => {
    const amount = clamp((value - low) / (high - low));
    return amount * amount * (3 - 2 * amount);
  };
  const fract = (value) => value - Math.floor(value);
  const hash = (value) => fract(Math.sin(value * 127.1 + 311.7) * 43758.5453123);
  const pulseAt = (progress, center, width) => Math.max(0, 1 - Math.abs(progress - center) / width);

  let width = 0;
  let height = 0;
  let targetHeight = 0;
  let dpr = 1;
  let fontSize = 14;
  let cellWidth = 8.7;
  let cellHeight = 17.4;
  let atlas = null;
  let targetCells = [];
  let particles = [];
  let frame = 0;

  function surface(radius) {
    return grid.depth * Math.pow(radius / grid.outerRadius, grid.curvature) - grid.depth / 2;
  }

  function cameraAt(time) {
    const alignment = smoothstep(0, 1, time / grid.alignTime);
    const elevation = lerp(grid.startElevation, Math.PI / 2, alignment);
    const initialDistance = 1 / grid.perspective;
    const distance = initialDistance * Math.pow(
      grid.endDistance / initialDistance,
      Math.pow(time, grid.acceleration)
    );
    return {
      elevation,
      distance,
      target: surface(grid.innerRadius) * smoothstep(0, 1, time),
      focalLength: 155 * grid.zoom * initialDistance,
      near: Math.min(0.01, distance * 0.2),
    };
  }

  function cameraPoint(radius, theta, camera) {
    const x = radius * Math.cos(theta);
    const y = radius * Math.sin(theta);
    const z = surface(radius) - camera.target;
    const sinElevation = Math.sin(camera.elevation);
    const cosElevation = Math.cos(camera.elevation);
    return [
      x,
      z * cosElevation - y * sinElevation,
      camera.distance - (y * cosElevation + z * sinElevation),
    ];
  }

  function clipNearPlane(a, b, near) {
    const aVisible = a[2] >= near;
    const bVisible = b[2] >= near;
    if (!aVisible && !bVisible) return null;
    if (aVisible && bVisible) return [a, b];
    const amount = (near - a[2]) / (b[2] - a[2]);
    const intersection = [
      lerp(a[0], b[0], amount),
      lerp(a[1], b[1], amount),
      near,
    ];
    return aVisible ? [a, intersection] : [intersection, b];
  }

  function drawWrappedText(ctx, element, sectionRect) {
    const text = (element.innerText || element.textContent || "").replace(/\s+/g, " ").trim();
    if (!text) return;

    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    const size = Number.parseFloat(style.fontSize) || fontSize;
    const lineHeight = Number.parseFloat(style.lineHeight) || size * 1.5;
    const x = rect.left - sectionRect.left;
    const y = rect.top - sectionRect.top;
    const maxWidth = Math.max(cellWidth, Math.min(rect.width, width - x));
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`;
    ctx.fillStyle = "#fff";
    ctx.textBaseline = "top";
    if ("letterSpacing" in ctx) ctx.letterSpacing = style.letterSpacing;

    const words = text.split(" ");
    let line = "";
    let row = 0;
    words.forEach((word) => {
      const candidate = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        ctx.fillText(line, x, y + row * lineHeight, maxWidth);
        row += 1;
        line = word;
      } else {
        line = candidate;
      }
    });
    if (line) ctx.fillText(line, x, y + row * lineHeight, maxWidth);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
  }

  function buildAtlas() {
    const atlasCellWidth = Math.max(1, Math.ceil(cellWidth * dpr));
    const atlasCellHeight = Math.max(1, Math.ceil(cellHeight * dpr));
    atlas = document.createElement("canvas");
    atlas.width = atlasCellWidth * glyphs.length;
    atlas.height = atlasCellHeight;
    const atlasContext = atlas.getContext("2d");
    if (!atlasContext) return;
    atlasContext.setTransform(dpr, 0, 0, dpr, 0, 0);
    atlasContext.fillStyle = "#fff";
    atlasContext.font = `400 ${fontSize}px "IBM Plex Mono", monospace`;
    atlasContext.textAlign = "center";
    atlasContext.textBaseline = "middle";
    glyphs.forEach((glyph, index) => {
      atlasContext.fillText(glyph, index * cellWidth + cellWidth / 2, cellHeight / 2);
    });
  }

  function buildAboutCells() {
    const sectionRect = about.getBoundingClientRect();
    targetHeight = Math.max(height, Math.min(about.scrollHeight, height * 1.9));
    targetCanvas.width = Math.max(1, Math.ceil(width * dpr));
    targetCanvas.height = Math.max(1, Math.ceil(targetHeight * dpr));
    targetContext.setTransform(dpr, 0, 0, dpr, 0, 0);
    targetContext.clearRect(0, 0, width, targetHeight);
    aboutText.forEach((element) => drawWrappedText(targetContext, element, sectionRect));

    const pixels = targetContext.getImageData(0, 0, targetCanvas.width, targetCanvas.height).data;
    const columns = Math.ceil(width / cellWidth);
    const rows = Math.ceil(targetHeight / cellHeight);
    const sampleStep = Math.max(1, Math.round(dpr * 1.5));
    const cells = [];
    for (let row = 0; row < rows; row += 1) {
      const top = Math.floor(row * cellHeight * dpr);
      const bottom = Math.min(targetCanvas.height, Math.ceil((row + 1) * cellHeight * dpr));
      for (let column = 0; column < columns; column += 1) {
        const left = Math.floor(column * cellWidth * dpr);
        const right = Math.min(targetCanvas.width, Math.ceil((column + 1) * cellWidth * dpr));
        let coverage = 0;
        let samples = 0;
        for (let py = top; py < bottom; py += sampleStep) {
          for (let px = left; px < right; px += sampleStep) {
            coverage += pixels[(py * targetCanvas.width + px) * 4 + 3] / 255;
            samples += 1;
          }
        }
        const ink = coverage / Math.max(1, samples);
        if (ink < 0.035) continue;
        const brightness = Math.sqrt(ink);
        const densityIndex = Math.round(brightness * (densityRamp.length - 1));
        cells.push({
          x: column * cellWidth + cellWidth / 2,
          y: row * cellHeight + cellHeight / 2,
          row,
          brightness,
          glyphIndex: glyphIndices.get(densityRamp[densityIndex]) ?? 0,
          seed: hash(row * columns + column + 1),
        });
      }
    }

    const maximumCells = 3800;
    if (cells.length > maximumCells) {
      const stride = Math.ceil(cells.length / maximumCells);
      targetCells = cells.filter((_, index) => index % stride === 0);
    } else {
      targetCells = cells;
    }
  }

  function buildParticles() {
    const count = Math.min(320, Math.max(160, Math.round(width * height / 2800)));
    particles = Array.from({ length: count }, (_, index) => {
      const seed = hash(index + 29);
      return {
        seed,
        delay: hash(index + 241) * 0.075,
        size: 0.78 + hash(index + 419) * 0.48,
        direction: seed > 0.5 ? 1 : -1,
        spoke: Math.floor(hash(index + 607) * grid.spokes),
        glyph: Math.floor(hash(index + 809) * glyphs.length),
      };
    });
  }

  function resize() {
    width = Math.max(1, stage.clientWidth);
    height = Math.max(1, stage.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const baseFontSize = width < 620 ? 12 : 15;
    const estimateHeight = Math.max(height, Math.min(about.scrollHeight || height, height * 1.9));
    const estimate = width * estimateHeight / ((baseFontSize * 0.62) * (baseFontSize * 1.24));
    fontSize = baseFontSize * Math.max(1, Math.sqrt(estimate / 3800));
    cellWidth = fontSize * 0.62;
    cellHeight = fontSize * 1.24;

    canvas.width = Math.max(1, Math.ceil(width * dpr));
    canvas.height = Math.max(1, Math.ceil(height * dpr));
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildAtlas();
    buildAboutCells();
    buildParticles();
  }

  function drawGlyphTo(target, index, x, y, alpha, scale = 1) {
    if (!atlas || alpha <= 0.01 || x < -cellWidth || x > width + cellWidth || y < -cellHeight || y > height + cellHeight) return;
    const sourceWidth = Math.ceil(cellWidth * dpr);
    const sourceHeight = Math.ceil(cellHeight * dpr);
    target.globalAlpha = clamp(alpha);
    target.drawImage(
      atlas,
      (index % glyphs.length) * sourceWidth,
      0,
      sourceWidth,
      sourceHeight,
      x - cellWidth * scale / 2,
      y - cellHeight * scale / 2,
      cellWidth * scale,
      cellHeight * scale
    );
  }

  function drawGlyph(index, x, y, alpha, scale = 1) {
    drawGlyphTo(context, index, x, y, alpha, scale);
  }

  function gridTransform() {
    // Preserve the reference's 10:7 viewport; camera motion comes from the
    // reversed 3D camera trajectory, not a screen-space zoom.
    const fitScale = Math.min(width / grid.width, height / grid.height);
    const baseOffsetX = (width - grid.width * fitScale) / 2;
    const baseOffsetY = (height - grid.height * fitScale) / 2;
    return {
      scale: fitScale,
      offsetX: baseOffsetX,
      offsetY: baseOffsetY,
    };
  }

  function screenPoint(point, transform) {
    return {
      x: transform.offsetX + point.x * transform.scale,
      y: transform.offsetY + point.y * transform.scale,
    };
  }

  function orientationGlyph(angle) {
    angle = (angle + Math.PI) % Math.PI;
    if (angle < Math.PI / 8 || angle >= 7 * Math.PI / 8) return "-";
    if (angle < 3 * Math.PI / 8) return "\\";
    if (angle < 5 * Math.PI / 8) return "|";
    return "/";
  }

  function clipScreenSegment(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const p = [-dx, dx, -dy, dy];
    const q = [a.x, width - a.x, a.y, height - a.y];
    let start = 0;
    let end = 1;
    for (let index = 0; index < 4; index += 1) {
      if (p[index] === 0) {
        if (q[index] < 0) return null;
      } else {
        const amount = q[index] / p[index];
        if (p[index] < 0) start = Math.max(start, amount);
        else end = Math.min(end, amount);
        if (start > end) return null;
      }
    }
    return [
      { x: a.x + dx * start, y: a.y + dy * start },
      { x: a.x + dx * end, y: a.y + dy * end },
    ];
  }

  function addGridSegment(a, b, pathId, opacity, cells, columns) {
    const clipped = clipScreenSegment(a, b);
    if (!clipped) return;
    const [start, end] = clipped;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const normalizedDx = dx / cellWidth;
    const normalizedDy = dy / cellHeight;
    const steps = Math.max(1, Math.ceil(Math.hypot(normalizedDx, normalizedDy) * 1.2));
    const angle = Math.atan2(normalizedDy, normalizedDx);
    const glyph = orientationGlyph(angle);

    for (let step = 0; step <= steps; step += 1) {
      const amount = step / steps;
      const x = start.x + dx * amount;
      const y = start.y + dy * amount;
      const column = Math.min(columns - 1, Math.floor(x / cellWidth));
      const row = Math.min(Math.ceil(height / cellHeight) - 1, Math.floor(y / cellHeight));
      const cellIndex = row * columns + column;
      let cell = cells.get(cellIndex);
      if (!cell) {
        cell = { column, row, glyph, alpha: opacity, pathId, angle, crossed: false };
        cells.set(cellIndex, cell);
        continue;
      }
      const rawAngleDifference = Math.abs(angle - cell.angle) % Math.PI;
      const angleDifference = Math.min(rawAngleDifference, Math.PI - rawAngleDifference);
      if (cell.pathId !== pathId && angleDifference > Math.PI / 5 && angleDifference < 4 * Math.PI / 5) {
        cell.crossed = true;
      }
      if (opacity > cell.alpha) {
        cell.alpha = opacity;
        cell.glyph = glyph;
      }
      cell.angle = angle;
    }
  }

  function projectCameraPoint(point, camera, transform) {
    if (point[2] < camera.near) return null;
    return screenPoint({
      x: grid.centerX + camera.focalLength * point[0] / point[2],
      y: grid.centerY - camera.focalLength * point[1] / point[2],
    }, transform);
  }

  function addProjectedCurve(pointAt, segmentCount, pathId, opacity, camera, transform, cells, columns) {
    let previous = pointAt(0);
    for (let sample = 1; sample <= segmentCount; sample += 1) {
      const next = pointAt(sample / segmentCount);
      const clipped = clipNearPlane(previous, next, camera.near);
      if (clipped) {
        const start = projectCameraPoint(clipped[0], camera, transform);
        const end = projectCameraPoint(clipped[1], camera, transform);
        if (start && end) addGridSegment(start, end, pathId, opacity, cells, columns);
      }
      previous = next;
    }
  }

  function drawAsciiGrid(progress, opacity) {
    const cameraTime = 1 - clamp(progress / 0.62);
    const camera = cameraAt(cameraTime);
    const transform = gridTransform();
    transform.camera = camera;
    const columns = Math.ceil(width / cellWidth);
    const cells = new Map();

    const throatPoints = [];
    for (let spoke = 0; spoke < grid.spokes; spoke += 1) {
      const point = projectCameraPoint(
        cameraPoint(grid.innerRadius, spoke * Math.PI * 2 / grid.spokes, camera),
        camera,
        transform
      );
      if (point) throatPoints.push(point);
    }
    transform.throatX = throatPoints.reduce((sum, point) => sum + point.x, 0) / Math.max(1, throatPoints.length);
    transform.throatY = throatPoints.reduce((sum, point) => sum + point.y, 0) / Math.max(1, throatPoints.length);
    if (opacity <= 0.01) return transform;

    // Reverse the reference animation's inward ring phase: as scroll advances,
    // camera time falls and the rings move out from the throat.
    for (let ring = 0; ring < grid.rings; ring += 1) {
      const u = fract(ring / grid.rings - cameraTime * grid.duration * grid.ringSpeed / grid.rings);
      const radius = grid.innerRadius + (grid.outerRadius - grid.innerRadius) * Math.pow(u, grid.ringSpacing);
      const edgeFade = clamp(Math.min(u / 0.025, (1 - u) / 0.025));
      if (edgeFade <= 0.01) continue;
      addProjectedCurve(
        (angleProgress) => cameraPoint(radius, angleProgress * Math.PI * 2, camera),
        grid.ringSegments,
        `ring-${ring}`,
        opacity * edgeFade,
        camera,
        transform,
        cells,
        columns
      );
    }

    for (let spoke = 0; spoke < grid.spokes; spoke += 1) {
      const theta = spoke * Math.PI * 2 / grid.spokes;
      addProjectedCurve(
        (radialProgress) => cameraPoint(
          lerp(grid.innerRadius, grid.outerRadius, radialProgress),
          theta,
          camera
        ),
        grid.spokeSegments,
        `spoke-${spoke}`,
        opacity * 0.92,
        camera,
        transform,
        cells,
        columns
      );
    }

    for (const cell of cells.values()) {
      const glyph = cell.crossed ? "+" : cell.glyph;
      drawGlyph(glyphIndices.get(glyph) ?? 0,
        cell.column * cellWidth + cellWidth / 2,
        cell.row * cellHeight + cellHeight / 2,
        cell.alpha,
        1.02);
    }
    return transform;
  }

  function drawOutflow(progress, transform) {
    if (progress < 0.64 || progress > 0.9) return;
    particles.forEach((particle, index) => {
      const local = clamp((progress - 0.64 - particle.delay) / 0.18);
      if (local <= 0.01 || local >= 0.99) return;
      const eased = 1 - Math.pow(1 - local, 1.8);
      const spokeAngle = particle.spoke * Math.PI * 2 / grid.spokes;
      const theta = spokeAngle + particle.direction * local * 0.12;
      const radius = lerp(grid.innerRadius, grid.outerRadius, eased);
      const point = projectCameraPoint(cameraPoint(radius, theta, transform.camera), transform.camera, transform);
      const previousRadius = lerp(grid.innerRadius, grid.outerRadius, Math.max(0, eased - 0.055));
      const previousPoint = projectCameraPoint(cameraPoint(previousRadius, theta, transform.camera), transform.camera, transform);
      if (!point || !previousPoint) return;
      const alpha = smoothstep(0, 0.12, local) * (1 - smoothstep(0.82, 1, local)) * 0.82;
      const glyphIndex = Math.floor(particle.glyph + progress * 31 + index * 0.07) % glyphs.length;
      drawGlyph(glyphIndex, previousPoint.x, previousPoint.y, alpha * 0.18, particle.size * 0.86);
      drawGlyph(glyphIndex, point.x, point.y, alpha, particle.size);
    });
  }

  function drawAboutCells(progress, sectionTop, centerX, centerY, pageReveal) {
    const pulse = Math.max(
      pulseAt(progress, 0.875, 0.014),
      pulseAt(progress, 0.91, 0.014),
      pulseAt(progress, 0.945, 0.012)
    );
    const maxRadius = Math.hypot(width, height) * 1.2;

    targetCells.forEach((cell, index) => {
      const targetX = cell.x;
      const targetY = cell.y + sectionTop;
      const dx = targetX - centerX;
      const dy = targetY - centerY;
      const distance = clamp(Math.hypot(dx, dy) / maxRadius);
      const start = 0.79 + distance * 0.045 + cell.seed * 0.008;
      const local = smoothstep(start, Math.min(0.985, start + 0.13), progress);
      if (local <= 0.015) return;

      const angle = Math.atan2(dy, dx);
      const turn = (1 - local) * (1.25 + cell.seed * 2.2) * (cell.seed < 0.5 ? -1 : 1);
      const launchRadius = cellWidth * (0.8 + cell.seed * 1.4);
      let x = centerX + Math.cos(angle - turn) * launchRadius + (targetX - centerX) * local;
      const y = centerY + Math.sin(angle - turn) * launchRadius + (targetY - centerY) * local;
      const affectedBand = pulse > 0.01 && hash(cell.row * 31 + 7) < 0.18 + pulse * 0.3;
      const offset = affectedBand
        ? (hash(cell.row * 23 + 11) < 0.5 ? -1 : 1) * pulse * (3 + hash(cell.row + 59) * 13)
        : 0;
      const alpha = clamp(cell.brightness * 1.3, 0.32, 1) * smoothstep(0.015, 0.2, local);
      let glyphIndex = cell.glyphIndex;
      if (pulse > 0.08 && hash(index + Math.floor(progress * 900)) < pulse * 0.24) {
        glyphIndex = Math.floor(hash(index * 13 + Math.floor(progress * 80)) * glyphs.length);
      }

      if (affectedBand && Math.abs(offset) > 1.5) {
        drawGlyph(glyphIndex, x - offset, y, alpha * pulse * 0.22);
      }
      x += offset;
      drawGlyph(glyphIndex, x, y, alpha * (1 - pageReveal * 0.18));
    });
  }

  function render(progress, sectionTop, pageReveal) {
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    context.fillStyle = "#000";
    context.fillRect(0, 0, width, height);

    const gridOpacity = 1 - smoothstep(0.75, 0.87, progress);
    const transform = drawAsciiGrid(progress, gridOpacity);
    drawOutflow(progress, transform);
    drawAboutCells(progress, sectionTop, transform.throatX, transform.throatY, pageReveal);
    context.globalAlpha = 1;
  }

  function update() {
    frame = 0;
    const trackRect = track.getBoundingClientRect();
    const travel = Math.max(1, track.offsetHeight - window.innerHeight);
    const progress = clamp(-trackRect.top / travel);
    const pageReveal = smoothstep(0.965, 0.995, progress);
    const sectionTop = about.getBoundingClientRect().top;
    const stageOpacity = (1 - pageReveal).toFixed(3);
    const pageOpacity = pageReveal.toFixed(3);

    if (stage.style.opacity !== stageOpacity) stage.style.opacity = stageOpacity;
    if (about.style.opacity !== pageOpacity) about.style.opacity = pageOpacity;
    about.inert = pageReveal < 0.98;
    about.style.pointerEvents = pageReveal >= 0.98 ? "auto" : "none";
    about.classList.toggle("is-about-settled", progress >= 0.94);

    const stageVisible = trackRect.bottom > 0 && trackRect.top < window.innerHeight;
    if (stageVisible && pageReveal < 1) render(progress, sectionTop, pageReveal);
  }

  function scheduleUpdate() {
    if (frame) return;
    frame = window.requestAnimationFrame(update);
  }

  function handleResize() {
    resize();
    scheduleUpdate();
  }

  resize();
  document.documentElement.classList.add("has-about-wormhole");
  about.inert = true;
  about.style.opacity = "0";
  update();
  window.addEventListener("scroll", scheduleUpdate, { passive: true });
  window.addEventListener("resize", handleResize, { passive: true });
  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(stage);
  resizeObserver.observe(about);
  document.fonts?.ready.then(handleResize);
})();
