"use strict";

(() => {
  const UPPER = [[-12, -364, 50], [382, -364, 40], [174, -156, 34], [-214, -156, 62], [-214, 118, 11], [-352, 118, 48], [-352, -24, 56]];
  const LOWER = [[-352, 178, 11], [206, 178, 62], [206, -92, 44], [168, -126, 10], [356, -126, 52], [356, 28, 56], [18, 366, 50], [-352, 366, 54]];
  const TILE = [[-158, -153, 14], [203, -153, 12], [203, 122, 14], [150, 175, 14], [-211, 175, 12], [-211, -100, 14]];
  const DEPTH = 168;
  const CHAMFER = 7;
  const EYE = 2600;
  const HEAT = 22;
  const ISO_Y = -Math.PI / 4;
  const ISO_X = Math.atan(Math.SQRT1_2);

  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const mix = (from, to, amount) => from + (to - from) * amount;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const smooth = (low, high, value) => {
    const t = clamp((value - low) / (high - low), 0, 1);
    return t * t * (3 - 2 * t);
  };

  const outline = (corners) => {
    const ring = [];
    const count = corners.length;
    corners.forEach(([x, yDown, radius], index) => {
      const y = -yDown;
      const [px, pyDown] = corners[(index + count - 1) % count];
      const [qx, qyDown] = corners[(index + 1) % count];
      let ax = px - x;
      let ay = -pyDown - y;
      let bx = qx - x;
      let by = -qyDown - y;
      const la = Math.hypot(ax, ay);
      const lb = Math.hypot(bx, by);
      ax /= la; ay /= la; bx /= lb; by /= lb;
      const angle = Math.acos(clamp(ax * bx + ay * by, -1, 1));
      const reach = Math.min(radius / Math.tan(angle / 2), la * 0.49, lb * 0.49);
      const r = reach * Math.tan(angle / 2);
      const mx = ax + bx;
      const my = ay + by;
      const m = Math.hypot(mx, my);
      const distance = r / Math.sin(angle / 2);
      const ox = x + (mx / m) * distance;
      const oy = y + (my / m) * distance;
      const start = Math.atan2(y + ay * reach - oy, x + ax * reach - ox);
      const end = Math.atan2(y + by * reach - oy, x + bx * reach - ox);
      const turn = ((end - start + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      const convex = ax * by - ay * bx > 0;
      const steps = Math.max(3, Math.ceil(Math.abs(turn) / 0.09));
      for (let step = 0; step <= steps; step += 1) {
        const at = start + (turn * step) / steps;
        const sign = convex ? 1 : -1;
        ring.push({ x: ox + r * Math.cos(at), y: oy + r * Math.sin(at), nx: Math.cos(at) * sign, ny: Math.sin(at) * sign });
      }
    });
    return ring;
  };

  const triangulate = (points) => {
    const order = points.map((_, index) => index);
    let area = 0;
    points.forEach((p, index) => {
      const q = points[(index + 1) % points.length];
      area += p[0] * q[1] - q[0] * p[1];
    });
    if (area < 0) order.reverse();
    const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const triangles = [];
    let guard = 0;
    while (order.length > 3 && guard < 20000) {
      let clipped = false;
      for (let index = 0; index < order.length; index += 1) {
        guard += 1;
        const ia = order[(index + order.length - 1) % order.length];
        const ib = order[index];
        const ic = order[(index + 1) % order.length];
        const a = points[ia];
        const b = points[ib];
        const c = points[ic];
        if (cross(a, b, c) <= 1e-6) continue;
        const blocked = order.some((other) => {
          if (other === ia || other === ib || other === ic) return false;
          const p = points[other];
          return cross(a, b, p) > 1e-6 && cross(b, c, p) > 1e-6 && cross(c, a, p) > 1e-6;
        });
        if (blocked) continue;
        triangles.push(ia, ib, ic);
        order.splice(index, 1);
        clipped = true;
        break;
      }
      if (!clipped) order.splice(0, 1);
    }
    if (order.length === 3) triangles.push(...order);
    return triangles;
  };

  const FACE = 0;
  const EDGE = 1;
  const SIDE = 2;
  const PANE = 3;

  const extrude = (corners, depth, chamfer) => {
    const ring = outline(corners);
    const half = depth / 2;
    const data = [];
    const put = (x, y, z, nx, ny, nz, tx, ty, tz, material, run = 0) => data.push(x, y, z, nx, ny, nz, tx, ty, tz, material, run);
    const lengths = [0];
    ring.forEach((p, index) => {
      const q = ring[(index + 1) % ring.length];
      lengths.push(lengths[index] + Math.hypot(q.x - p.x, q.y - p.y));
    });
    const inner = ring.map((p) => [p.x - p.nx * chamfer, p.y - p.ny * chamfer]);
    const caps = triangulate(inner);
    for (const [z, facing] of [[half, 1], [-half, -1]]) {
      for (const index of caps) put(inner[index][0], inner[index][1], z, 0, 0, facing, 1, 0, 0, FACE);
    }
    const strip = (from, to, normalA, normalB, material) => {
      ring.forEach((p, index) => {
        const next = (index + 1) % ring.length;
        const q = ring[next];
        const corner = [[p, index, from, normalA, 0], [q, next, from, normalA, 1], [q, next, to, normalB, 1], [p, index, from, normalA, 0], [q, next, to, normalB, 1], [p, index, to, normalB, 0]];
        for (const [point, at, edge, normal, end] of corner) {
          const [x, y, z] = edge(point, at);
          const [nx, ny, nz] = normal(point);
          put(x, y, z, nx, ny, nz, -point.ny, point.nx, 0, material, lengths[index + end]);
        }
      });
    };
    const diagonal = Math.SQRT1_2;
    strip((p) => [p.x, p.y, half - chamfer], (p, at) => [inner[at][0], inner[at][1], half], (p) => [p.nx * diagonal, p.ny * diagonal, diagonal], (p) => [p.nx * diagonal, p.ny * diagonal, diagonal], EDGE);
    strip((p) => [p.x, p.y, -half + chamfer], (p, at) => [inner[at][0], inner[at][1], -half], (p) => [p.nx * diagonal, p.ny * diagonal, -diagonal], (p) => [p.nx * diagonal, p.ny * diagonal, -diagonal], EDGE);
    strip((p) => [p.x, p.y, half - chamfer], (p) => [p.x, p.y, -half + chamfer], (p) => [p.nx, p.ny, 0], (p) => [p.nx, p.ny, 0], SIDE);
    return new Float32Array(data);
  };

  const pane = () => {
    const data = extrude(TILE, 128, 3);
    for (let i = 9; i < data.length; i += 11) data[i] = PANE;
    return data;
  };

  const VERTEX = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in vec3 aTangent;
in float aMaterial;
in float aRun;
uniform mat3 uTurn;
uniform vec3 uShift;
uniform vec2 uCentre;
uniform vec2 uHalf;
uniform float uScale;
uniform float uLift;
uniform vec4 uPane;
out vec3 vObject;
out vec3 vView;
out vec3 vNormal;
out vec3 vTangent;
out float vRun;
flat out int vMaterial;
void main() {
  vec3 local = aPosition;
  if (aMaterial > 2.5) local.xy = uPane.xy + local.xy * uPane.zw;
  vObject = local;
  vec3 world = uTurn * ((local + uShift) * uScale);
  world.z += uLift;
  float w = (${EYE.toFixed(1)} - world.z) / ${EYE.toFixed(1)};
  vView = world;
  vNormal = uTurn * aNormal;
  vTangent = uTurn * aTangent;
  vRun = aRun;
  vMaterial = int(aMaterial + 0.5);
  gl_Position = vec4((world.xy + uCentre * w) / uHalf, -world.z / 4200.0 * w, w);
}`;

  const FRAGMENT = `#version 300 es
precision highp float;
in vec3 vObject;
in vec3 vView;
in vec3 vNormal;
in vec3 vTangent;
in float vRun;
flat in int vMaterial;
uniform vec2 uUpper[7];
uniform vec2 uLower[8];
uniform vec3 uUpperShift;
uniform vec3 uLowerShift;
uniform vec3 uShift;
uniform vec4 uHeat[${HEAT}];
uniform vec2 uHot[${HEAT}];
uniform vec3 uTorch;
uniform float uTorchPower;
uniform float uSweep;
uniform float uScale;
uniform float uScreen;
uniform float uPrompt;
uniform float uBlink;
uniform float uFade;
uniform vec4 uPane;
uniform vec4 uGlass;
out vec4 outColor;

const vec3 SIGNAL = vec3(0.0006, 0.855, 0.305);

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float edgeDistance(vec2 p, vec2 a, vec2 b, inout float d, inout float s) {
  vec2 e = b - a;
  vec2 w = p - a;
  vec2 c = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
  d = min(d, dot(c, c));
  bvec3 t = bvec3(p.y >= a.y, p.y < b.y, e.x * w.y > e.y * w.x);
  if (all(t) || all(not(t))) s = -s;
  return d;
}

float upper(vec2 p) {
  float d = 1e9;
  float s = 1.0;
  for (int i = 0; i < 7; i++) edgeDistance(p, uUpper[(i + 6) % 7], uUpper[i], d, s);
  return s * sqrt(d);
}

float lower(vec2 p) {
  float d = 1e9;
  float s = 1.0;
  for (int i = 0; i < 8; i++) edgeDistance(p, uLower[(i + 7) % 8], uLower[i], d, s);
  return s * sqrt(d);
}

float steel(vec2 p) {
  return min(upper(p - uUpperShift.xy), lower(p - uLowerShift.xy));
}

float panel(vec3 d, vec3 c, vec3 u, vec2 size, float soft) {
  float k = dot(d, c);
  if (k < 0.03) return 0.0;
  vec3 v = cross(c, u);
  vec2 p = abs(vec2(dot(d, u), dot(d, v)) / k);
  vec2 e = 1.0 - smoothstep(size - soft, size + soft, p);
  return e.x * e.y;
}

vec3 studio(vec3 d, float rough) {
  float soft = 0.03 + rough * 0.8;
  vec3 c = mix(vec3(0.018, 0.021, 0.026), vec3(0.150, 0.166, 0.185), smoothstep(-0.9, 0.2, d.y));
  c = mix(c, vec3(0.30, 0.325, 0.35), smoothstep(0.05, 0.95, d.y));
  c += vec3(1.02, 1.05, 1.08) * panel(d, normalize(vec3(-0.30, 1.0, -0.30)), vec3(1.0, 0.0, 0.0), vec2(0.95, 0.46), soft);
  c += vec3(0.70, 0.73, 0.77) * panel(d, normalize(vec3(-1.0, -0.22, -0.30)), normalize(vec3(-0.30, 0.0, 1.0)), vec2(0.34, 0.40), soft);
  c += vec3(0.30, 0.32, 0.35) * panel(d, normalize(vec3(-0.80, -0.95, 0.05)), normalize(vec3(0.05, 0.0, 0.8)), vec2(0.42, 0.20), soft);
  c += vec3(1.15, 1.18, 1.22) * panel(d, normalize(vec3(1.0, 0.10, -0.52)), normalize(vec3(0.52, 0.0, 1.0)), vec2(0.085, 0.9), soft);
  c += vec3(0.34, 0.36, 0.40) * panel(d, normalize(vec3(1.0, -0.55, 0.15)), normalize(vec3(-0.15, 0.0, 1.0)), vec2(0.30, 0.16), soft);
  c += vec3(0.95, 0.98, 1.02) * panel(d, normalize(vec3(uSweep, 0.0, 0.8)), vec3(0.0, 1.0, 0.0), vec2(2.4, 0.13), soft);
  return c;
}

vec3 room(vec3 r) {
  return normalize(r + vView / (uScale * 640.0));
}

vec3 brushed(vec3 view, vec3 n, vec3 t, float rough, float spread) {
  vec3 b = normalize(cross(n, t));
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = -3; i <= 3; i++) {
    float o = float(i) / 3.0;
    float w = exp(-o * o * 1.6);
    vec3 m = normalize(n + b * o * spread);
    sum += studio(room(reflect(-view, m)), rough) * w;
    total += w;
  }
  return sum / total;
}

vec3 film(float depth) {
  vec3 phase = 4.0 * 3.14159 * 2.4 * depth / vec3(655.0, 545.0, 445.0);
  return 0.5 + 0.5 * cos(phase);
}

vec3 ember(float t) {
  return vec3(1.0, 0.24, 0.035) * smoothstep(0.0, 0.55, t) * 1.7 + vec3(0.6, 0.62, 0.22) * smoothstep(0.55, 1.1, t) * 1.8;
}

float prompt(vec2 p) {
  vec2 q = vec2(p.x * 0.866, p.x * 0.5 - p.y);
  vec2 v[7] = vec2[7](vec2(-101.5, -95.0), vec2(4.5, -31.0), vec2(4.5, -8.0), vec2(-101.5, 55.0), vec2(-101.5, 31.0), vec2(-32.0, -19.5), vec2(-101.5, -69.0));
  float d = 1e9;
  float s = 1.0;
  for (int i = 0; i < 7; i++) edgeDistance(q, v[(i + 6) % 7], v[i], d, s);
  float chevron = s * sqrt(d) - 6.0;
  vec2 e = abs(q - vec2(60.0, 51.5)) - vec2(49.5, 13.5);
  float line = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 5.0;
  return uBlink > 0.5 ? min(chevron, line) : chevron;
}

void main() {
  vec3 view = normalize(vec3(0.0, 0.0, ${EYE.toFixed(1)}) - vView);
  vec3 n = normalize(vNormal);
  if (dot(n, view) < 0.0) n = -n;
  vec3 t = normalize(vTangent);
  vec3 place = vObject + uShift;
  vec3 color;

  if (vMaterial == ${PANE}) {
    float wall = steel(place.xy);
    float shade = smoothstep(-2.0, 70.0, wall);
    vec3 r = reflect(-view, n);
    float fresnel = 0.0065 + 0.45 * pow(1.0 - max(dot(n, view), 0.0), 5.0);
    color = vec3(0.0018, 0.0026, 0.0027) * mix(0.35, 1.0, shade) + studio(room(r), 0.0) * fresnel * mix(0.2, 1.0, shade);
    float sheen = dot(vObject.xy, vec2(0.80, 0.60)) + dot(r.xy, vec2(520.0, 260.0));
    color += vec3(0.0085, 0.0098, 0.0105) * (smoothstep(-226.0, -222.0, sheen) - smoothstep(-96.0, -92.0, sheen) + 0.6 * (smoothstep(-70.0, -66.0, sheen) - smoothstep(-44.0, -40.0, sheen))) * shade;
    if (vObject.z > 63.0) {
      float d = prompt((vObject.xy - uPane.xy) / uPane.zw);
      float aa = fwidth(d);
      float ink = 1.0 - smoothstep(-aa * 0.75, aa * 0.75, d);
      color = mix(color, SIGNAL * 1.02, ink * uPrompt);
      color += SIGNAL * (0.16 * exp(-max(d, 0.0) / 22.0) + 0.05 * exp(-max(d, 0.0) / 80.0)) * uPrompt * (1.0 - ink);
      color += SIGNAL * 0.42 * exp(-max(wall, 0.0) / 6.0) * uScreen;
    }
  } else {
    float along = vMaterial == ${FACE} ? vObject.x : vRun;
    float across = vMaterial == ${FACE} ? vObject.y : vObject.z;
    float fine = 1.0 / (1.0 + pow(fwidth(across) * 0.95, 2.0) * 1.4);
    float streak = (noise(vec2(along * 0.006, across * 0.85)) - 0.5) * fine;
    float broad = noise(vec2(along * 0.0035 + 7.0, across * 0.16)) - 0.5;
    vec3 b = normalize(cross(n, t));
    vec3 reflected;
    float worn = 1.0;
    if (vMaterial == ${EDGE}) {
      reflected = studio(room(reflect(-view, n)), 0.05) * 1.7 + 0.17;
    } else {
      float spread = vMaterial == ${FACE} ? 0.26 : 0.20;
      vec3 bent = normalize(n + b * (streak * 0.16 + broad * 0.05));
      reflected = brushed(view, bent, t, 0.22, spread);
      worn = 1.0 + streak * 0.34 + broad * 0.12;
    }
    vec3 base = vec3(0.70, 0.725, 0.75);

    vec3 toTorch = place - uTorch;
    float alongTorch = vMaterial == ${FACE} ? toTorch.x : length(toTorch) * 0.7;
    float acrossTorch = vMaterial == ${FACE} ? length(toTorch.yz) : length(toTorch) * 0.7;
    float core = exp(-(alongTorch * alongTorch) / 2600.0 - (acrossTorch * acrossTorch) / 30000.0);
    float halo = exp(-dot(toTorch, toTorch) / 52000.0);
    float torch = (core * 0.85 + halo * 0.32) * (1.0 + streak * 1.3) * uTorchPower;

    float oxide = 0.0;
    float hot = 0.0;
    for (int i = 0; i < ${HEAT}; i++) {
      if (uHeat[i].w <= 0.0) continue;
      vec3 q = vObject - uHeat[i].xyz;
      float d = dot(q, q);
      oxide += uHeat[i].w * exp(-d / (uHot[i].y * uHot[i].y));
      hot += uHot[i].x * exp(-d / (uHot[i].y * uHot[i].y * 0.22));
    }
    oxide = 1.0 - exp(-oxide * 1.15);
    oxide *= 1.0 + streak * 0.22;
    vec3 tint = mix(vec3(1.0), film(oxide * 86.0), smoothstep(0.02, 0.35, oxide) * 0.94);

    color = reflected * base * worn;
    color += vec3(0.95, 0.98, 1.0) * torch * mix(0.5, 1.0, base.r);
    color *= mix(vec3(1.0), tint * 1.28, smoothstep(0.0, 0.2, oxide));
    color += ember(hot) * smoothstep(0.12, 0.6, hot);

    if (vMaterial == ${SIDE}) {
      vec2 centre = clamp(place.xy, uGlass.xy, uGlass.zw);
      float reach = distance(place.xy, centre);
      float glow = exp(-reach / 20.0) * smoothstep(-40.0, 70.0, place.z);
      color *= mix(1.0, 0.16, exp(-reach / 24.0) * smoothstep(120.0, 20.0, place.z + 40.0 * uScreen));
      color += SIGNAL * glow * (0.045 + uScreen * 0.42);
    }
  }

  color = color / (1.0 + max(max(color.r, color.g), color.b) * 0.16) * 1.08;
  color = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));
  color += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  outColor = vec4(color, 1.0) * uFade;
}`;

  const rotation = (x, y) => {
    const cx = Math.cos(x);
    const sx = Math.sin(x);
    const cy = Math.cos(y);
    const sy = Math.sin(y);
    return [cy, 0, sy, sx * sy, cx, -sx * cy, -cx * sy, sx, cx * cy];
  };

  const columns = (m) => new Float32Array([m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);
  const apply = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  const inverse = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];


  const STRIDE = 11;

  const mount = ({ canvas, hero, stage, area: field, onOpened, onClosed, onHover, onActivate }) => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
    if (!gl) return null;

    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    };

    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);

    const at = {};
    for (const name of ["uTurn", "uShift", "uCentre", "uHalf", "uScale", "uLift", "uPane", "uGlass", "uUpper", "uLower", "uUpperShift", "uLowerShift", "uHeat", "uHot", "uTorch", "uTorchPower", "uSweep", "uScreen", "uPrompt", "uBlink", "uFade"]) at[name] = gl.getUniformLocation(program, name);
    gl.uniform2fv(at.uUpper, UPPER.flatMap(([x, y]) => [x, -y]));
    gl.uniform2fv(at.uLower, LOWER.flatMap(([x, y]) => [x, -y]));

    const load = (data) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      let offset = 0;
      for (const [name, size] of [["aPosition", 3], ["aNormal", 3], ["aTangent", 3], ["aMaterial", 1], ["aRun", 1]]) {
        const slot = gl.getAttribLocation(program, name);
        if (slot >= 0) {
          gl.enableVertexAttribArray(slot);
          gl.vertexAttribPointer(slot, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
        }
        offset += size;
      }
      return { vao, data, count: data.length / STRIDE };
    };

    const upper = load(extrude(UPPER, DEPTH, CHAMFER));
    const lower = load(extrude(LOWER, DEPTH, CHAMFER));
    const glass = load(pane());
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 0);

    const view = { width: 0, height: 0, ratio: 1, limit: 2 };
    const rest = { x: 0, y: 0, scale: 1 };
    const spread = { x: 0, y: 0, scale: 1, upper: [0, 0], lower: [0, 0], half: [210, 167], middle: [-4, -11] };
    const pose = { x: 0.34, y: -0.62, vx: 0, vy: 0 };
    const drag = { active: false, id: 0, x: 0, y: 0, travel: 0, since: 0, vx: 0, vy: 0 };
    const pointer = { x: 0, y: 0, known: false, over: false, touch: false, moved: -1e9 };
    const torch = { x: -60, y: 160, z: 90, power: 0 };
    const parting = { value: 1.6, speed: 0, goal: 0 };
    const progress = { value: 0, goal: 0 };
    const intro = { value: calm.matches ? 1 : 0 };
    let heats = [];
    let last = 0;
    let frame = 0;
    let visible = true;
    let slow = 0;
    let lastHit = null;
    let current = null;

    const measure = () => {
      const area = hero.getBoundingClientRect();
      const box = (field || stage).getBoundingClientRect();
      view.width = area.width;
      view.height = area.height;
      const ratio = Math.min(window.devicePixelRatio || 1, view.limit, Math.sqrt(3.6e6 / (view.width * view.height)));
      view.ratio = ratio;
      const width = Math.round(view.width * ratio);
      const height = Math.round(view.height * ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      rest.x = box.left - area.left + box.width / 2 - view.width / 2;
      rest.y = view.height / 2 - (box.top - area.top + box.height / 2);
      rest.scale = Math.min(box.width / 700, box.height / 745);
    };

    const frameFor = (box) => {
      const area = hero.getBoundingClientRect();
      const width = box.width;
      const height = box.height;
      spread.x = box.left - area.left + width / 2 - view.width / 2;
      spread.y = view.height / 2 - (box.top - area.top + height / 2);
      spread.scale = clamp(Math.max(view.width / 1080, view.height / 760), 0.62, 1.9);
      const s = spread.scale;
      const margin = 9;
      spread.upper = [(-width / 2 - margin) / s + 214, (height / 2 + margin) / s - 156];
      spread.lower = [(width / 2 + margin) / s - 206, (-height / 2 - margin) / s + 178];
      spread.half = [width / 2 / s, height / 2 / s];
    };

    const compose = () => {
      const o = progress.value;
      const swing = ease(clamp(o * 1.12, 0, 1));
      const slide = ease(clamp((o - 0.22) / 0.78, 0, 1));
      const gap = parting.value * 15 * (1 - slide);
      const bob = calm.matches ? 0 : Math.sin(last / 1700) * 5 * (1 - swing);
      const scale = Math.exp(mix(Math.log(rest.scale), Math.log(spread.scale), swing));
      const px = pointer.known ? clamp((pointer.x - view.width / 2) / view.width, -0.5, 0.5) : 0;
      const py = pointer.known ? clamp((pointer.y - view.height / 2) / view.height, -0.5, 0.5) : 0;
      const turn = rotation(mix(ISO_X + pose.x, py * 0.05, swing), mix(ISO_Y + pose.y, px * 0.07, swing));
      return {
        turn,
        scale,
        x: mix(rest.x, spread.x, swing),
        y: mix(rest.y + bob, spread.y, swing),
        lift: -swing * (DEPTH / 2) * scale,
        upper: [mix(-gap, spread.upper[0], slide), mix(gap, spread.upper[1], slide), 0],
        lower: [mix(gap, spread.lower[0], slide), mix(-gap, spread.lower[1], slide), 0],
        half: [mix(210, spread.half[0], slide), mix(167, spread.half[1], slide)],
        middle: [mix(-4, 0, slide), mix(-11, 0, slide)],
        swing,
        slide,
      };
    };

    const cast = (x, y, scene) => {
      const px = x - view.width / 2 - scene.x;
      const py = view.height / 2 - y - scene.y;
      const origin = inverse(scene.turn, [0, 0, EYE - scene.lift]).map((value) => value / scene.scale);
      const far = inverse(scene.turn, [px, py, -scene.lift]).map((value) => value / scene.scale);
      return { origin, direction: [far[0] - origin[0], far[1] - origin[1], far[2] - origin[2]] };
    };

    const strike = (ray, mesh, shift) => {
      const { data } = mesh;
      const ox = ray.origin[0] - shift[0];
      const oy = ray.origin[1] - shift[1];
      const oz = ray.origin[2] - shift[2];
      const [dx, dy, dz] = ray.direction;
      let best = Infinity;
      for (let i = 0; i < data.length; i += STRIDE * 3) {
        const ax = data[i]; const ay = data[i + 1]; const az = data[i + 2];
        const e1x = data[i + STRIDE] - ax; const e1y = data[i + STRIDE + 1] - ay; const e1z = data[i + STRIDE + 2] - az;
        const e2x = data[i + STRIDE * 2] - ax; const e2y = data[i + STRIDE * 2 + 1] - ay; const e2z = data[i + STRIDE * 2 + 2] - az;
        const hx = dy * e2z - dz * e2y; const hy = dz * e2x - dx * e2z; const hz = dx * e2y - dy * e2x;
        const det = e1x * hx + e1y * hy + e1z * hz;
        if (Math.abs(det) < 1e-9) continue;
        const f = 1 / det;
        const sx = ox - ax; const sy = oy - ay; const sz = oz - az;
        const u = f * (sx * hx + sy * hy + sz * hz);
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y; const qy = sz * e1x - sx * e1z; const qz = sx * e1y - sy * e1x;
        const v = f * (dx * qx + dy * qy + dz * qz);
        if (v < 0 || u + v > 1) continue;
        const t = f * (e2x * qx + e2y * qy + e2z * qz);
        if (t > 1e-4 && t < best) best = t;
      }
      if (best === Infinity) return null;
      return { distance: best, point: [ox + dx * best, oy + dy * best, oz + dz * best] };
    };

    const probe = (x, y, scene) => {
      const ray = cast(x, y, scene);
      const first = strike(ray, upper, scene.upper);
      const second = strike(ray, lower, scene.lower);
      const pane3 = { data: glass.data };
      const middle = scene.slide < 0.02 ? strike(ray, pane3, [0, 0, 0]) : null;
      const hits = [first && { ...first, piece: 0 }, second && { ...second, piece: 1 }, middle && { ...middle, piece: 2 }].filter(Boolean).sort((a, b) => a.distance - b.distance);
      return { ray, hit: hits[0] || null };
    };

    const warm = (piece, point, amount) => {
      const near = heats.find((spot) => spot.piece === piece && Math.hypot(spot.x - point[0], spot.y - point[1], spot.z - point[2]) < 24);
      if (near) {
        near.heat = Math.min(1.25, near.heat + amount);
        near.age *= 0.9;
        return;
      }
      const spot = { piece, x: point[0], y: point[1], z: point[2], heat: 0.26 + amount, oxide: 0, age: 0 };
      if (heats.length >= HEAT) {
        let weakest = 0;
        heats.forEach((other, index) => { if (other.oxide + other.heat < heats[weakest].oxide + heats[weakest].heat) weakest = index; });
        heats[weakest] = spot;
      } else {
        heats.push(spot);
      }
    };

    const update = (delta, elapsed = delta) => {
      const still = calm.matches;
      if (intro.value < 1) intro.value = Math.min(1, intro.value + delta / 1.25);
      if (progress.value !== progress.goal) {
        const step = elapsed / (progress.goal ? 1.15 : 0.95);
        const before = progress.value;
        progress.value = still ? progress.goal : clamp(progress.value + (progress.goal ? step : -step), 0, 1);
        if (before < 0.72 && progress.value >= 0.72 && progress.goal) onOpened();
        if (progress.value === 0 && !progress.goal) onClosed();
      }

      const dx = pointer.known && !pointer.touch ? clamp((pointer.x - view.width / 2 - rest.x) / (view.width * 0.5), -1.2, 1.2) : 0;
      const dy = pointer.known && !pointer.touch ? clamp((pointer.y - view.height / 2 + rest.y) / (view.height * 0.5), -1.2, 1.2) : 0;
      const start = 1 - ease(intro.value);
      const goalY = dx * 0.30 - start * 0.75 + (still || pointer.known ? 0 : Math.sin(last / 2600) * 0.07);
      const goalX = dy * 0.20 - start * 0.12;
      if (drag.active) {
        pose.vx = drag.vx;
        pose.vy = drag.vy;
      } else if (still) {
        pose.x = 0;
        pose.y = 0;
      } else {
        const turnBack = Math.round(pose.y / (Math.PI * 2)) * Math.PI * 2;
        const fast = Math.min(1, Math.abs(pose.vy) / 3);
        const stiff = mix(34, 3, fast);
        const damp = mix(8.6, 1.3, fast);
        pose.vy += ((goalY + turnBack - pose.y) * stiff - pose.vy * damp) * delta;
        pose.vx += ((goalX - pose.x) * 34 - pose.vx * 8.6) * delta;
        pose.y += pose.vy * delta;
        pose.x += pose.vx * delta;
      }

      parting.goal = progress.goal ? 0 : pointer.over ? 1 : start * 2.4;
      parting.speed += ((parting.goal - parting.value) * 150 - parting.speed * 17) * delta;
      parting.value = still ? 0 : parting.value + parting.speed * delta;

      const scene = compose();
      current = scene;
      const active = pointer.known && !pointer.touch && last - pointer.moved < 6000;
      let over = false;
      if (pointer.known && (!pointer.touch || drag.active)) {
        const { ray, hit } = probe(pointer.x, pointer.y, scene);
        over = Boolean(hit);
        if (hit && hit.piece < 2) {
          const shift = hit.piece ? scene.lower : scene.upper;
          const place = [hit.point[0] + shift[0], hit.point[1] + shift[1], hit.point[2]];
          torch.x += (place[0] - torch.x) * Math.min(1, delta * 16);
          torch.y += (place[1] - torch.y) * Math.min(1, delta * 16);
          torch.z += (place[2] - torch.z) * Math.min(1, delta * 16);
          if (last - pointer.moved < 1600 || drag.active) {
            const from = lastHit && lastHit.piece === hit.piece && last - lastHit.time < 120 ? lastHit.point : hit.point;
            const span = Math.hypot(hit.point[0] - from[0], hit.point[1] - from[1], hit.point[2] - from[2]);
            const count = Math.min(5, Math.max(1, Math.ceil(span / 26)));
            for (let step = 1; step <= count; step += 1) {
              const share = step / count;
              warm(hit.piece, [mix(from[0], hit.point[0], share), mix(from[1], hit.point[1], share), mix(from[2], hit.point[2], share)], (delta * 2.1) / count);
            }
            lastHit = { piece: hit.piece, point: hit.point, time: last };
          }
        } else {
          lastHit = null;
          const travel = (DEPTH / 2 - ray.origin[2]) / ray.direction[2];
          if (travel > 0) {
            const tx = clamp(ray.origin[0] + ray.direction[0] * travel, -900, 900);
            const ty = clamp(ray.origin[1] + ray.direction[1] * travel, -900, 900);
            torch.x += (tx - torch.x) * Math.min(1, delta * 9);
            torch.y += (ty - torch.y) * Math.min(1, delta * 9);
            torch.z += (DEPTH / 2 - torch.z) * Math.min(1, delta * 9);
          }
        }
      } else if (!still) {
        torch.x += (Math.sin(last / 2100) * 330 - torch.x) * Math.min(1, delta * 2);
        torch.y += (Math.cos(last / 2900) * 330 - torch.y) * Math.min(1, delta * 2);
        torch.z += (DEPTH / 2 - torch.z) * Math.min(1, delta * 2);
      }
      torch.power += ((active ? 1 : 0.55) - torch.power) * Math.min(1, delta * 4);
      if (over !== pointer.over) {
        pointer.over = over;
        onHover(over && progress.goal === 0);
      }

      heats = heats.filter((spot) => {
        spot.age += delta;
        spot.oxide = Math.max(spot.oxide * Math.exp(-delta / 5.2), Math.min(1.1, spot.heat * 0.92));
        spot.heat *= Math.exp(-delta / 0.75);
        return spot.oxide > 0.012;
      });
    };

    const send = (piece) => {
      const heat = new Float32Array(HEAT * 4);
      const hot = new Float32Array(HEAT * 2);
      let index = 0;
      for (const spot of heats) {
        if (spot.piece !== piece) continue;
        heat.set([spot.x, spot.y, spot.z, spot.oxide], index * 4);
        hot.set([spot.heat, 40 + 46 * (1 - Math.exp(-spot.age / 2.2))], index * 2);
        index += 1;
      }
      gl.uniform4fv(at.uHeat, heat);
      gl.uniform2fv(at.uHot, hot);
    };

    const draw = () => {
      const scene = current;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix3fv(at.uTurn, false, columns(scene.turn));
      gl.uniform2f(at.uCentre, scene.x, scene.y);
      gl.uniform2f(at.uHalf, view.width / 2, view.height / 2);
      gl.uniform1f(at.uScale, scene.scale);
      gl.uniform1f(at.uLift, scene.lift);
      gl.uniform3fv(at.uUpperShift, scene.upper);
      gl.uniform3fv(at.uLowerShift, scene.lower);
      gl.uniform3f(at.uTorch, torch.x, torch.y, torch.z);
      gl.uniform1f(at.uTorchPower, torch.power * 0.62);
      gl.uniform1f(at.uSweep, mix(-3.2, 2.6, ease(intro.value)));
      gl.uniform1f(at.uScreen, clamp(parting.value, 0, 1.5) * 0.5 + Math.sin(Math.PI * scene.slide) * 0.8);
      gl.uniform1f(at.uPrompt, 1 - smooth(0.12, 0.6, scene.slide));
      gl.uniform1f(at.uBlink, calm.matches || Math.floor(last / 560) % 2 === 0 ? 1 : 0);
      gl.uniform1f(at.uFade, 1);
      const sx = scene.half[0] / 210;
      const sy = scene.half[1] / 167;
      gl.uniform4f(at.uPane, scene.middle[0] + 4 * sx, scene.middle[1] + 11 * sy, sx, sy);
      gl.uniform4f(at.uGlass, scene.middle[0] - scene.half[0], scene.middle[1] - scene.half[1], scene.middle[0] + scene.half[0], scene.middle[1] + scene.half[1]);
      gl.uniform3f(at.uShift, 0, 0, 0);
      gl.bindVertexArray(glass.vao);
      gl.drawArrays(gl.TRIANGLES, 0, glass.count);
      gl.uniform3fv(at.uShift, scene.upper);
      send(0);
      gl.bindVertexArray(upper.vao);
      gl.drawArrays(gl.TRIANGLES, 0, upper.count);
      gl.uniform3fv(at.uShift, scene.lower);
      send(1);
      gl.bindVertexArray(lower.vao);
      gl.drawArrays(gl.TRIANGLES, 0, lower.count);
    };

    const tick = (now) => {
      frame = 0;
      const elapsed = last ? (now - last) / 1000 : 0.016;
      const delta = Math.min(0.05, elapsed);
      if (last && now - last > 30 && now - last < 200) slow += 1;
      else if (slow > 0) slow -= 0.25;
      if (slow > 36 && view.limit > 0.8) {
        view.limit = Math.max(0.75, view.ratio * 0.78);
        slow = 0;
        measure();
      }
      last = now;
      update(delta, Math.min(0.15, elapsed));
      draw();
      schedule();
    };

    const schedule = () => {
      if (frame || !visible || document.hidden) return;
      if (calm.matches && progress.value === progress.goal && !heats.length && last) return;
      frame = requestAnimationFrame(tick);
    };

    const place = (event) => {
      const area = canvas.getBoundingClientRect();
      pointer.x = event.clientX - area.left;
      pointer.y = event.clientY - area.top;
      pointer.touch = event.pointerType === "touch";
      pointer.known = true;
      pointer.moved = performance.now();
      schedule();
    };

    window.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch" && !drag.active) return;
      const now = performance.now();
      if (drag.active && event.pointerId === drag.id) {
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        const elapsed = Math.max(8, now - drag.last) / 1000;
        drag.x = event.clientX;
        drag.y = event.clientY;
        drag.last = now;
        drag.travel += Math.abs(dx) + Math.abs(dy);
        pose.y += dx * 0.0085;
        pose.x = clamp(pose.x + dy * 0.006, -1.1, 0.8);
        drag.vy = mix(drag.vy, clamp((dx * 0.0085) / elapsed, -9, 9), 0.4);
        drag.vx = mix(drag.vx, clamp((dy * 0.006) / elapsed, -5, 5), 0.4);
      }
      place(event);
    }, { passive: true });

    document.documentElement.addEventListener("pointerleave", () => {
      pointer.moved = -1e9;
      pointer.known = false;
      if (pointer.over) {
        pointer.over = false;
        onHover(false);
      }
    });

    stage.addEventListener("pointerdown", (event) => {
      if (progress.goal || event.button || event.target.closest("button")) return;
      place(event);
      if (!probe(pointer.x, pointer.y, current || compose()).hit) return;
      Object.assign(drag, { active: true, id: event.pointerId, x: event.clientX, y: event.clientY, travel: 0, since: performance.now(), last: performance.now(), vx: 0, vy: 0 });
      stage.setPointerCapture(event.pointerId);
    });

    const release = (event) => {
      if (!drag.active || event.pointerId !== drag.id) return;
      drag.active = false;
      if (performance.now() - drag.last > 90) {
        pose.vx = 0;
        pose.vy = 0;
      }
      if (event.type === "pointerup" && drag.travel < 7 && performance.now() - drag.since < 420) onActivate();
      if (event.pointerType === "touch") {
        pointer.known = false;
        pointer.over = false;
      }
    };
    stage.addEventListener("pointerup", release);
    stage.addEventListener("pointercancel", release);

    const refresh = () => {
      last = last || performance.now();
      update(0.001);
      draw();
      schedule();
    };

    new ResizeObserver(() => {
      measure();
      refresh();
    }).observe(hero);
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      schedule();
    }).observe(canvas);
    document.addEventListener("visibilitychange", () => {
      last = 0;
      schedule();
    });
    calm.addEventListener("change", schedule);
    canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());

    measure();
    current = compose();
    schedule();

    return {
      open(box) {
        measure();
        frameFor(box);
        progress.goal = 1;
        drag.active = false;
        if (progress.value >= 0.72) onOpened();
        schedule();
      },
      reframe(box) {
        measure();
        frameFor(box);
        if (visible) refresh();
      },
      close() {
        progress.goal = 0;
        schedule();
      },
      get progress() {
        return progress.value;
      },
      freeze(settings) {
        cancelAnimationFrame(frame);
        visible = false;
        Object.assign(pose, settings.pose || {});
        intro.value = 1;
        parting.value = settings.part || 0;
        progress.value = settings.open || 0;
        progress.goal = settings.open || 0;
        last = settings.time || 0;
        if (settings.torch) Object.assign(torch, settings.torch);
        heats = settings.heats || [];
        current = compose();
        draw();
      },
    };
  };

  window.SteelShell = { mount };
})();
