import { DOMAIN, MODEL } from "./wave-model.js";

const VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aPlane;
uniform vec2 uSourceA;
uniform vec2 uSourceB;
uniform float uBalance;
uniform float uPhaseB;
uniform float uWavelength;
uniform float uTime;
uniform float uFrequency;
uniform float uDamping;
uniform float uSoftening;
uniform float uHeightScale;
uniform float uMode;
uniform float uAspect;
uniform float uTanHalfFov;
uniform float uNear;
uniform float uFar;
uniform vec3 uEye;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uForward;

out vec3 vWorld;
out float vHeight;
out float vIntensity;

float envelope(float r, float strength) {
  return strength * exp(-uDamping * r) / sqrt(r + uSoftening);
}

void main() {
  float rA = distance(aPlane, uSourceA);
  float rB = distance(aPlane, uSourceB);
  float k = 6.28318530718 / uWavelength;
  float omega = 6.28318530718 * uFrequency;
  float aA = envelope(rA, 1.0);
  float aB = envelope(rB, uBalance);
  float sourceSum = 1.0 + uBalance;

  float wave = aA * sin(k * rA - omega * uTime)
    + aB * sin(k * rB - omega * uTime + uPhaseB);
  float surfaceHeight = wave * sqrt(uSoftening) / sourceSum * uHeightScale;

  vec2 phasor = vec2(aA * cos(k * rA), aA * sin(k * rA))
    + vec2(aB * cos(k * rB + uPhaseB), aB * sin(k * rB + uPhaseB));
  float intensity = clamp(uSoftening * dot(phasor, phasor) / (sourceSum * sourceSum), 0.0, 1.0);
  float height = uMode < 0.5 ? surfaceHeight : intensity * 1.08;

  vWorld = vec3(aPlane.x, height, aPlane.y);
  vHeight = surfaceHeight;
  vIntensity = intensity;

  vec3 relative = vWorld - uEye;
  float depth = dot(relative, uForward);
  float clipX = dot(relative, uRight) / (uTanHalfFov * uAspect);
  float clipY = dot(relative, uUp) / uTanHalfFov;
  float clipZ = ((uFar + uNear) / (uFar - uNear)) * depth
    - (2.0 * uFar * uNear) / (uFar - uNear);
  gl_Position = vec4(clipX, clipY, clipZ, depth);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform float uMode;
uniform vec3 uEye;
in vec3 vWorld;
in float vHeight;
in float vIntensity;
out vec4 outColor;

void main() {
  vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (normal.y < 0.0) normal = -normal;

  vec3 lightDirection = normalize(vec3(-0.42, 0.86, 0.31));
  vec3 viewDirection = normalize(uEye - vWorld);
  float diffuse = max(dot(normal, lightDirection), 0.0);
  float specular = pow(max(dot(reflect(-lightDirection, normal), viewDirection), 0.0), 30.0);
  float edgeLight = pow(1.0 - max(dot(normal, viewDirection), 0.0), 2.4);

  vec3 color;
  float contourMetric;
  if (uMode < 0.5) {
    float polarity = smoothstep(-0.68, 0.68, vHeight);
    color = mix(vec3(0.035, 0.13, 0.15), vec3(0.64, 0.79, 0.75), polarity);
    color = mix(color, vec3(0.79, 0.59, 0.39), smoothstep(0.46, 0.94, vHeight) * 0.36);
    contourMetric = vHeight * 2.5;
  } else {
    float level = smoothstep(0.005, 0.16, vIntensity);
    color = mix(vec3(0.012, 0.041, 0.052), vec3(0.70, 0.84, 0.80), level);
    color = mix(color, vec3(0.82, 0.65, 0.45), smoothstep(0.65, 0.98, vIntensity) * 0.28);
    contourMetric = vIntensity * 20.0;
  }

  float distanceToContour = abs(fract(contourMetric + 0.5) - 0.5);
  float contourWidth = max(fwidth(contourMetric) * 0.68, 0.012);
  float contour = 1.0 - smoothstep(contourWidth, contourWidth * 2.5, distanceToContour);
  color = mix(color, vec3(0.78, 0.88, 0.84), contour * (uMode < 0.5 ? 0.16 : 0.24));
  color *= 0.54 + diffuse * 0.55;
  color += vec3(0.29, 0.41, 0.38) * edgeLight * 0.16;
  color += vec3(0.74, 0.84, 0.79) * specular * 0.22;

  outColor = vec4(color, 1.0);
}`;

function vectorNormalize(v) {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

function vectorDot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function vectorCross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function createCamera(aspect) {
  const eye = aspect < 1 ? [0, 7.1, 9.5] : [0, 5.6, 7.8];
  const target = [0, 0, 0];
  const forward = vectorNormalize([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
  const right = vectorNormalize(vectorCross(forward, [0, 1, 0]));
  const up = vectorNormalize(vectorCross(right, forward));
  const fovDegrees = aspect < 1 ? 58 : aspect < 1.45 ? 47 : 36;
  return { eye, forward, right, up, tanHalfFov: Math.tan(fovDegrees * Math.PI / 360), aspect };
}

function makeGrid(cols = 148, rows = 98) {
  const vertices = new Float32Array(cols * rows * 2);
  const indices = new Uint16Array((cols - 1) * (rows - 1) * 6);
  let vertexIndex = 0;
  for (let row = 0; row < rows; row += 1) {
    const z = DOMAIN.maxZ - (row / (rows - 1)) * (DOMAIN.maxZ - DOMAIN.minZ);
    for (let col = 0; col < cols; col += 1) {
      const x = DOMAIN.minX + (col / (cols - 1)) * (DOMAIN.maxX - DOMAIN.minX);
      vertices[vertexIndex++] = x;
      vertices[vertexIndex++] = z;
    }
  }

  let index = 0;
  for (let row = 0; row < rows - 1; row += 1) {
    for (let col = 0; col < cols - 1; col += 1) {
      const topLeft = row * cols + col;
      const topRight = topLeft + 1;
      const bottomLeft = topLeft + cols;
      const bottomRight = bottomLeft + 1;
      indices[index++] = topLeft;
      indices[index++] = bottomLeft;
      indices[index++] = topRight;
      indices[index++] = topRight;
      indices[index++] = bottomLeft;
      indices[index++] = bottomRight;
    }
  }
  return { vertices, indices };
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "Unknown shader compilation error.";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createProgram(gl) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) || "Unknown shader link error.";
    gl.deleteProgram(program);
    throw new Error(message);
  }
  return program;
}

export function createFieldRenderer(canvas, onError = () => {}, onResize = () => {}) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: true,
    powerPreference: "low-power",
  });
  if (!gl) throw new Error("WebGL 2 is unavailable in this browser.");

  const program = createProgram(gl);
  const vao = gl.createVertexArray();
  const { vertices, indices } = makeGrid();
  gl.bindVertexArray(vao);

  const vertexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  const uniformNames = [
    "uSourceA", "uSourceB", "uBalance", "uPhaseB", "uWavelength", "uTime",
    "uFrequency", "uDamping", "uSoftening", "uHeightScale", "uMode", "uAspect",
    "uTanHalfFov", "uNear", "uFar", "uEye", "uRight", "uUp", "uForward",
  ];
  const uniforms = Object.fromEntries(uniformNames.map((name) => [name, gl.getUniformLocation(program, name)]));

  let width = 0;
  let height = 0;
  let camera = createCamera(1);
  let disposed = false;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    const nextWidth = Math.max(1, Math.round(rect.width * pixelRatio));
    const nextHeight = Math.max(1, Math.round(rect.height * pixelRatio));
    if (nextWidth !== width || nextHeight !== height) {
      width = nextWidth;
      height = nextHeight;
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    camera = createCamera(width / height);
    return true;
  }

  function draw(state, timeSeconds) {
    if (disposed || !resize()) return;
    const mode = state.view === "intensity" ? 1 : 0;
    const phaseB = state.phaseDeg * Math.PI / 180;
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.clearColor(0.035, 0.067, 0.075, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);

    gl.uniform2f(uniforms.uSourceA, state.sourceA.x, state.sourceA.z);
    gl.uniform2f(uniforms.uSourceB, state.sourceB.x, state.sourceB.z);
    gl.uniform1f(uniforms.uBalance, state.balance);
    gl.uniform1f(uniforms.uPhaseB, phaseB);
    gl.uniform1f(uniforms.uWavelength, state.wavelength);
    gl.uniform1f(uniforms.uTime, timeSeconds);
    gl.uniform1f(uniforms.uFrequency, MODEL.frequency);
    gl.uniform1f(uniforms.uDamping, MODEL.damping);
    gl.uniform1f(uniforms.uSoftening, MODEL.softening);
    gl.uniform1f(uniforms.uHeightScale, MODEL.heightScale);
    gl.uniform1f(uniforms.uMode, mode);
    gl.uniform1f(uniforms.uAspect, camera.aspect);
    gl.uniform1f(uniforms.uTanHalfFov, camera.tanHalfFov);
    gl.uniform1f(uniforms.uNear, 0.1);
    gl.uniform1f(uniforms.uFar, 40);
    gl.uniform3fv(uniforms.uEye, camera.eye);
    gl.uniform3fv(uniforms.uRight, camera.right);
    gl.uniform3fv(uniforms.uUp, camera.up);
    gl.uniform3fv(uniforms.uForward, camera.forward);

    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
  }

  function project(point, view = "surface") {
    const rect = canvas.getBoundingClientRect();
    if (view === "ascii") {
      const x = ((point.x - DOMAIN.minX) / (DOMAIN.maxX - DOMAIN.minX)) * rect.width;
      const y = ((DOMAIN.maxZ - point.z) / (DOMAIN.maxZ - DOMAIN.minZ)) * rect.height;
      return { x, y };
    }
    const world = [point.x, 0.16, point.z];
    const relative = [world[0] - camera.eye[0], world[1] - camera.eye[1], world[2] - camera.eye[2]];
    const depth = vectorDot(relative, camera.forward);
    const ndcX = vectorDot(relative, camera.right) / (depth * camera.tanHalfFov * camera.aspect);
    const ndcY = vectorDot(relative, camera.up) / (depth * camera.tanHalfFov);
    return { x: ((ndcX + 1) * 0.5) * rect.width, y: ((1 - ndcY) * 0.5) * rect.height };
  }

  function screenToPlane(clientX, clientY, view = "surface") {
    const rect = canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    if (view === "ascii") {
      return {
        x: DOMAIN.minX + (localX / rect.width) * (DOMAIN.maxX - DOMAIN.minX),
        z: DOMAIN.maxZ - (localY / rect.height) * (DOMAIN.maxZ - DOMAIN.minZ),
      };
    }

    const ndcX = (localX / rect.width) * 2 - 1;
    const ndcY = 1 - (localY / rect.height) * 2;
    const ray = vectorNormalize([
      camera.forward[0] + camera.right[0] * ndcX * camera.tanHalfFov * camera.aspect + camera.up[0] * ndcY * camera.tanHalfFov,
      camera.forward[1] + camera.right[1] * ndcX * camera.tanHalfFov * camera.aspect + camera.up[1] * ndcY * camera.tanHalfFov,
      camera.forward[2] + camera.right[2] * ndcX * camera.tanHalfFov * camera.aspect + camera.up[2] * ndcY * camera.tanHalfFov,
    ]);
    if (Math.abs(ray[1]) < 0.0001) return null;
    const distance = -camera.eye[1] / ray[1];
    if (distance < 0) return null;
    return {
      x: camera.eye[0] + ray[0] * distance,
      z: camera.eye[2] + ray[2] * distance,
    };
  }

  const resizeRenderer = () => {
    resize();
    onResize();
  };
  const resizeObserver = "ResizeObserver" in window ? new ResizeObserver(resizeRenderer) : null;
  if (resizeObserver) resizeObserver.observe(canvas);
  else window.addEventListener("resize", resizeRenderer, { passive: true });
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    onError(new Error("The graphics context was interrupted. Reload the page to restore the field."));
  });

  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0.035, 0.067, 0.075, 1);
  resize();

  return {
    draw,
    project,
    screenToPlane,
    resize,
    dispose() {
      disposed = true;
      resizeObserver?.disconnect();
      if (!resizeObserver) window.removeEventListener("resize", resizeRenderer);
      gl.deleteBuffer(vertexBuffer);
      gl.deleteBuffer(indexBuffer);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
    },
  };
}
