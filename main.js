(() => {
  const canvas = document.querySelector("#ascii-scene");
  const nameNodes = document.querySelectorAll("[data-site-name]");

  const SITE_NAME = "Daniel Ruan";
  const GLYPHS = window.PORTFOLIO_ASCII?.glyphs ?? Array.from(".,:;!|/\\-_=+*()[]{}<>iIl1tLrsvxzYVXTUQ0O#%$&@M8");
  const SAMPLE_POINTS = [
    [0.19, 0.27],
    [0.5, 0.16],
    [0.81, 0.27],
    [0.19, 0.73],
    [0.5, 0.84],
    [0.81, 0.73],
  ];
  const DEFAULT_PROFILE = {
    duration: 19.7707,
    startRadius: 11,
    endRadius: 0.08,
    keys: [
      [0, 11],
      [2.5, 9.95],
      [5, 9.05],
      [7.5, 8],
      [10, 6.87],
      [12.5, 5.62],
      [15, 4.25],
      [17.5, 2.55],
      [19, 1.2],
      [19.7707, 0.08],
    ],
  };

  nameNodes.forEach((node) => {
    node.textContent = SITE_NAME;
  });
  document.title = `${SITE_NAME} — Creative Portfolio`;

  if (!canvas) return;

  const context = canvas.getContext("2d", { alpha: false });
  const sceneCanvas = document.createElement("canvas");
  const sceneContext = sceneCanvas.getContext("2d", {
    alpha: false,
    willReadFrequently: true,
  });

  if (!context || !sceneContext) {
    canvas.hidden = true;
    return;
  }

  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const hero = canvas.closest(".hero");
  const horizonTrack = hero?.closest("[data-horizon-track]");
  const siteHeader = hero?.querySelector(".site-header");
  const horizonCue = hero?.querySelector(".horizon-cue");
  const headerAsciiTargets = Array.from(siteHeader?.querySelectorAll(".wordmark-name, .wordmark-detail, .site-nav a") ?? []);
  if (horizonCue) headerAsciiTargets.push(horizonCue);
  const welcomeSection = document.querySelector("#welcome");
  const pageRoot = document.documentElement;
  const welcomeTitleFrame = welcomeSection?.querySelector(".welcome-title-frame");
  const welcomeTitle = welcomeSection?.querySelector(".welcome-title-sharp");
  const welcomeTitleHaze = welcomeSection?.querySelector(".welcome-title-haze");
  const welcomeDetails = welcomeSection?.querySelector(".welcome-details");
  const welcomeTitleLines = Array.from(welcomeTitle?.querySelectorAll(":scope > span") ?? []);
  const welcomeBioParagraphs = Array.from(welcomeSection?.querySelectorAll(".welcome-bio p") ?? []);
  const fontReady = document.fonts?.ready ?? Promise.resolve();
  const CACHE_BITS = 3;
  const CACHE_RANGE = 1 << CACHE_BITS;
  const CACHE_SIZE = 1 << (CACHE_BITS * (SAMPLE_POINTS.length + 1));

  const suppliedProfile = window.BLACKHOLE_ENTRY_PROFILE;
  const profile = suppliedProfile?.keys?.length > 1 ? suppliedProfile : DEFAULT_PROFILE;
  const formationTimelineDuration = 6.4;
  const formationDuration = 3.6;
  const formationTimeScale = formationTimelineDuration / formationDuration;
  const formationSettleDuration = 0.85;
  const headerRevealStart = formationDuration - formationSettleDuration;
  let glyphProfiles = [];
  let glyphCache = new Uint8Array(CACHE_SIZE);
  let layout = null;
  let elapsed = motionPreference.matches ? formationDuration : 0;
  let startAt = performance.now() - elapsed * 1000;
  let lastFrameAt = 0;
  let animationFrame = 0;
  let sceneWasVisible = true;
  let paused = motionPreference.matches;
  let scrollProgress = 0;
  let scrollOrigin = horizonTrack
    ? window.scrollY + horizonTrack.getBoundingClientRect().top
    : window.scrollY;
  let scrollDistance = Math.max(
    1,
    (horizonTrack?.getBoundingClientRect().height ?? 0) - window.innerHeight
  );
  let scrollRangeActivated = false;
  let scrollDirty = true;
  let onScreen = true;
  let initialized = false;

  hero.classList.add("is-scroll-sequence");
  if (siteHeader) siteHeader.inert = true;
  if (elapsed < formationDuration) pageRoot.classList.add("is-forming");

  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
  const smoothstep = (low, high, value) => {
    const amount = clamp((value - low) / (high - low));
    return amount * amount * (3 - 2 * amount);
  };
  const fract = (value) => value - Math.floor(value);
  const hash = (value) => fract(Math.sin(value * 127.1 + 311.7) * 43758.5453123);
  const mix = (start, end, amount) => start + (end - start) * amount;
  const horizonScrollProgress = (() => {
    const keys = profile.keys;
    for (let index = 0; index < keys.length - 1; index += 1) {
      const [startTime, startRadius] = keys[index];
      const [endTime, endRadius] = keys[index + 1];
      if (startRadius >= 1 && endRadius <= 1) {
        const portion = (1 - startRadius) / (endRadius - startRadius);
        return clamp((startTime + (endTime - startTime) * portion) / profile.duration);
      }
    }
    return 0.96;
  })();
  const diveScrollEnd = 0.88;
  const welcomeHoldStart = 0.78;
  const horizonRevealStart = horizonScrollProgress * diveScrollEnd;
  const welcomeRevealStart = Math.max(0, horizonRevealStart - 0.08);
  const welcomeTextStart = welcomeRevealStart;
  const headerExitEnd = 0.12;
  const cueFadeStart = 0.02;
  const cueFadeEnd = 0.12;

  document.documentElement.classList.add("has-horizon-sequence");
  if (welcomeSection) welcomeSection.inert = true;
  document.querySelector(".skip-link")?.addEventListener("click", () => {
    pageRoot.classList.remove("is-forming");
  });

  function sampleProfile(time) {
    const keys = profile.keys;
    if (time <= keys[0][0]) return keys[0][1];
    if (time >= keys[keys.length - 1][0]) return keys[keys.length - 1][1];

    let low = 0;
    let high = keys.length - 1;
    while (low + 1 < high) {
      const middle = (low + high) >> 1;
      if (keys[middle][0] <= time) low = middle;
      else high = middle;
    }

    const [startTime, startRadius] = keys[low];
    const [endTime, endRadius] = keys[high];
    const fraction = (time - startTime) / (endTime - startTime);
    return startRadius + (endRadius - startRadius) * fraction;
  }

  function radiusToProgress(radius) {
    return clamp((profile.startRadius - radius) / (profile.startRadius - profile.endRadius));
  }

  function averagePatch(pixels, width, height, x, y, radius) {
    const centerX = Math.round(x);
    const centerY = Math.round(y);
    let total = 0;
    let count = 0;

    for (let offsetY = -radius; offsetY <= radius; offsetY += 1) {
      const sampleY = centerY + offsetY;
      if (sampleY < 0 || sampleY >= height) continue;
      for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
        const sampleX = centerX + offsetX;
        if (sampleX < 0 || sampleX >= width) continue;
        total += pixels[(sampleY * width + sampleX) * 4] / 255;
        count += 1;
      }
    }

    return count ? total / count : 0;
  }

  function createGlyphProfiles(cellWidth, cellHeight, fontSize) {
    const scale = 3;
    const atlas = document.createElement("canvas");
    atlas.width = Math.ceil(cellWidth * scale);
    atlas.height = Math.ceil(cellHeight * scale);
    const atlasContext = atlas.getContext("2d", { willReadFrequently: true });
    if (!atlasContext) return [];

    atlasContext.setTransform(scale, 0, 0, scale, 0, 0);
    atlasContext.font = `400 ${fontSize}px "IBM Plex Mono", monospace`;
    atlasContext.textAlign = "center";
    atlasContext.textBaseline = "middle";
    atlasContext.fillStyle = "#fff";

    const profiles = GLYPHS.map((character) => {
      atlasContext.clearRect(0, 0, cellWidth, cellHeight);
      atlasContext.fillText(character, cellWidth / 2, cellHeight / 2);
      const image = atlasContext.getImageData(0, 0, atlas.width, atlas.height);
      const vector = SAMPLE_POINTS.map(([x, y]) =>
        averagePatch(image.data, atlas.width, atlas.height, x * atlas.width, y * atlas.height, 1)
      );
      return {
        character,
        vector,
        density: vector.reduce((sum, value) => sum + value, 0) / vector.length,
      };
    });

    const componentMax = SAMPLE_POINTS.map((_, index) =>
      Math.max(...profiles.map((entry) => entry.vector[index]), 0.001)
    );

    return profiles.map((entry) => ({
      ...entry,
      normalized: entry.vector.map((value, index) => value / componentMax[index]),
    }));
  }

  function quantizeVector(vector, density) {
    let key = 0;
    for (let index = 0; index < vector.length; index += 1) {
      const bucket = Math.min(CACHE_RANGE - 1, Math.floor(clamp(vector[index]) * CACHE_RANGE));
      key = (key << CACHE_BITS) | bucket;
    }
    const densityBucket = Math.min(CACHE_RANGE - 1, Math.floor(clamp(density) * CACHE_RANGE));
    return (key << CACHE_BITS) | densityBucket;
  }

  function chooseGlyph(values) {
    let maximum = 0;
    let sum = 0;
    for (const value of values) {
      maximum = Math.max(maximum, value);
      sum += value;
    }
    const density = sum / values.length;
    if (maximum < 0.038 || !glyphProfiles.length) return -1;

    const shape = values.map((value) => Math.pow(value / maximum, 1.22));
    const cacheKey = quantizeVector(shape, density);
    const cached = glyphCache[cacheKey];
    if (cached) return cached - 1;

    let bestIndex = 0;
    let bestDistance = Infinity;
    for (let glyphIndex = 0; glyphIndex < glyphProfiles.length; glyphIndex += 1) {
      const glyph = glyphProfiles[glyphIndex];
      let distance = (glyph.density - density) ** 2 * 1.1;
      for (let component = 0; component < shape.length; component += 1) {
        distance += (glyph.normalized[component] - shape[component]) ** 2;
      }
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = glyphIndex;
      }
    }

    glyphCache[cacheKey] = bestIndex + 1;
    return bestIndex;
  }

  function strokeEllipse(ctx, radiusX, radiusY, start, end, lineWidth, opacity, blur = 0, dash, dashOffset = 0) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, radiusX, radiusY, 0, start, end);
    if (dash) {
      ctx.setLineDash(dash);
      ctx.lineDashOffset = dashOffset;
    }
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = `rgba(255,255,255,${opacity})`;
    ctx.shadowColor = "rgba(255,255,255,0.95)";
    ctx.shadowBlur = blur;
    ctx.stroke();
    ctx.restore();
  }

  function drawOrbitingMatter(ctx, unit, time, formation) {
    const radialBands = 7;
    const particlesPerBand = 56;

    ctx.save();
    ctx.lineCap = "round";
    for (let band = 0; band < radialBands; band += 1) {
      const bandProgress = band / (radialBands - 1);
      for (let particle = 0; particle < particlesPerBand; particle += 1) {
        const index = band * particlesPerBand + particle;
        const seed = hash(index + 17);
        const radial = 0.17 + bandProgress * 0.26 + (seed - 0.5) * 0.012;
        const orbitX = unit * radial;
        const orbitY = unit * (0.048 + radial * 0.235);
        const speed = 0.38 * Math.pow(0.43 / radial, 1.5);
        const phase = (particle / particlesPerBand) * Math.PI * 2 + hash(index + 811) * 0.08;
        const angle = phase + time * speed;
        const trailAngle = angle - speed * (0.1 + seed * 0.17);
        const x = Math.cos(angle) * orbitX;
        const y = Math.sin(angle) * orbitY;
        const trailX = Math.cos(trailAngle) * orbitX;
        const trailY = Math.sin(trailAngle) * orbitY;
        const beaming = 0.22 + 0.78 * Math.pow(Math.max(0, Math.cos(angle - 0.35)), 1.8);
        const opacity = formation * (0.12 + seed * 0.15 + beaming * 0.66);

        ctx.beginPath();
        ctx.moveTo(trailX, trailY);
        ctx.lineTo(x, y);
        ctx.strokeStyle = `rgba(255,255,255,${opacity})`;
        ctx.lineWidth = 1 + seed * 1.7;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawAccretionScene(ctx, width, height, time, formation, lensing) {
    const unit = Math.min(width, height);
    const centerX = width * 0.5;
    const centerY = height * 0.49;
    const shadowRadius = unit * 0.105;
    const ringRadius = shadowRadius * 1.14;

    ctx.save();
    ctx.translate(centerX, centerY);

    // Broken orbital lanes move at different rates, with the inner material moving fastest.
    for (let lane = 0; lane < 6; lane += 1) {
      const progress = lane / 5;
      const radiusX = unit * (0.185 + progress * 0.225);
      const radiusY = unit * (0.052 + progress * 0.054);
      const laneSpeed = 0.38 * Math.pow(0.43 / (radiusX / unit), 1.5);
      const dash = unit * (0.009 + progress * 0.006);
      const gap = unit * (0.012 + progress * 0.009);
      strokeEllipse(
        ctx,
        radiusX,
        radiusY,
        0,
        Math.PI * 2,
        unit * (0.0026 + (1 - progress) * 0.0012),
        formation * (0.24 - progress * 0.1),
        unit * 0.012,
        [dash, gap],
        -time * laneSpeed * unit * 0.009
      );
    }

    // Individual ASCII highlights shear around the disk; inner orbits complete sooner.
    drawOrbitingMatter(ctx, unit, time, formation);

    // The far side bends into an arc above the shadow; the near side wraps below it.
    const lensX = shadowRadius * 2.45;
    const lensY = shadowRadius * 1.88;
    const lensDash = [unit * 0.014, unit * 0.02];
    const lensOpacity = formation * (0.18 + lensing * 0.64);
    strokeEllipse(ctx, lensX, lensY, Math.PI, Math.PI * 2, unit * 0.008, lensOpacity, unit * 0.034, lensDash, -time * unit * 0.055);
    strokeEllipse(ctx, lensX, lensY, 0, Math.PI, unit * 0.008, lensOpacity * 0.78, unit * 0.028, lensDash, -time * unit * 0.055);

    // Higher-order lensed images become visible as thin echoes near the photon sphere.
    for (let order = 0; order < 2; order += 1) {
      const scale = 2.82 + order * 0.34;
      const echoX = shadowRadius * scale;
      const echoY = shadowRadius * (1.94 + order * 0.18);
      const echoOpacity = formation * lensing * (0.3 - order * 0.1);
      const echoDash = [unit * (0.01 - order * 0.002), unit * (0.025 + order * 0.006)];
      const echoOffset = time * unit * (0.035 + order * 0.012);
      strokeEllipse(ctx, echoX, echoY, Math.PI, Math.PI * 2, unit * 0.0045, echoOpacity, unit * 0.02, echoDash, echoOffset);
      strokeEllipse(ctx, echoX, echoY, 0, Math.PI, unit * 0.0045, echoOpacity * 0.72, unit * 0.016, echoDash, echoOffset);
    }

    // Segmented photon light races around the circular shadow; the approaching crescent is brighter.
    const ringDash = [unit * 0.009, unit * 0.014];
    strokeEllipse(ctx, ringRadius * 1.04, ringRadius * 1.04, 0, Math.PI * 2, unit * 0.014, formation * 0.42, unit * 0.04, ringDash, -time * unit * 0.09);
    strokeEllipse(ctx, ringRadius, ringRadius, 0, Math.PI * 2, unit * 0.008, formation * 0.66, unit * 0.022, ringDash, time * unit * 0.075);
    strokeEllipse(ctx, ringRadius * 1.006, ringRadius * 1.006, -Math.PI * 0.34, Math.PI * 0.34, unit * 0.013, formation * 0.94, unit * 0.035, [unit * 0.012, unit * 0.01], -time * unit * 0.09);

    // Occlude every background glyph and lensing trace behind the event-horizon shadow.
    // The lower disk arc stays outside this silhouette, so the near-side flow remains visible.
    ctx.beginPath();
    ctx.arc(0, 0, shadowRadius * 1.08, 0, Math.PI * 2);
    ctx.fillStyle = "#000";
    ctx.shadowColor = "rgba(0,0,0,0)";
    ctx.shadowBlur = 0;
    ctx.fill();
    ctx.restore();
  }

  function drawFormationScene(ctx, width, height, time) {
    const formationTime = time * formationTimeScale;
    const unit = Math.min(width, height);
    const centerX = width * 0.5;
    const centerY = height * 0.49;
    const expansion = smoothstep(0.75, 2.0, formationTime);
    const collapse = smoothstep(2.2, 2.55, formationTime);
    const giantRadius = unit * mix(0.032, 0.15, expansion);
    const starRadius = mix(giantRadius, unit * 0.009, collapse);
    const coreVisibility = 1 - smoothstep(2.49, 2.86, formationTime);
    const planetVisibility = 1 - expansion;
    const flash = Math.exp(-(((formationTime - 2.63) / 0.2) ** 2));
    const planets = [
      { orbit: 0.092, size: 0.007, speed: 0.56, phase: 0.36 },
      { orbit: 0.198, size: 0.009, speed: 0.34, phase: 2.33 },
      { orbit: 0.315, size: 0.0065, speed: 0.22, phase: 4.55 },
    ];

    ctx.save();
    ctx.translate(centerX, centerY);

    const orbitOpacity = planetVisibility * (1 - collapse * 0.8);
    for (let index = 0; index < planets.length; index += 1) {
      const planet = planets[index];
      const orbit = unit * planet.orbit;
      ctx.beginPath();
      ctx.ellipse(0, 0, orbit, orbit * 0.56, 0, 0, Math.PI * 2);
      ctx.setLineDash([unit * 0.004, unit * 0.012]);
      ctx.lineWidth = unit * 0.0017;
      ctx.strokeStyle = `rgba(255,255,255,${orbitOpacity * 0.29})`;
      ctx.stroke();

      const orbitChange = smoothstep(3.18, 4.72, formationTime) * (index === 0 ? 0 : 0.36);
      const currentOrbit = orbit * (1 + orbitChange);
      const angle = planet.phase + formationTime * planet.speed;
      const x = Math.cos(angle) * currentOrbit;
      const y = Math.sin(angle) * currentOrbit * 0.56;
      const swallowed = smoothstep(currentOrbit - unit * 0.014, currentOrbit + unit * 0.018, starRadius);
      const alpha = planetVisibility * (1 - swallowed);

      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#fff";
      ctx.shadowColor = "rgba(255,255,255,0.88)";
      ctx.shadowBlur = unit * 0.01;
      ctx.beginPath();
      ctx.arc(x, y, unit * planet.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);

    if (coreVisibility > 0.005) {
      const glowRadius = Math.max(unit * 0.025, starRadius * 2.25);
      const glow = ctx.createRadialGradient(0, 0, starRadius * 0.12, 0, 0, glowRadius);
      glow.addColorStop(0, `rgba(255,255,255,${coreVisibility})`);
      glow.addColorStop(0.28, `rgba(255,255,255,${coreVisibility * 0.74})`);
      glow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.globalAlpha = 1;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, glowRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${coreVisibility})`;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(unit * 0.003, starRadius * 0.42), 0, Math.PI * 2);
      ctx.fill();
    }

    const explosionAge = formationTime - 2.55;
    if (explosionAge >= 0) {
      const shockProgress = clamp(explosionAge / 1.8);
      const shockRadius = unit * (0.026 + shockProgress * 0.78);
      const shockFade = 1 - smoothstep(0, 1.8, explosionAge);
      strokeEllipse(
        ctx,
        shockRadius,
        shockRadius * 0.96,
        0,
        Math.PI * 2,
        unit * 0.0025,
        shockFade * 0.56,
        unit * 0.012,
        [unit * 0.032, unit * 0.021],
        -formationTime * unit * 0.018
      );
    }

    ctx.globalAlpha = 1;
    ctx.restore();

    if (flash > 0.005) {
      const pulseRadius = unit * (0.018 + flash * 0.075);
      const pulse = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, pulseRadius);
      pulse.addColorStop(0, `rgba(255,255,255,${flash * 0.92})`);
      pulse.addColorStop(0.35, `rgba(255,255,255,${flash * 0.38})`);
      pulse.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = pulse;
      ctx.beginPath();
      ctx.arc(centerX, centerY, pulseRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fallback matter forms the first disk; the far-field stars fade as the camera closes in.
    const diskFormation = smoothstep(3.15, formationTimelineDuration, formationTime);
    if (formationTime >= 2.86) {
      drawAccretionScene(ctx, width, height, formationTime - formationTimelineDuration, diskFormation, 0);
    }
  }

  function paintAsciiScene(lightVisibility = 1) {
    const { width, height, dpr, sourceScale, cellWidth, cellHeight, columns, rows } = layout;
    const source = sceneContext.getImageData(0, 0, sceneCanvas.width, sceneCanvas.height);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.fillStyle = "#000";
    context.fillRect(0, 0, width, height);
    context.font = `400 ${layout.fontSize}px "IBM Plex Mono", monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";

    for (let row = 0; row < rows; row += 1) {
      const y = row * cellHeight;
      for (let column = 0; column < columns; column += 1) {
        const x = column * cellWidth;

        const samples = SAMPLE_POINTS.map(([offsetX, offsetY]) =>
          averagePatch(
            source.data,
            source.width,
            source.height,
            (x + offsetX * cellWidth) * sourceScale,
            (y + offsetY * cellHeight) * sourceScale,
            1
          )
        );
        const glyphIndex = chooseGlyph(samples);
        if (glyphIndex < 0) continue;

        const maximum = Math.max(...samples);
        context.globalAlpha = Math.min(0.98, 0.46 + maximum * 0.62) * lightVisibility;
        context.fillStyle = "#fff";
        context.fillText(
          glyphProfiles[glyphIndex].character,
          x + cellWidth / 2,
          y + cellHeight / 2,
          cellWidth * 1.08
        );
      }
    }
    context.globalAlpha = 1;
  }

  function updateScrollProgress() {
    if (!scrollRangeActivated && horizonTrack) {
      const currentScroll = window.scrollY;
      const trackBounds = horizonTrack.getBoundingClientRect();
      const trackTop = currentScroll + trackBounds.top;
      const appliedExtra = Number.parseFloat(
        horizonTrack.style.getPropertyValue("--horizon-stage-extra")
      ) || 0;
      const baseHeight = Math.max(1, trackBounds.height - appliedExtra);
      const sequenceDistance = Math.max(1, baseHeight - window.innerHeight);
      const neededExtra = Math.max(0, currentScroll - trackTop);

      if (Math.abs(neededExtra - appliedExtra) > 0.5) {
        horizonTrack.style.setProperty("--horizon-stage-extra", `${neededExtra}px`);
      }

      scrollDistance = sequenceDistance;
      if (elapsed < formationDuration) {
        scrollProgress = 0;
        scrollDirty = false;
        return;
      }

      scrollOrigin = currentScroll;
      scrollProgress = 0;
      scrollDirty = false;
      scrollRangeActivated = true;
      return;
    }

    if (elapsed < formationDuration) {
      scrollProgress = 0;
      scrollDirty = false;
      return;
    }
    if (!scrollRangeActivated) {
      const currentScroll = window.scrollY;
      const trackBounds = horizonTrack?.getBoundingClientRect();
      const trackHeight = trackBounds?.height ?? window.innerHeight + scrollDistance;
      const trackTop = currentScroll + (trackBounds?.top ?? 0);
      const sequenceDistance = Math.max(1, trackHeight - window.innerHeight);
      const currentTrackEnd = trackTop + trackHeight - window.innerHeight;
      const extension = Math.max(0, currentScroll + sequenceDistance - currentTrackEnd);

      if (extension > 0 && horizonTrack) {
        horizonTrack.style.setProperty("--horizon-stage-extra", `${extension}px`);
      }

      scrollOrigin = currentScroll;
      scrollDistance = sequenceDistance;
      scrollProgress = 0;
      scrollDirty = false;
      scrollRangeActivated = true;
      return;
    }
    if (!scrollDirty && scrollRangeActivated) return;

    if (!horizonTrack) {
      scrollProgress = 0;
      scrollDirty = false;
      scrollRangeActivated = true;
      return;
    }

    scrollProgress = clamp((window.scrollY - scrollOrigin) / scrollDistance);
    scrollDirty = false;
    scrollRangeActivated = true;
  }

  function getRevealProgress() {
    const storyProgress = clamp(scrollProgress / welcomeHoldStart);
    return {
      scene: smoothstep(welcomeRevealStart, Math.max(welcomeRevealStart + 0.01, horizonRevealStart), storyProgress),
      welcome: smoothstep(welcomeTextStart, 1, storyProgress),
    };
  }

  function updateHeroPresentation(totalElapsed, sceneExitProgress, welcomeProgress) {
    const formationReveal = smoothstep(headerRevealStart, formationDuration, totalElapsed);
    const headerExitProgress = smoothstep(0, headerExitEnd, scrollProgress);
    const cueFadeProgress = smoothstep(cueFadeStart, cueFadeEnd, scrollProgress);
    const headerOpacity = formationReveal * (1 - headerExitProgress);
    const cueOpacity = formationReveal * (1 - cueFadeProgress);
    const setOpacity = (node, value) => {
      if (!node) return;
      const opacity = clamp(value).toFixed(3);
      if (node.style.opacity !== opacity) node.style.opacity = opacity;
    };
    const asciiEffects = window.PORTFOLIO_ASCII_EFFECTS;
    headerAsciiTargets.forEach((node) => asciiEffects?.setScrollProgress(node, formationReveal));
    if (siteHeader) {
      setOpacity(siteHeader, headerOpacity);
      const headerOffset = motionPreference.matches ? 0 : -28 * headerExitProgress;
      const headerTransform = `translate3d(0, ${headerOffset.toFixed(2)}px, 0)`;
      if (siteHeader.style.transform !== headerTransform) {
        siteHeader.style.transform = headerTransform;
      }
      const shouldBeInteractive = headerOpacity >= 0.98;
      if (siteHeader.inert === shouldBeInteractive) siteHeader.inert = !shouldBeInteractive;
    }
    if (horizonCue) {
      setOpacity(horizonCue, cueOpacity);
    }
    setOpacity(welcomeSection, welcomeProgress);
    if (welcomeSection) welcomeSection.inert = welcomeProgress < 0.98;
    if (hero) hero.style.pointerEvents = sceneExitProgress >= 0.98 ? "none" : "";
    if (welcomeTitleFrame) {
      const revealScale = motionPreference.matches ? 1 : mix(0.84, 1, welcomeProgress);
      const welcomeTransform = `scale(${revealScale.toFixed(4)})`;
      if (welcomeTitleFrame.style.transform !== welcomeTransform) {
        welcomeTitleFrame.style.transform = welcomeTransform;
      }
    }
    const sharpTitleProgress = motionPreference.matches
      ? 1
      : smoothstep(0.24, 0.82, welcomeProgress);
    setOpacity(welcomeTitle, sharpTitleProgress);
    setOpacity(welcomeTitleHaze, 1 - sharpTitleProgress);
    const detailProgress = motionPreference.matches ? 1 : smoothstep(0.74, 0.98, welcomeProgress);
    setOpacity(welcomeDetails, detailProgress);
    welcomeTitleLines.forEach((line) => asciiEffects?.setScrollProgress(line, sharpTitleProgress));
    welcomeBioParagraphs.forEach((paragraph) => asciiEffects?.setScrollProgress(paragraph, detailProgress));
    setOpacity(canvas, 1 - sceneExitProgress);
  }

  function recalibrateScrollRange() {
    if (!horizonTrack || scrollProgress >= 0.999) return;
    const trackTop = window.scrollY + horizonTrack.getBoundingClientRect().top;
    scrollDistance = Math.max(1, horizonTrack.getBoundingClientRect().height - window.innerHeight);
    scrollOrigin = scrollRangeActivated
      ? window.scrollY - scrollProgress * scrollDistance
      : trackTop;
  }

  function renderScene(totalElapsed) {
    if (!layout || !glyphProfiles.length) return;
    const { width, height, sourceScale } = layout;

    sceneContext.setTransform(sourceScale, 0, 0, sourceScale, 0, 0);
    sceneContext.fillStyle = "#000";
    sceneContext.fillRect(0, 0, width, height);

    if (totalElapsed < formationDuration) {
      drawFormationScene(sceneContext, width, height, totalElapsed);
      paintAsciiScene(1);
      return;
    }

    const storyProgress = clamp(scrollProgress / welcomeHoldStart);
    const diveProgress = motionPreference.matches ? 0 : clamp(storyProgress / diveScrollEnd);
    const radius = sampleProfile(diveProgress * profile.duration);
    const depth = radiusToProgress(radius);
    const photonSphere = Math.exp(-(((radius - 1.5) / 0.72) ** 2));
    const horizonLensing = 1 - smoothstep(0.82, 2.1, radius);
    const lensing = clamp(Math.max(photonSphere, horizonLensing * 0.82));
    const zoom = 1 + depth * 0.62 + Math.pow(depth, 2.1) * 1.55;

    sceneContext.save();
    sceneContext.translate(width * 0.5, height * 0.49);
    sceneContext.scale(zoom, zoom);
    sceneContext.translate(-width * 0.5, -height * 0.49);
    drawAccretionScene(sceneContext, width, height, totalElapsed - formationDuration, 1, lensing);
    sceneContext.restore();

    paintAsciiScene(1);
  }

  function updateElapsed(timestamp = performance.now()) {
    elapsed = Math.max(0, (timestamp - startAt) / 1000);
  }

  function stopFrame() {
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }

  function scheduleFrame() {
    if (!initialized || !onScreen || document.hidden || animationFrame || (paused && !scrollDirty)) return;
    animationFrame = requestAnimationFrame(drawFrame);
  }

  function drawFrame(timestamp) {
    animationFrame = 0;
    if (!onScreen || document.hidden) return;
    const scrollChanged = scrollDirty;
    if (!paused) updateElapsed(timestamp);
    if (elapsed >= formationDuration) pageRoot.classList.remove("is-forming");
    updateScrollProgress();
    const reveal = getRevealProgress();
    updateHeroPresentation(elapsed, reveal.scene, reveal.welcome);
    const sceneVisible = elapsed < formationDuration || reveal.scene < 1;
    if (sceneVisible && !sceneWasVisible) lastFrameAt = 0;
    sceneWasVisible = sceneVisible;
    const shouldRender = !lastFrameAt || (!paused && timestamp - lastFrameAt >= 1000 / 30) || (paused && scrollChanged);
    if (sceneVisible && shouldRender) {
      renderScene(elapsed);
      lastFrameAt = timestamp;
    }
    if (!paused && sceneVisible) scheduleFrame();
  }

  function resize() {
    scrollDirty = true;
    const bounds = canvas.getBoundingClientRect();
    const width = Math.max(1, bounds.width);
    const height = Math.max(1, bounds.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const maxCells = 7800;
    let fontSize = width < 620 ? 11 : 13;
    let cellWidth = fontSize * 0.604;
    let cellHeight = fontSize * 1.27;
    let columns = Math.ceil(width / cellWidth);
    let rows = Math.ceil(height / cellHeight);
    const scaleUp = Math.max(1, Math.sqrt((columns * rows) / maxCells));
    fontSize *= scaleUp;
    cellWidth = fontSize * 0.604;
    cellHeight = fontSize * 1.27;
    columns = Math.ceil(width / cellWidth);
    rows = Math.ceil(height / cellHeight);

    const sourceScale = Math.min(0.68, 900 / width);
    canvas.width = Math.ceil(width * dpr);
    canvas.height = Math.ceil(height * dpr);
    sceneCanvas.width = Math.max(1, Math.ceil(width * sourceScale));
    sceneCanvas.height = Math.max(1, Math.ceil(height * sourceScale));

    layout = { width, height, dpr, sourceScale, fontSize, cellWidth, cellHeight, columns, rows };
    glyphCache = new Uint8Array(CACHE_SIZE);
    glyphProfiles = createGlyphProfiles(cellWidth, cellHeight, fontSize);
    recalibrateScrollRange();
    updateScrollProgress();
    const reveal = getRevealProgress();
    updateHeroPresentation(elapsed, reveal.scene, reveal.welcome);
    const sceneVisible = elapsed < formationDuration || reveal.scene < 1;
    if (sceneVisible) {
      renderScene(elapsed);
      lastFrameAt = performance.now();
    }
    sceneWasVisible = sceneVisible;
  }

  function onMotionPreferenceChange(event) {
    if (event.matches) {
      updateElapsed();
      elapsed = Math.max(elapsed, formationDuration);
      pageRoot.classList.remove("is-forming");
      stopFrame();
      paused = true;
      scrollDirty = true;
      updateScrollProgress();
      const reveal = getRevealProgress();
      updateHeroPresentation(elapsed, reveal.scene, reveal.welcome);
      const sceneVisible = elapsed < formationDuration || reveal.scene < 1;
      if (sceneVisible) {
        renderScene(elapsed);
        lastFrameAt = performance.now();
      }
      sceneWasVisible = sceneVisible;
    } else {
      startAt = performance.now() - elapsed * 1000;
      if (elapsed < formationDuration) pageRoot.classList.add("is-forming");
      paused = false;
      lastFrameAt = 0;
      scheduleFrame();
    }
  }

  motionPreference.addEventListener?.("change", onMotionPreferenceChange);

  window.addEventListener("scroll", () => {
    scrollDirty = true;
    scheduleFrame();
  }, { passive: true });

  window.addEventListener("resize", () => {
    scrollDirty = true;
    scheduleFrame();
  }, { passive: true });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (!paused) updateElapsed();
      stopFrame();
    } else if (!paused) {
      startAt = performance.now() - elapsed * 1000;
      scheduleFrame();
    } else {
      scrollDirty = true;
      scheduleFrame();
    }
  });

  if ("IntersectionObserver" in window && hero) {
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (!onScreen) {
        if (!paused) updateElapsed();
        stopFrame();
      } else if (!paused) {
        startAt = performance.now() - elapsed * 1000;
        scheduleFrame();
      } else {
        scrollDirty = true;
        scheduleFrame();
      }
    }, { threshold: 0.05 });
    observer.observe(hero);
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  Promise.resolve(fontReady).then(() => {
    initialized = true;
    startAt = performance.now() - elapsed * 1000;
    resize();
    if (!paused) scheduleFrame();
  });
})();
