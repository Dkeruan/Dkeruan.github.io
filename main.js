(() => {
  const canvas = document.querySelector("#ascii-scene");
  const nameNodes = document.querySelectorAll("[data-site-name]");

  const SITE_NAME = "Daniel Ruan";
  const GLYPHS = Array.from(".,:;!|/\\-_=+*()[]{}<>iIl1tLrsvxzYVXTUQ0O#%$&@M8");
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

  if (document.documentElement.classList.contains("is-section-entry")) {
    const siteHeader = document.querySelector(".site-header");
    siteHeader?.classList.add("is-page-nav");
    if (siteHeader) siteHeader.inert = false;
    return;
  }

  if (!canvas) return;

  const context = canvas.getContext("2d", { alpha: false });
  const sceneCanvas = document.createElement("canvas");
  const sceneContext = sceneCanvas.getContext("2d", {
    alpha: false,
    willReadFrequently: true,
  });
  const welcomeMaskCanvas = document.createElement("canvas");
  const welcomeMaskContext = welcomeMaskCanvas.getContext("2d", { willReadFrequently: true });
  const portraitProbeCanvas = document.createElement("canvas");
  const portraitProbeContext = portraitProbeCanvas.getContext("2d", { willReadFrequently: true });
  const bridgeWelcomeCanvas = document.createElement("canvas");
  const bridgeWelcomeContext = bridgeWelcomeCanvas.getContext("2d");
  const bridgeGlyphAtlas = document.createElement("canvas");
  const bridgeGlyphAtlasContext = bridgeGlyphAtlas.getContext("2d");

  if (!context || !sceneContext) {
    canvas.hidden = true;
    return;
  }

  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const hero = canvas.closest(".hero");
  const horizonTrack = hero?.closest("[data-horizon-track]");
  const siteHeader = document.querySelector(".site-header");
  const horizonCue = hero?.querySelector(".horizon-cue");
  const headerAsciiTargets = Array.from(siteHeader?.querySelectorAll(".wordmark-name, .wordmark-detail, .site-nav a") ?? []);
  const projectsSection = document.querySelector("#projects");
  const projectsHeading = projectsSection?.querySelector(".section-heading");
  const projectsList = projectsSection?.querySelector(".project-list");
  const projectsBrowseRow = projectsSection?.querySelector(".browse-all-row");
  const projectsLinks = document.querySelectorAll('.site-nav a[href="#projects"], .skip-link[href="#projects"]');
  const landingLinks = document.querySelectorAll(".wordmark, .back-to-top");
  const welcomeSection = document.querySelector("#welcome");
  const pageRoot = document.documentElement;
  const welcomeTitleFrame = welcomeSection?.querySelector(".welcome-title-frame");
  const welcomeTitle = welcomeSection?.querySelector(".welcome-title-sharp");
  const welcomeTitleHaze = welcomeSection?.querySelector(".welcome-title-haze");
  const welcomeDetails = welcomeSection?.querySelector(".welcome-details");
  const welcomePortrait = welcomeSection?.querySelector(".welcome-portrait");
  const fontReady = document.fonts?.ready ?? Promise.resolve();
  const CACHE_BITS = 3;
  const CACHE_RANGE = 1 << CACHE_BITS;
  const CACHE_SIZE = 1 << (CACHE_BITS * (SAMPLE_POINTS.length + 1));

  const historyRestoredEntry = document.documentElement.dataset.historyRestore === "true";
  const sectionNavigationEntry = document.documentElement.classList.contains("is-section-navigation");
  const suppliedProfile = window.BLACKHOLE_ENTRY_PROFILE;
  const profile = suppliedProfile?.keys?.length > 1 ? suppliedProfile : DEFAULT_PROFILE;
  const formationTimelineDuration = 6.4;
  const formationDuration = 3.6;
  const formationTimeScale = formationTimelineDuration / formationDuration;
  const formationSettleDuration = 0.85;
  const headerRevealStart = formationDuration - formationSettleDuration;
  let glyphProfiles = [];
  let brightnessGlyphs = [];
  let glyphCache = new Uint8Array(CACHE_SIZE);
  let bridgeWelcomeReady = false;
  let bridgeWelcomeCells = [];
  let bridgeGlyphRects = [];
  let bridgeGridBuildProgress = 0;
  let bridgeRenderProgress = 0;
  let bridgeInitialized = false;
  let layout = null;
  let elapsed = motionPreference.matches || historyRestoredEntry || sectionNavigationEntry ? formationDuration : 0;
  let startAt = performance.now() - elapsed * 1000;
  let lastFrameAt = 0;
  let pendingScrollRender = false;
  let animationFrame = 0;
  let sceneWasVisible = true;
  let paused = motionPreference.matches;
  let scrollProgress = 0;
  let scrollOrigin = horizonTrack
    ? window.scrollY + horizonTrack.getBoundingClientRect().top
    : window.scrollY;
  const landingBuffer = () => window.innerHeight * 0.8;
  let scrollDistance = Math.max(
    1,
    (horizonTrack?.getBoundingClientRect().height ?? 0) - window.innerHeight - landingBuffer()
  );
  // At the top of a fresh visit the track origin is already known. Arm it now so
  // the viewer's first post-formation scroll actually advances the scene.
  let scrollRangeActivated = sectionNavigationEntry || historyRestoredEntry || window.scrollY <= scrollOrigin + 1;
  let scrollRangeCalibrated = false;
  let scrollDirty = true;
  let onScreen = true;
  let initialized = false;

  hero.classList.add("is-scroll-sequence");
  if (siteHeader) siteHeader.inert = !sectionNavigationEntry;
  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
  const smoothstep = (low, high, value) => {
    const amount = clamp((value - low) / (high - low));
    return amount * amount * (3 - 2 * amount);
  };
  const fract = (value) => value - Math.floor(value);
  const hash = (value) => fract(Math.sin(value * 127.1 + 311.7) * 43758.5453123);
  const mix = (start, end, amount) => start + (end - start) * amount;
  // Keep the funnel's fixed 10:7 world and reuse the plunge reference's
  // axis-aligning, fixed-focal-length camera trajectory during scroll.
  const bridgeGridSpec = Object.freeze({
    width: 600,
    height: 420,
    centerX: 300,
    centerY: 210,
    baseScale: 155,
    nSpokes: 21,
    nRings: 9,
    azimuth: 0,
    depth: 1.1,
    curvature: 0.45,
    innerRadius: 0.02,
    outerRadius: 1.25,
    ringSpacing: 1.15,
    perspective: 0.6,
    zoom: 2.45,
    panX: 0,
    panY: 0,
    lineWidth: 0.8,
    lineColor: "#fff",
    flowSpeed: 0.65,
    flowDirection: -1,
    fadeEdges: true,
    fadeDistance: 0.025,
    resolution: 500,
  });

  const bridgeDiveCameraSpec = Object.freeze({
    duration: 5,
    startElevation: 35.264,
    startZoom: 2.45,
    endDistance: 0.015,
    acceleration: 3,
    alignTime: 0.55,
  });

  const bridgeGridRingDirections = Array.from({ length: bridgeGridSpec.resolution }, (_, sample) => {
    const angle = Math.PI * 2 * sample / (bridgeGridSpec.resolution - 1) + bridgeGridSpec.azimuth;
    return { cosTheta: Math.cos(angle), sinTheta: Math.sin(angle) };
  });
  const bridgeGridSpokeDirections = Array.from({ length: bridgeGridSpec.nSpokes }, (_, spoke) => {
    const angle = Math.PI * 2 * spoke / bridgeGridSpec.nSpokes + bridgeGridSpec.azimuth;
    return { cosTheta: Math.cos(angle), sinTheta: Math.sin(angle) };
  });

  function getBridgeGridViewport(width, height) {
    const scale = Math.min(width / bridgeGridSpec.width, height / bridgeGridSpec.height);
    const drawWidth = bridgeGridSpec.width * scale;
    const drawHeight = bridgeGridSpec.height * scale;
    const x = (width - drawWidth) / 2;
    const y = (height - drawHeight) / 2;
    return {
      x,
      y,
      width: drawWidth,
      height: drawHeight,
      scale,
      throatX: x + bridgeGridSpec.centerX * scale,
      throatY: y + bridgeGridSpec.centerY * scale,
    };
  }

  function bridgeGridSurface(radius) {
    return bridgeGridSpec.depth * Math.pow(radius / bridgeGridSpec.outerRadius, bridgeGridSpec.curvature)
      - bridgeGridSpec.depth / 2;
  }

  function getBridgeDiveCamera(progress) {
    const amount = clamp(progress);
    const startDistance = 1 / bridgeGridSpec.perspective;
    const elevation = mix(
      bridgeDiveCameraSpec.startElevation,
      90,
      smoothstep(0, bridgeDiveCameraSpec.alignTime, amount)
    ) * Math.PI / 180;
    const distance = startDistance * Math.pow(
      bridgeDiveCameraSpec.endDistance / startDistance,
      Math.pow(amount, bridgeDiveCameraSpec.acceleration)
    );
    return {
      cosElevation: Math.cos(elevation),
      sinElevation: Math.sin(elevation),
      distance,
      targetHeight: bridgeGridSurface(bridgeGridSpec.innerRadius) * smoothstep(0, 1, amount),
      focalLength: bridgeGridSpec.baseScale * bridgeDiveCameraSpec.startZoom * startDistance,
      near: Math.min(0.01, distance * 0.2),
    };
  }

  function projectBridgeDivePoint(radius, cosTheta, sinTheta, camera) {
    const x = radius * cosTheta;
    const y = radius * sinTheta;
    const z = bridgeGridSurface(radius) - camera.targetHeight;
    return {
      x,
      y: z * camera.cosElevation - y * camera.sinElevation,
      depth: camera.distance - (y * camera.cosElevation + z * camera.sinElevation),
    };
  }

  function projectBridgeDiveToScreen(point, camera) {
    const depth = Math.max(camera.near, point.depth);
    return {
      x: bridgeGridSpec.centerX + camera.focalLength * point.x / depth,
      y: bridgeGridSpec.centerY - camera.focalLength * point.y / depth,
    };
  }

  function clipBridgeDiveSegment(start, end, near) {
    const startVisible = start.depth >= near;
    const endVisible = end.depth >= near;
    if (!startVisible && !endVisible) return null;
    if (startVisible && endVisible) return [start, end];

    const amount = (near - start.depth) / (end.depth - start.depth);
    const intersection = {
      x: mix(start.x, end.x, amount),
      y: mix(start.y, end.y, amount),
      depth: near,
    };
    return startVisible ? [start, intersection] : [intersection, end];
  }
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
  const welcomeHoldStart = 0.6;
  // Keep the welcome beat within the original scroll timing; the project runway
  // remains reserved for the selected-projects reveal after the bridge.
  const bridgeStart = welcomeHoldStart + 0.03;
  const bridgeEnd = 0.96;
  const bridgeSnapshotFadeStart = 0.64;
  const bridgeSnapshotFadeEnd = 0.98;
  const bridgeGridFlowDuration = 1.55;
  const horizonRevealStart = horizonScrollProgress * diveScrollEnd;
  const welcomeRevealStart = Math.max(0, horizonRevealStart - 0.08);
  const welcomeTextStart = welcomeRevealStart;
  const headerExitEnd = 0.12;
  const cueFadeStart = 0.02;
  const cueFadeEnd = 0.12;
  const projectsRunway = () => window.innerHeight * 0.4;

  landingLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      // The hero stays sticky, so #top can already sit at the viewport top while
      // the document remains far below it. Explicitly return to document y = 0.
      window.requestAnimationFrame(() => {
        window.scrollTo({
          top: 0,
          behavior: motionPreference.matches ? "auto" : "smooth",
        });
      });
    });
  });

  function getCoreProgressEnd() {
    return clamp((scrollDistance - projectsRunway()) / scrollDistance, 0, 1);
  }

  function getSequenceProgress() {
    return clamp(scrollProgress / Math.max(0.01, getCoreProgressEnd()));
  }

  function getProjectsRevealStops() {
    const runwayStart = getCoreProgressEnd();
    const runwayLength = 1 - runwayStart;
    return {
      titleStart: runwayStart + runwayLength * 0.4,
      titleEnd: runwayStart + runwayLength * 0.6,
      cardsStart: runwayStart + runwayLength * 0.82,
      cardsEnd: 1,
    };
  }

  projectsLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();

      if (window.location.hash !== "#projects") {
        window.history.pushState(null, "", "#projects");
      }

      // Projects are revealed at the end of the bridge timeline. Route directly
      // to that endpoint so a hash link never lands on its hidden section first.
      if (!scrollRangeActivated) {
        scrollDirty = true;
        updateScrollProgress();
      }
      const maxScroll = Math.max(
        0,
        Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) - window.innerHeight
      );
      const destination = clamp(scrollOrigin + scrollDistance, 0, maxScroll);
      const previousScrollBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo({ top: destination, behavior: "auto" });
      document.documentElement.style.scrollBehavior = previousScrollBehavior;

      if (elapsed < formationDuration) {
        elapsed = formationDuration;
        startAt = performance.now() - elapsed * 1000;
      }
      scrollDirty = true;
      updateScrollProgress();
      advanceBridgeProgress();
      const reveal = getRevealProgress();
      updateHeroPresentation(elapsed, reveal.scene, reveal.welcome);
      pendingScrollRender = true;
      scheduleFrame();
    });
  });

  function updateProjectsEntryOffset() {
    if (!projectsSection || !horizonTrack) return;
    const offset = landingBuffer();
    pageRoot.style.setProperty("--projects-flow-overlap", `${offset.toFixed(2)}px`);
  }

  updateProjectsEntryOffset();

  document.documentElement.classList.add("has-horizon-sequence");
  if (welcomeSection) welcomeSection.inert = true;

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

  function createGlyphProfiles(cellWidth, cellHeight, fontSize, samplePoints = SAMPLE_POINTS) {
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
      const vector = samplePoints.map(([x, y]) =>
        averagePatch(image.data, atlas.width, atlas.height, x * atlas.width, y * atlas.height, 1)
      );
      return {
        character,
        vector,
        density: vector.reduce((sum, value) => sum + value, 0) / vector.length,
      };
    });

    const componentMax = samplePoints.map((_, index) =>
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

  function chooseGlyphFromProfiles(values, profiles, cache) {
    let maximum = 0;
    let sum = 0;
    for (const value of values) {
      maximum = Math.max(maximum, value);
      sum += value;
    }
    const density = sum / values.length;
    if (maximum < 0.038 || !profiles.length) return -1;

    const shape = values.map((value) => Math.pow(value / maximum, 1.22));
    const cacheKey = quantizeVector(shape, density);
    const cached = cache[cacheKey];
    if (cached) return cached - 1;

    let bestIndex = 0;
    let bestDistance = Infinity;
    for (let glyphIndex = 0; glyphIndex < profiles.length; glyphIndex += 1) {
      const glyph = profiles[glyphIndex];
      let distance = (glyph.density - density) ** 2 * 1.1;
      for (let component = 0; component < shape.length; component += 1) {
        distance += (glyph.normalized[component] - shape[component]) ** 2;
      }
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = glyphIndex;
      }
    }

    cache[cacheKey] = bestIndex + 1;
    return bestIndex;
  }

  function chooseGlyph(values) {
    return chooseGlyphFromProfiles(values, glyphProfiles, glyphCache);
  }

  function chooseBrightnessGlyph(brightness) {
    if (!brightnessGlyphs.length) return -1;
    const slot = Math.round(clamp(brightness) * (brightnessGlyphs.length - 1));
    return brightnessGlyphs[slot];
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

  function paintAsciiScene(
    lightVisibility = 1,
    brightnessAt = null,
    useBrightnessRamp = false,
    glyphColor = "#fff",
    glyphOpacityMultiplier = 1
  ) {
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
        const samples = SAMPLE_POINTS.map(([offsetX, offsetY]) => {
          const sampleX = x + offsetX * cellWidth;
          const sampleY = y + offsetY * cellHeight;
          const brightnessScale = brightnessAt ? brightnessAt(sampleX, sampleY) : 1;
          if (brightnessScale <= 0.002) return 0;
          return averagePatch(
            source.data,
            source.width,
            source.height,
            sampleX * sourceScale,
            sampleY * sourceScale,
            1
          ) * brightnessScale;
        });
        const average = samples.reduce((sum, value) => sum + value, 0) / samples.length;
        if (useBrightnessRamp && average < 0.06) continue;
        const glyphIndex = useBrightnessRamp ? chooseBrightnessGlyph(average) : chooseGlyph(samples);
        if (glyphIndex < 0) continue;

        const maximum = Math.max(...samples);
        const glyphOpacity = useBrightnessRamp
          ? (0.28 + average * 0.7) * 1.14
          : 0.46 + maximum * 0.62;
        context.globalAlpha = Math.min(0.98, glyphOpacity * glyphOpacityMultiplier) * lightVisibility;
        context.fillStyle = glyphColor;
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
      const sequenceDistance = Math.max(1, baseHeight - window.innerHeight - landingBuffer());
      const neededExtra = Math.max(0, currentScroll - trackTop);

      if (Math.abs(neededExtra - appliedExtra) > 0.5) {
        horizonTrack.style.setProperty("--horizon-stage-extra", `${neededExtra}px`);
      }

      scrollDistance = sequenceDistance;
      updateProjectsEntryOffset();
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
      const sequenceDistance = Math.max(1, trackHeight - window.innerHeight - landingBuffer());
      const currentTrackEnd = trackTop + trackHeight - window.innerHeight;
      const extension = Math.max(0, currentScroll + sequenceDistance - currentTrackEnd);

      if (extension > 0 && horizonTrack) {
        horizonTrack.style.setProperty("--horizon-stage-extra", `${extension}px`);
      }

      scrollOrigin = currentScroll;
      scrollDistance = sequenceDistance;
      updateProjectsEntryOffset();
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
    const storyProgress = clamp(getSequenceProgress() / welcomeHoldStart);
    return {
      scene: smoothstep(welcomeRevealStart, Math.max(welcomeRevealStart + 0.01, horizonRevealStart), storyProgress),
      welcome: smoothstep(welcomeTextStart, 1, storyProgress),
    };
  }

  function getBridgeProgress() {
    const sequenceProgress = getSequenceProgress();
    return clamp((sequenceProgress - bridgeStart) / (bridgeEnd - bridgeStart));
  }

  function advanceBridgeProgress() {
    bridgeRenderProgress = getBridgeProgress();
    if (motionPreference.matches) {
      bridgeGridBuildProgress = 1;
      return false;
    }
    bridgeGridBuildProgress = smoothstep(0.16, 0.84, bridgeRenderProgress);
    // Bridge structure is entirely scroll-driven. Once this frame is painted,
    // there is no reason to keep rendering identical frames while scrolling rests.
    return false;
  }

  function updateHeroPresentation(totalElapsed, sceneExitProgress, welcomeProgress) {
    const formationReveal = smoothstep(headerRevealStart, formationDuration, totalElapsed);
    const sequenceProgress = getSequenceProgress();
    const headerExitProgress = smoothstep(0, headerExitEnd, sequenceProgress);
    const cueFadeProgress = smoothstep(cueFadeStart, cueFadeEnd, sequenceProgress);
    const cueOpacity = formationReveal * (1 - cueFadeProgress);
    const bridgeProgress = bridgeRenderProgress;
    const bridgeActive = bridgeProgress > 0 && bridgeProgress < 1;
    const bridgeIn = smoothstep(0, 0.16, bridgeProgress);
    const projectsGridComplete = bridgeProgress >= 1 && bridgeGridBuildProgress >= 1;
    const projectStops = getProjectsRevealStops();
    const projectsTitleProgress = projectsGridComplete
      ? motionPreference.matches
        ? Number(scrollProgress >= projectStops.titleStart)
        : smoothstep(projectStops.titleStart, projectStops.titleEnd, scrollProgress)
      : 0;
    const projectsCardsProgress = projectsGridComplete
      ? motionPreference.matches
        ? Number(scrollProgress >= projectStops.cardsStart)
        : smoothstep(projectStops.cardsStart, projectStops.cardsEnd, scrollProgress)
      : 0;
    const headerOpacity = formationReveal * Math.max(1 - headerExitProgress, projectsTitleProgress);
    const setOpacity = (node, value) => {
      if (!node) return;
      const opacity = clamp(value).toFixed(3);
      if (node.style.opacity !== opacity) node.style.opacity = opacity;
    };
    const setTransform = (node, value) => {
      if (node && node.style.transform !== value) node.style.transform = value;
    };
    headerAsciiTargets.forEach((node) => window.PORTFOLIO_ASCII_EFFECTS?.setScrollProgress(node, formationReveal));
    if (siteHeader) {
      siteHeader.classList.toggle("is-page-nav", projectsTitleProgress > 0);
      setOpacity(siteHeader, headerOpacity);
      const headerOffset = motionPreference.matches ? 0 : -28 * headerExitProgress * (1 - projectsTitleProgress);
      const headerTransform = `translate3d(0, ${headerOffset.toFixed(2)}px, 0)`;
      if (siteHeader.style.transform !== headerTransform) {
        siteHeader.style.transform = headerTransform;
      }
      siteHeader.style.pointerEvents = headerOpacity >= 0.02 ? "auto" : "none";
      const shouldBeInteractive = headerOpacity >= 0.98;
      if (siteHeader.inert === shouldBeInteractive) siteHeader.inert = !shouldBeInteractive;
    }
    if (horizonCue) {
      setOpacity(horizonCue, cueOpacity);
    }
    const projectsVisibleWithoutMotion = motionPreference.matches && scrollProgress >= projectStops.titleStart;
    setOpacity(projectsSection, projectsTitleProgress > 0 || projectsVisibleWithoutMotion ? 1 : 0);
    setOpacity(projectsHeading, projectsTitleProgress);
    setOpacity(projectsList, projectsCardsProgress);
    setOpacity(projectsBrowseRow, projectsCardsProgress);
    setTransform(projectsHeading, `translate3d(0, ${((1 - projectsTitleProgress) * 24).toFixed(2)}px, 0)`);
    setTransform(projectsList, `translate3d(0, ${((1 - projectsCardsProgress) * 28).toFixed(2)}px, 0)`);
    setTransform(projectsBrowseRow, `translate3d(0, ${((1 - projectsCardsProgress) * 28).toFixed(2)}px, 0)`);
    if (projectsSection) {
      projectsSection.inert = !projectsVisibleWithoutMotion && projectsTitleProgress <= 0;
      if (projectsList) projectsList.inert = !projectsVisibleWithoutMotion && projectsCardsProgress < 0.98;
      if (projectsBrowseRow) projectsBrowseRow.inert = !projectsVisibleWithoutMotion && projectsCardsProgress < 0.98;
      const previousTop = Number.parseFloat(projectsSection.style.top) || 0;
      const naturalTop = projectsSection.getBoundingClientRect().top + window.scrollY - previousTop;
      const revealStartScroll = scrollOrigin + projectStops.titleStart * scrollDistance;
      const revealEndScroll = scrollOrigin + projectStops.cardsEnd * scrollDistance;
      const anchoredScroll = clamp(window.scrollY, revealStartScroll, revealEndScroll);
      const nextTop = `${(anchoredScroll - naturalTop).toFixed(2)}px`;
      if (projectsSection.style.top !== nextTop) projectsSection.style.top = nextTop;
    }
    setOpacity(welcomeSection, welcomeProgress * (1 - bridgeIn));
    if (welcomeSection) {
      welcomeSection.inert = welcomeProgress < 0.98 || bridgeProgress > 0;
    }
    if (hero) hero.style.pointerEvents = sceneExitProgress >= 0.98 ? "none" : "";
    if (hero && hero.classList.contains("is-bridge-active") !== bridgeActive) {
      hero.classList.toggle("is-bridge-active", bridgeActive);
    }
    if (hero && hero.classList.contains("is-projects-handoff") !== (projectsTitleProgress > 0)) {
      hero.classList.toggle("is-projects-handoff", projectsTitleProgress > 0);
    }
    const hideCanvasFromAssistiveTech = bridgeProgress > 0;
    const canvasIsHidden = canvas.getAttribute("aria-hidden") === "true";
    if (hideCanvasFromAssistiveTech !== canvasIsHidden) {
      if (hideCanvasFromAssistiveTech) canvas.setAttribute("aria-hidden", "true");
      else canvas.removeAttribute("aria-hidden");
    }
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
    const detailProgress = motionPreference.matches ? 1 : smoothstep(0.66, 0.9, welcomeProgress);
    setOpacity(welcomeDetails, detailProgress);
    const bridgeFade = smoothstep(0.92, 0.985, bridgeProgress);
    const bridgeHandoffFade = bridgeFade * (0.7 + 0.3 * projectsTitleProgress);
    const bridgeCanvasOpacity = bridgeProgress > 0
      ? bridgeIn * (1 - bridgeHandoffFade)
      : 1 - sceneExitProgress;
    setOpacity(canvas, bridgeCanvasOpacity);
  }

  function recalibrateScrollRange() {
    if (!horizonTrack || scrollProgress >= 0.999) return;
    const trackTop = window.scrollY + horizonTrack.getBoundingClientRect().top;
    scrollDistance = Math.max(
      1,
      horizonTrack.getBoundingClientRect().height - window.innerHeight - landingBuffer()
    );
    updateProjectsEntryOffset();
    scrollOrigin = scrollRangeCalibrated && scrollRangeActivated
      ? window.scrollY - scrollProgress * scrollDistance
      : trackTop;
    scrollRangeCalibrated = true;
  }

  function placeSectionNavigationEntry() {
    if (!sectionNavigationEntry || !horizonTrack) return;
    const sectionId = document.documentElement.dataset.sectionNavigationTarget
      || window.location.hash.slice(1);
    const target = document.getElementById(sectionId);
    if (!target) return;

    if (window.history) {
      window.history.scrollRestoration = "manual";
      window.history.replaceState(
        window.history.state,
        "",
        `${window.location.pathname}${window.location.search}#${sectionId}`
      );
    }
    const previousBehavior = pageRoot.style.scrollBehavior;
    pageRoot.style.scrollBehavior = "auto";
    const maxScroll = Math.max(
      0,
      Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) - window.innerHeight
    );
    const sequenceEnd = clamp(scrollOrigin + scrollDistance, 0, maxScroll);
    const updatePresentation = () => {
      scrollDirty = true;
      updateScrollProgress();
      advanceBridgeProgress();
      const reveal = getRevealProgress();
      updateHeroPresentation(elapsed, reveal.scene, reveal.welcome);
    };

    // Resolve the cinematic handoff before measuring sections that follow Projects.
    window.scrollTo({ top: sequenceEnd, behavior: "auto" });
    updatePresentation();

    const headerHeight = siteHeader?.getBoundingClientRect().height ?? 0;
    const targetTop = target.getBoundingClientRect().top + window.scrollY;
    const destination = sectionId === "projects"
      ? sequenceEnd
      : clamp(Math.max(sequenceEnd, targetTop - headerHeight - 12), sequenceEnd, maxScroll);
    window.scrollTo({ top: destination, behavior: "auto" });
    updatePresentation();

    pageRoot.style.scrollBehavior = previousBehavior;
    pendingScrollRender = true;
    scheduleFrame();
  }

  function renderScene(totalElapsed) {
    if (!layout || !glyphProfiles.length) return;
    const bridgeProgress = bridgeRenderProgress;
    if (bridgeProgress > 0 && bridgeProgress < 1) {
      renderBridgeScene(bridgeProgress);
      return;
    }
    const { width, height, sourceScale } = layout;

    sceneContext.setTransform(sourceScale, 0, 0, sourceScale, 0, 0);
    sceneContext.fillStyle = "#000";
    sceneContext.fillRect(0, 0, width, height);

    if (totalElapsed < formationDuration) {
      drawFormationScene(sceneContext, width, height, totalElapsed);
      paintAsciiScene(1);
      return;
    }

    const storyProgress = clamp(getSequenceProgress() / welcomeHoldStart);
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

  function buildWelcomeMask() {
    if (!welcomeSection || !welcomeMaskContext || !layout || !glyphProfiles.length) {
      bridgeWelcomeReady = false;
      return;
    }

    const { width, height, dpr, cellWidth, cellHeight, columns, rows } = layout;
    welcomeMaskCanvas.width = Math.max(1, Math.ceil(width * dpr));
    welcomeMaskCanvas.height = Math.max(1, Math.ceil(height * dpr));
    welcomeMaskContext.setTransform(dpr, 0, 0, dpr, 0, 0);
    welcomeMaskContext.clearRect(0, 0, width, height);
    welcomeMaskContext.textBaseline = "middle";
    welcomeMaskContext.textAlign = "left";

    const origin = welcomeSection.getBoundingClientRect();
    const titleBounds = welcomeTitleFrame?.getBoundingClientRect();
    const reveal = getRevealProgress().welcome;
    const titleScale = motionPreference.matches ? 1 : mix(0.84, 1, reveal);
    const titleCenterX = titleBounds ? titleBounds.left + titleBounds.width / 2 : 0;
    const titleCenterY = titleBounds ? titleBounds.top + titleBounds.height / 2 : 0;
    const textWalker = document.createTreeWalker(welcomeSection, NodeFilter.SHOW_TEXT);

    while (textWalker.nextNode()) {
      const textNode = textWalker.currentNode;
      const parent = textNode.parentElement;
      const value = textNode.textContent ?? "";
      if (
        !parent ||
        !value.trim() ||
        parent.closest("[aria-hidden='true'], .visually-hidden, .welcome-title-haze")
      ) {
        continue;
      }

      const style = window.getComputedStyle(parent);
      welcomeMaskContext.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      welcomeMaskContext.fillStyle = style.color || "#fff";
      const titleText = Boolean(parent.closest(".welcome-title-frame"));
      const range = document.createRange();

      for (let offset = 0; offset < value.length;) {
        const codePoint = value.codePointAt(offset);
        const character = String.fromCodePoint(codePoint);
        const end = offset + character.length;
        range.setStart(textNode, offset);
        range.setEnd(textNode, end);
        const rect = range.getBoundingClientRect();
        offset = end;
        if (!rect.width || !rect.height || /\s/.test(character)) continue;

        const scale = titleText ? Math.max(0.01, titleScale) : 1;
        const left = titleText
          ? titleCenterX + (rect.left - titleCenterX) / scale
          : rect.left;
        const top = titleText
          ? titleCenterY + (rect.top - titleCenterY) / scale
          : rect.top;
        const glyphWidth = titleText ? rect.width / scale : rect.width;
        const glyphHeight = titleText ? rect.height / scale : rect.height;
        const renderedCharacter = style.textTransform === "uppercase"
          ? character.toLocaleUpperCase()
          : style.textTransform === "lowercase"
            ? character.toLocaleLowerCase()
            : character;
        welcomeMaskContext.fillText(
          renderedCharacter,
          left - origin.left,
          top - origin.top + glyphHeight / 2,
          Math.max(1, glyphWidth * 1.12)
        );
      }
      range.detach?.();
    }

    const portraitFrame = welcomeSection.querySelector(".welcome-portrait-frame");
    const portraitBounds = welcomePortrait?.getBoundingClientRect();
    let portraitIsReadable = false;
    if (
      welcomePortrait?.complete &&
      welcomePortrait.naturalWidth &&
      portraitBounds &&
      portraitProbeContext
    ) {
      portraitProbeCanvas.width = 1;
      portraitProbeCanvas.height = 1;
      try {
        portraitProbeContext.drawImage(welcomePortrait, 0, 0, 1, 1);
        portraitProbeContext.getImageData(0, 0, 1, 1);
        portraitIsReadable = true;
      } catch (error) {
        console.info(
          "The portrait cannot be sampled from this local file URL. Open the portfolio over localhost to include it in the ASCII transition.",
          error
        );
      }
    }
    if (portraitIsReadable) {
      const x = portraitBounds.left - origin.left;
      const y = portraitBounds.top - origin.top;
      welcomeMaskContext.save();
      if ("filter" in welcomeMaskContext) welcomeMaskContext.filter = "grayscale(1) contrast(1.25)";
      welcomeMaskContext.drawImage(welcomePortrait, x, y, portraitBounds.width, portraitBounds.height);
      welcomeMaskContext.restore();
    }

    const frameBounds = portraitFrame?.getBoundingClientRect();
    if (frameBounds) {
      welcomeMaskContext.save();
      welcomeMaskContext.strokeStyle = "rgba(255,255,255,0.82)";
      welcomeMaskContext.lineWidth = 1;
      welcomeMaskContext.strokeRect(
        frameBounds.left - origin.left,
        frameBounds.top - origin.top,
        frameBounds.width,
        frameBounds.height
      );
      welcomeMaskContext.restore();
    }

    welcomeSection.querySelectorAll(".social-link").forEach((link) => {
      const bounds = link.getBoundingClientRect();
      const href = link.getAttribute("href") ?? "";
      const token = href.startsWith("mailto:") ? "@" : href.includes("github") ? "GH" : "in";
      welcomeMaskContext.save();
      welcomeMaskContext.strokeStyle = "rgba(255,255,255,0.7)";
      welcomeMaskContext.lineWidth = 1;
      welcomeMaskContext.beginPath();
      welcomeMaskContext.arc(
        bounds.left - origin.left + bounds.width / 2,
        bounds.top - origin.top + bounds.height / 2,
        Math.min(bounds.width, bounds.height) * 0.47,
        0,
        Math.PI * 2
      );
      welcomeMaskContext.stroke();
      welcomeMaskContext.font = `400 ${Math.max(9, bounds.height * 0.34)}px "IBM Plex Mono", monospace`;
      welcomeMaskContext.fillStyle = "#fff";
      welcomeMaskContext.textAlign = "center";
      welcomeMaskContext.fillText(
        token,
        bounds.left - origin.left + bounds.width / 2,
        bounds.top - origin.top + bounds.height / 2,
        bounds.width * 0.76
      );
      welcomeMaskContext.restore();
    });

    let source;
    try {
      source = welcomeMaskContext.getImageData(0, 0, welcomeMaskCanvas.width, welcomeMaskCanvas.height);
    } catch (error) {
      bridgeWelcomeReady = false;
      console.error("Could not sample the welcome page for its ASCII transition.", error);
      return;
    }
    const titleRegion = titleBounds
      ? {
          left: titleBounds.left - origin.left,
          top: titleBounds.top - origin.top,
          right: titleBounds.right - origin.left,
          bottom: titleBounds.bottom - origin.top,
        }
      : null;
    const portraitRegion = portraitBounds
      ? {
          left: portraitBounds.left - origin.left,
          top: portraitBounds.top - origin.top,
          right: portraitBounds.right - origin.left,
          bottom: portraitBounds.bottom - origin.top,
        }
      : null;
    const cells = [];
    for (let row = 0; row < rows; row += 1) {
      const y = row * cellHeight;
      for (let column = 0; column < columns; column += 1) {
        const x = column * cellWidth;
        const samples = SAMPLE_POINTS.map(([offsetX, offsetY]) =>
          averagePatch(
            source.data,
            source.width,
            source.height,
            (x + offsetX * cellWidth) * dpr,
            (y + offsetY * cellHeight) * dpr,
            1
          )
        );
        const brightness = samples.reduce((sum, value) => sum + value, 0) / samples.length;
        if (brightness < 0.025) continue;
        const glyphIndex = chooseBrightnessGlyph(brightness);
        if (glyphIndex < 0) continue;
        const cellX = x + cellWidth / 2;
        const cellY = y + cellHeight / 2;
        cells.push({
          x: cellX,
          y: cellY,
          glyphIndex,
          brightness: Math.min(0.98, 0.52 + brightness * 0.72),
          isTitle: Boolean(
            titleRegion &&
            cellX >= titleRegion.left && cellX <= titleRegion.right &&
            cellY >= titleRegion.top && cellY <= titleRegion.bottom
          ),
          isPortrait: Boolean(
            portraitRegion &&
            cellX >= portraitRegion.left && cellX <= portraitRegion.right &&
            cellY >= portraitRegion.top && cellY <= portraitRegion.bottom
          ),
          seed: hash(row * columns + column + 1),
        });
      }
    }
    buildBridgeWelcomeSnapshot(cells);
  }

  function buildBridgeWelcomeSnapshot(cells) {
    bridgeWelcomeReady = false;
    bridgeWelcomeCells = [];
    if (!bridgeWelcomeContext || !bridgeGlyphAtlasContext || !layout || !cells.length) return;

    const { width, height, dpr, cellWidth, fontSize } = layout;
    const viewport = getBridgeGridViewport(width, height);
    const maxRadius = Math.max(1, Math.hypot(width, height) * 0.5);
    const atlasScale = 3;
    const atlasColumns = 8;
    const atlasRows = Math.ceil(glyphProfiles.length / atlasColumns);
    const glyphCellWidth = cellWidth * 1.3;
    bridgeGlyphAtlas.width = Math.ceil(glyphCellWidth * atlasColumns * atlasScale);
    bridgeGlyphAtlas.height = Math.ceil(layout.cellHeight * atlasRows * atlasScale);
    bridgeGlyphAtlasContext.setTransform(atlasScale, 0, 0, atlasScale, 0, 0);
    bridgeGlyphAtlasContext.clearRect(
      0,
      0,
      bridgeGlyphAtlas.width / atlasScale,
      bridgeGlyphAtlas.height / atlasScale
    );
    bridgeGlyphAtlasContext.font = `400 ${Math.max(14, fontSize * 1.1)}px "IBM Plex Mono", monospace`;
    bridgeGlyphAtlasContext.textAlign = "center";
    bridgeGlyphAtlasContext.textBaseline = "middle";
    bridgeGlyphAtlasContext.fillStyle = "#fff";
    bridgeGlyphRects = glyphProfiles.map((glyph, index) => {
      const column = index % atlasColumns;
      const row = Math.floor(index / atlasColumns);
      const x = column * glyphCellWidth * atlasScale;
      const y = row * layout.cellHeight * atlasScale;
      bridgeGlyphAtlasContext.fillText(
        glyph.character,
        (column + 0.5) * glyphCellWidth,
        (row + 0.5) * layout.cellHeight,
        glyphCellWidth
      );
      return { x, y, width: glyphCellWidth * atlasScale, height: layout.cellHeight * atlasScale };
    });
    bridgeWelcomeCanvas.width = Math.ceil(width * dpr);
    bridgeWelcomeCanvas.height = Math.ceil(height * dpr);
    bridgeWelcomeContext.setTransform(dpr, 0, 0, dpr, 0, 0);
    bridgeWelcomeContext.clearRect(0, 0, width, height);

    bridgeWelcomeCells = cells.map((cell, index) => {
      const dx = cell.x - viewport.throatX;
      const dy = cell.y - viewport.throatY;
      const radius = Math.hypot(dx, dy);
      return {
        ...cell,
        radius,
        angle: Math.atan2(dy, dx),
        radialFraction: clamp(radius / maxRadius),
        phase: cell.seed * Math.PI * 2,
        order: hash(index + cell.x * 0.13 + cell.y * 0.31),
      };
    });

    bridgeWelcomeCells.forEach((cell) => {
      bridgeWelcomeContext.globalAlpha = cell.brightness;
      const glyph = bridgeGlyphRects[cell.glyphIndex];
      bridgeWelcomeContext.drawImage(
        bridgeGlyphAtlas,
        glyph.x,
        glyph.y,
        glyph.width,
        glyph.height,
        cell.x - glyphCellWidth / 2,
        cell.y - layout.cellHeight / 2,
        glyphCellWidth,
        layout.cellHeight
      );
    });
    bridgeWelcomeContext.globalAlpha = 1;
    bridgeWelcomeReady = true;
  }

  function bridgeGridRadiusFromU(u) {
    return bridgeGridSpec.innerRadius +
      (bridgeGridSpec.outerRadius - bridgeGridSpec.innerRadius) * Math.pow(u, bridgeGridSpec.ringSpacing);
  }

  function strokeBridgeGridSpokes(ctx, buildProgress, camera) {
    const firstRadius = mix(bridgeGridSpec.outerRadius, bridgeGridSpec.innerRadius, buildProgress);
    const span = bridgeGridSpec.outerRadius - firstRadius;
    const samples = Math.max(2, Math.round(bridgeGridSpec.resolution * span /
      (bridgeGridSpec.outerRadius - bridgeGridSpec.innerRadius)));

    for (let spoke = 0; spoke < bridgeGridSpec.nSpokes; spoke += 1) {
      const direction = bridgeGridSpokeDirections[spoke];
      ctx.beginPath();
      let previous = projectBridgeDivePoint(firstRadius, direction.cosTheta, direction.sinTheta, camera);
      let penDown = false;
      for (let sample = 0; sample < samples; sample += 1) {
        const radius = firstRadius + span * sample / (samples - 1);
        const next = projectBridgeDivePoint(radius, direction.cosTheta, direction.sinTheta, camera);
        if (sample === 0) {
          previous = next;
          continue;
        }

        const segment = clipBridgeDiveSegment(previous, next, camera.near);
        if (!segment) {
          penDown = false;
          previous = next;
          continue;
        }

        const [start, end] = segment;
        const startScreen = projectBridgeDiveToScreen(start, camera);
        const endScreen = projectBridgeDiveToScreen(end, camera);
        if (!penDown || previous.depth < camera.near) {
          ctx.moveTo(startScreen.x, startScreen.y);
        }
        ctx.lineTo(endScreen.x, endScreen.y);
        penDown = next.depth >= camera.near;
        previous = next;
      }
      ctx.stroke();
    }
  }

  function strokeBridgeGridRing(ctx, radius, buildProgress, camera, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    let penDown = false;
    const maxHorizontalDistance = Math.max(
      bridgeGridSpec.centerX,
      bridgeGridSpec.width - bridgeGridSpec.centerX
    );
    let allVisible = true;

    for (let sample = 0; sample < bridgeGridSpec.resolution; sample += 1) {
      const direction = bridgeGridRingDirections[sample];
      const point = projectBridgeDivePoint(radius, direction.cosTheta, direction.sinTheta, camera);
      if (point.depth < camera.near) {
        allVisible = false;
        penDown = false;
        continue;
      }

      const screenPoint = projectBridgeDiveToScreen(point, camera);
      const horizontalProgress = Math.abs(screenPoint.x - bridgeGridSpec.centerX) / maxHorizontalDistance;
      const visible = buildProgress >= 1 || horizontalProgress <= buildProgress;
      if (visible) {
        if (!penDown) ctx.moveTo(screenPoint.x, screenPoint.y);
        else ctx.lineTo(screenPoint.x, screenPoint.y);
        penDown = true;
      } else {
        allVisible = false;
        penDown = false;
      }
    }

    if (buildProgress >= 1 && allVisible) ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawBridgeGridFlowingRings(ctx, camera, flowTime, opacity = 1) {
    const phase = bridgeGridSpec.flowDirection * bridgeGridSpec.flowSpeed * flowTime /
      bridgeGridSpec.nRings;
    for (let ring = 0; ring < bridgeGridSpec.nRings; ring += 1) {
      const rawU = ring / bridgeGridSpec.nRings + phase;
      const u = rawU - Math.floor(rawU);
      const edgeAlpha = bridgeGridSpec.fadeEdges
        ? clamp(Math.min(u / bridgeGridSpec.fadeDistance, (1 - u) / bridgeGridSpec.fadeDistance))
        : 1;
      strokeBridgeGridRing(ctx, bridgeGridRadiusFromU(u), 1, camera, edgeAlpha * opacity);
    }
  }

  function drawBridgeGrid(ctx, buildProgress, flowTime, camera) {
    ctx.save();
    ctx.strokeStyle = bridgeGridSpec.lineColor;
    ctx.lineWidth = bridgeGridSpec.lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    strokeBridgeGridSpokes(ctx, buildProgress, camera);

    const flowBlend = smoothstep(0.9, 1, buildProgress);
    if (flowBlend < 1) {
      const staticRingOpacity = 1 - flowBlend;
      for (let ring = 0; ring < bridgeGridSpec.nRings; ring += 1) {
        const u = ring / (bridgeGridSpec.nRings - 1);
        strokeBridgeGridRing(ctx, bridgeGridRadiusFromU(u), buildProgress, camera, staticRingOpacity);
      }
    }
    if (flowBlend > 0) drawBridgeGridFlowingRings(ctx, camera, flowTime, flowBlend);
    ctx.restore();
  }

  function drawBridgeWelcomeSnapshot(ctx, progress, throat) {
    if (!bridgeWelcomeReady || !layout || progress < 0 || progress > 1) return;
    const { width, height, dpr } = layout;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (motionPreference.matches) {
      ctx.drawImage(bridgeWelcomeCanvas, 0, 0, width, height);
      ctx.restore();
      return;
    }

    const amount = clamp(progress);
    const glitch = smoothstep(0.015, 0.2, amount);
    const warp = smoothstep(0.07, 0.34, amount);
    const coreRadius = Math.max(10, layout.cellWidth * 1.15);

    for (const cell of bridgeWelcomeCells) {
      const hold = cell.isTitle ? 0.12 : cell.isPortrait ? -0.015 : 0.035 * cell.order;
      const orbit = smoothstep(0.12 + hold, 0.76 + hold, amount);
      const intakeStart = 0.22 + cell.radialFraction * 0.18 + hold;
      const intake = smoothstep(intakeStart, 0.9 + cell.radialFraction * 0.08 + hold, amount);
      const localFade = smoothstep(
        bridgeSnapshotFadeStart + (cell.isTitle ? 0.1 : 0),
        Math.min(1, bridgeSnapshotFadeEnd + (cell.isTitle ? 0.02 : 0)),
        amount
      );

      const rowWave = Math.sin((cell.y / height * 5.5 + amount * 4 + cell.phase) * Math.PI * 2);
      const cellWave = Math.sin(amount * 29 + cell.phase * 1.7);
      const offsetX = glitch * rowWave * layout.cellWidth * 0.22
        + warp * cellWave * layout.cellWidth * 0.1;
      const offsetY = warp * Math.cos(amount * 19 + cell.phase) * layout.cellHeight * 0.16;

      // AIDIY's gravity field bends nearby content into faster orbits and applies
      // radial tidal stretch with perpendicular compression. These are closed-form
      // transforms from the captured cell position, so scrolling can reverse cleanly.
      const inwardScale = mix(1, 0.035, intake);
      const strain = orbit * (0.04 + 0.34 * (1 - cell.radialFraction));
      const radialDistance = cell.radius * inwardScale * (1 + strain);
      const tangentDistance = cell.radius * inwardScale * (1 - strain * 0.55);
      const spin = orbit * (0.45 + 2.7 * (1 - cell.radialFraction) + intake * 0.8);
      const baseX = Math.cos(cell.angle) * radialDistance;
      const baseY = Math.sin(cell.angle) * tangentDistance;
      const cosSpin = Math.cos(spin);
      const sinSpin = Math.sin(spin);
      const currentX = throat.x + baseX * cosSpin - baseY * sinSpin + offsetX;
      const currentY = throat.y + baseX * sinSpin + baseY * cosSpin + offsetY;
      const currentRadius = Math.hypot(currentX - throat.x, currentY - throat.y);
      const horizonFade = mix(
        1,
        smoothstep(coreRadius, coreRadius * 3.8, currentRadius),
        smoothstep(0.35, 0.95, intake)
      );
      const flicker = 1 - glitch * 0.12 * Math.abs(Math.sin(amount * 31 + cell.phase * 2.1));
      const opacity = cell.brightness * (1 - localFade) * horizonFade * flicker;
      if (opacity <= 0.015) continue;

      ctx.globalAlpha = Math.min(0.98, opacity);
      const glyph = bridgeGlyphRects[cell.glyphIndex];
      ctx.drawImage(
        bridgeGlyphAtlas,
        glyph.x,
        glyph.y,
        glyph.width,
        glyph.height,
        currentX - layout.cellWidth * 0.65,
        currentY - layout.cellHeight / 2,
        layout.cellWidth * 1.3,
        layout.cellHeight
      );
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function renderBridgeScene(progress) {
    if (!layout) return;
    const { width, height, sourceScale } = layout;
    const viewport = getBridgeGridViewport(width, height);
    const throat = { x: viewport.throatX, y: viewport.throatY };
    const camera = getBridgeDiveCamera(motionPreference.matches ? 0 : progress);

    sceneContext.setTransform(sourceScale, 0, 0, sourceScale, 0, 0);
    sceneContext.fillStyle = "#000";
    sceneContext.fillRect(0, 0, width, height);
    const flowTime = motionPreference.matches ? 0 : progress * bridgeGridFlowDuration * 2.2;
    sceneContext.save();
    sceneContext.translate(viewport.x, viewport.y);
    sceneContext.scale(viewport.scale, viewport.scale);
    drawBridgeGrid(sceneContext, bridgeGridBuildProgress, flowTime, camera);
    sceneContext.restore();

    paintAsciiScene(1, null, true, bridgeGridSpec.lineColor, 1.35);
    drawBridgeWelcomeSnapshot(context, progress, throat);
  }

  function updateElapsed(timestamp = performance.now()) {
    elapsed = Math.max(0, (timestamp - startAt) / 1000);
  }

  function stopFrame() {
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }

  function scheduleFrame() {
    if (!initialized || !onScreen || document.hidden || animationFrame || (paused && !scrollDirty && !pendingScrollRender)) return;
    animationFrame = requestAnimationFrame(drawFrame);
  }

  function drawFrame(timestamp) {
    animationFrame = 0;
    if (!onScreen || document.hidden) return;
    const scrollChanged = scrollDirty;
    if (scrollChanged) pendingScrollRender = true;
    const wasForming = elapsed < formationDuration;
    if (!paused) updateElapsed(timestamp);
    if (wasForming && elapsed >= formationDuration) scrollDirty = true;
    updateScrollProgress();
    const bridgeAnimating = advanceBridgeProgress();
    const reveal = getRevealProgress();
    updateHeroPresentation(elapsed, reveal.scene, reveal.welcome);
    const bridgeProgress = bridgeRenderProgress;
    const bridgeActive = bridgeAnimating || (bridgeProgress > 0 && bridgeProgress < 1);
    const sceneVisible = elapsed < formationDuration || reveal.scene < 1 || bridgeActive;
    if (sceneVisible && !sceneWasVisible) lastFrameAt = 0;
    sceneWasVisible = sceneVisible;
    const frameIntervalElapsed = !lastFrameAt || timestamp - lastFrameAt >= 1000 / 30;
    const shouldRender = frameIntervalElapsed && (!paused && sceneVisible || pendingScrollRender);
    if (sceneVisible && shouldRender) {
      renderScene(elapsed);
      lastFrameAt = timestamp;
      pendingScrollRender = false;
    }
    if (!sceneVisible) pendingScrollRender = false;
    if ((!paused && sceneVisible && (!bridgeActive || bridgeAnimating || pendingScrollRender))
      || pendingScrollRender) {
      scheduleFrame();
    }
  }

  function resize() {
    scrollDirty = true;
    const bounds = canvas.getBoundingClientRect();
    const width = Math.max(1, bounds.width);
    const height = Math.max(1, bounds.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const maxCells = 5600;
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
    brightnessGlyphs = glyphProfiles
      .map((glyph, index) => ({ density: glyph.density, index }))
      .sort((first, second) => first.density - second.density)
      .map((glyph) => glyph.index);
    recalibrateScrollRange();
    updateScrollProgress();
    if (!bridgeInitialized) {
      bridgeRenderProgress = getBridgeProgress();
      bridgeInitialized = true;
    } else if (!motionPreference.matches) {
      advanceBridgeProgress();
    }
    const reveal = getRevealProgress();
    updateHeroPresentation(elapsed, reveal.scene, reveal.welcome);
    try {
      buildWelcomeMask();
    } catch (error) {
      bridgeWelcomeReady = false;
      console.error("Could not build the welcome ASCII mask; continuing with the hero scene.", error);
    }
    const bridgeTargetProgress = getBridgeProgress();
    const bridgeActive = (
      Math.abs(bridgeTargetProgress - bridgeRenderProgress) >= 0.001 ||
      (bridgeRenderProgress > 0 && bridgeRenderProgress < 1)
    );
    const sceneVisible = elapsed < formationDuration || reveal.scene < 1 || bridgeActive;
    if (sceneVisible) {
      renderScene(elapsed);
      lastFrameAt = performance.now();
    }
    sceneWasVisible = sceneVisible;
    if (bridgeActive) scheduleFrame();
  }

  function onMotionPreferenceChange(event) {
    if (event.matches) {
      updateElapsed();
      elapsed = Math.max(elapsed, formationDuration);
      stopFrame();
      paused = true;
      bridgeRenderProgress = getBridgeProgress();
      scrollDirty = true;
      updateScrollProgress();
      const reveal = getRevealProgress();
      updateHeroPresentation(elapsed, reveal.scene, reveal.welcome);
      const reducedBridgeActive = bridgeRenderProgress > 0 && bridgeRenderProgress < 1;
      const sceneVisible = elapsed < formationDuration || reveal.scene < 1 || reducedBridgeActive;
      if (sceneVisible) {
        renderScene(elapsed);
        lastFrameAt = performance.now();
      }
      sceneWasVisible = sceneVisible;
    } else {
      startAt = performance.now() - elapsed * 1000;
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

  window.addEventListener("pageshow", (event) => {
    if (event.persisted || !historyRestoredEntry || !horizonTrack) return;
    scrollOrigin = window.scrollY + horizonTrack.getBoundingClientRect().top;
    scrollRangeActivated = true;
    scrollRangeCalibrated = true;
    scrollDirty = true;
    updateScrollProgress();
    scheduleFrame();
  }, { once: true });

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
  welcomePortrait?.addEventListener("load", () => {
    if (!initialized) return;
    buildWelcomeMask();
    scrollDirty = true;
    scheduleFrame();
  }, { once: true });

  Promise.resolve(fontReady).then(() => {
    initialized = true;
    startAt = performance.now() - elapsed * 1000;
    resize();
    placeSectionNavigationEntry();
    if (!paused) scheduleFrame();
  });
})();
