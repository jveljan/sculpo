// The GLSL of the renderer. It is fixed: a scene is data in a texture, so these programs compile once per page.
// Drivers copy every function call into its place and often run both sides of an "if". So field() has one call of the shape
// function, and what costs time everywhere but is rarely used (groups that cut) is only in a second program.

/**
 * The program for parts with a group that cuts or paints.
 * @param {string} source
 * @returns {string}
 */
export const withGroups = (source) => source.replace('\n', '\n#define GROUPS\n');

const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

/** The distance field: reads the solids of one part from the scene texture. */
const FIELD = `
uniform highp sampler2D uScene;
vec4 cell(int i) { return texelFetch(uScene, ivec2(i & 255, i >> 8), 0); }
vec3 turnBack(vec4 q, vec3 v) { vec3 t = 2.0 * cross(v, q.xyz); return v + q.w * t + cross(t, q.xyz); }

float shapeDistance(int shape, vec3 p, vec4 size) {
  if (shape == 0) { vec3 q = abs(p) - size.xyz + size.w; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - size.w; }
  if (shape == 1) return length(p) - size.x;
  if (shape == 2) { vec2 d = vec2(length(p.xz) - size.x, abs(p.y) - size.y) + size.w; return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - size.w; }
  if (shape == 3) {
    float h = size.y - size.w, low = max(size.x - size.w, 0.0), high = max(size.z - size.w, 0.0);
    vec2 q = vec2(length(p.xz), p.y), k1 = vec2(high, h), k2 = vec2(high - low, 2.0 * h);
    vec2 ca = vec2(q.x - min(q.x, q.y < 0.0 ? low : high), abs(q.y) - h);
    vec2 cb = q - k1 + k2 * clamp(dot(k1 - q, k2) / dot(k2, k2), 0.0, 1.0);
    return (cb.x < 0.0 && ca.y < 0.0 ? -1.0 : 1.0) * sqrt(min(dot(ca, ca), dot(cb, cb))) - size.w;
  }
  if (shape == 4) { p.y -= clamp(p.y, -size.y, size.y); return length(p) - size.x; }
  if (shape == 5) return length(vec2(length(p.xz) - size.x, p.y)) - size.y;
  if (shape == 6) { float k0 = length(p / size.xyz), k1 = length(p / (size.xyz * size.xyz)); return k0 * (k0 - 1.0) / max(k1, 1e-6); }
  return 1e9;
}
// Distance to a shape with points.
float lineDistance(int shape, vec3 p, vec4 size) {
  int first = int(size.x), count = int(size.y);
  float near = 1e9, side = 1.0;
  vec4 a = cell(first + (shape == 9 ? count - 1 : 0));
  vec2 flatly = shape == 7 ? vec2(length(p.xz), p.y) : p.xy;
  for (int i = shape == 9 ? 0 : 1; i < count; i++) {
    vec4 b = cell(first + i);
    if (shape == 8) { // a tube; w = the radius at each point
      vec3 e = b.xyz - a.xyz, w = p - a.xyz;
      float t = clamp(dot(w, e) / max(dot(e, e), 1e-12), 0.0, 1.0);
      near = min(near, length(w - e * t) - mix(a.w, b.w, t));
    } else { // a flat line with corners; the profile of a turned shape is open at the axis
      vec2 e = b.xy - a.xy, w = flatly - a.xy;
      near = min(near, length(w - e * clamp(dot(w, e) / max(dot(e, e), 1e-12), 0.0, 1.0)));
      if ((a.y > flatly.y) != (b.y > flatly.y) && w.x < e.x * w.y / e.y) side = -side;
    }
    a = b;
  }
  if (shape != 9) return near * side;
  vec2 e = vec2(near * side, abs(p.z) - size.z) + size.w;
  return min(max(e.x, e.y), 0.0) + length(max(e, 0.0)) - size.w;
}
float melted(float a, float b, float k) { float h = k > 0.0 ? max(k - abs(a - b), 0.0) / k : 0.0; return min(a, b) - h * h * k * 0.25; }

// Copies are not drawn one by one: the point goes to the place of the first copy, as seen from the nearest one or (second = 1)
// from its neighbor. A repeated solid has a row for each of the two (copies.js, pack.js).
vec3 toFirst(int row, vec3 p, float second) {
  vec4 along = cell(row + 6); vec3 at = cell(row + 2).xyz;
  if (along.w < 0.0) {
    float exact = dot(p - at, along.xyz) / dot(along.xyz, along.xyz), last = -along.w - 1.0, near = clamp(floor(exact + 0.5), 0.0, last);
    return p - along.xyz * clamp(near + (exact < near ? -second : second), 0.0, last);
  }
  vec3 middle = cell(row + 7).xyz, v = p - middle, one = at - middle;
  one -= along.xyz * dot(one, along.xyz);
  if (dot(one, one) < 1e-8) one = cross(along.xyz, abs(along.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0));
  float turn = 6.2831853 / along.w, across = dot(cross(one, v), along.xyz), ahead = dot(one, v);
  float exact = (abs(across) + abs(ahead) < 1e-12 ? 0.0 : atan(across, ahead)) / turn, near = floor(exact + 0.5);
  float angle = -(near + (exact < near ? -second : second)) * turn, c = cos(angle);
  return middle + v * c + cross(along.xyz, v) * sin(angle) + along.xyz * dot(along.xyz, v) * (1.0 - c);
}

// How close counts as a hit, at this distance from the eye. Cuts are this much larger (less than a pixel), or a cut that ends
// exactly at a surface would leave a skin without thickness there.
float near_enough = 0.0;

// Distance to one simple solid, or to one with points.
float solidDistance(int row, int shape, vec3 q) {
  vec3 p = turnBack(cell(row + 3), q);
  if (shape > 6) return lineDistance(shape, p, cell(row + 1));
  return shapeDistance(shape, p, cell(row + 1));
}

// Distance to the part. A solid that cannot change the answer is skipped before its rotation and shape are read. An opened
// group keeps what was there before in held, so its cuts stay inside it.
float field(vec3 p, ivec2 range) {
  float d = 1e9, held = 1e9;
  for (int i = 0; i < range.y; i++) {
    int row = (range.x + i) * 8;
    vec4 head = cell(row);
    int code = int(head.x), op = (code >> 4) & 7;
    float k = head.y;
    if (op == 3) continue; // paint has no solid of its own
#ifdef GROUPS
    if (op > 3) { float now = d; d = op == 4 ? 1e9 : melted(held, now, k); held = op == 4 ? now : 1e9; continue; }
#endif
    vec3 at = cell(row + 2).xyz, q = p;
    if ((code & 128) != 0) q.x = abs(q.x);
    if (code >= 256) q = toFirst(row, q, code >= 512 ? 1.0 : 0.0);
    q -= at;
    float near = length(q) - head.z;
    if (op == 0 && near > d + k) continue;
    if (op == 1 && near_enough * 2.0 - near < d - k) continue;
    float s = solidDistance(row, code & 15, q);
    if (op == 1) s = near_enough * 2.0 - s;
    d = op == 0 ? melted(d, s, k) : -melted(-d, -s, k);
  }
  return d;
}
`;

/** Places the box of one part; the fragment shader walks a ray through it. The cube is drawn with its far sides only. */
export const BOX_VERTEX = `${HEAD}
layout(location = 0) in vec4 aPlace;    // at, scale
layout(location = 1) in vec4 aRotation;
layout(location = 2) in vec4 aMiddle;   // middle of the box, first solid
layout(location = 3) in vec4 aHalf;     // half of the box, number of solids
uniform mat4 uView;
uniform vec3 uEye;       // camera position, or the light direction when uFlat = 1
uniform float uFlat;
uniform vec2 uJitter;
out vec3 vLocal;
flat out vec4 vPlace; flat out vec4 vRotation; flat out vec3 vMiddle; flat out vec3 vHalf; flat out vec3 vEye; flat out ivec2 vRange;
vec3 turn(vec4 q, vec3 v) { vec3 t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
vec3 turnBack(vec4 q, vec3 v) { vec3 t = 2.0 * cross(v, q.xyz); return v + q.w * t + cross(t, q.xyz); }
// Which of the 8 corners of the cube this vertex is: 6 faces of 2 triangles. Counted, not looked up in a constant table: with a
// table, Chrome on an Adreno 840 lost every thing as soon as the picture was wider than about 800 pixels.
int cornerOf(int vertex) {
  int face = vertex / 6, k = vertex % 6, axis = face >> 1, far = face & 1;
  int u = k == 1 || k == 4 || k == 5 ? 1 : 0, v = k == 2 || k == 3 || k == 5 ? 1 : 0;
  return (far << axis) | ((far == 1 ? u : v) << ((axis + 1) % 3)) | ((far == 1 ? v : u) << ((axis + 2) % 3));
}
void main() {
  int corner = cornerOf(gl_VertexID);
  vec3 side = vec3(corner & 1, (corner >> 1) & 1, corner >> 2) * 2.0 - 1.0;
  vLocal = aMiddle.xyz + aHalf.xyz * side;
  vPlace = aPlace; vRotation = aRotation; vMiddle = aMiddle.xyz; vHalf = aHalf.xyz;
  vRange = ivec2(aMiddle.w, aHalf.w);
  vEye = uFlat > 0.5 ? turnBack(aRotation, uEye) : turnBack(aRotation, uEye - aPlace.xyz) / aPlace.w;
  gl_Position = uView * vec4(aPlace.xyz + turn(aRotation, vLocal * aPlace.w), 1.0);
  gl_Position.xy += uJitter * gl_Position.w;
}`;

const MARCH = `
in vec3 vLocal;
flat in vec4 vPlace; flat in vec4 vRotation; flat in vec3 vMiddle; flat in vec3 vHalf; flat in vec3 vEye; flat in ivec2 vRange;
uniform mat4 uView;
vec3 turn(vec4 q, vec3 v) { vec3 t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
vec3 toWorld(vec3 p) { return vPlace.xyz + turn(vRotation, p * vPlace.w); }

// Walk from start to the far side of the box. Returns the distance walked, or -1 for a miss.
float march(vec3 start, vec3 ray, float fine, float grow, int most) {
  vec3 inverse = 1.0 / (abs(ray) + 1e-7) * (step(0.0, ray) * 2.0 - 1.0);
  vec3 a = (vMiddle - vHalf - start) * inverse, b = (vMiddle + vHalf - start) * inverse;
  vec3 low = min(a, b), high = max(a, b);
  float t = max(max(low.x, max(low.y, low.z)), 0.0), far = min(high.x, min(high.y, high.z));
  for (int i = 0; i < most; i++) {
    if (t > far) return -1.0;
    near_enough = fine + grow * t;
    float d = field(start + ray * t, vRange);
    if (d < near_enough) return t;
    t += d * 0.95;
  }
  return -1.0;
}
void writeDepth(vec3 world) { vec4 clip = uView * vec4(world, 1.0); gl_FragDepth = clip.z / clip.w * 0.5 + 0.5; }
`;

export const SHADOW_FRAGMENT = `${HEAD}${FIELD}${MARCH}
void main() {
  vec3 start = vLocal - vEye * dot(vHalf, vec3(4.0));
  float t = march(start, vEye, 0.004 / vPlace.w, 0.0, 40);
  if (t < 0.0) discard;
  writeDepth(toWorld(start + vEye * t));
}`;

const LIGHT = `
uniform highp sampler2DShadow uShadow;
uniform mat4 uSunView;
uniform vec3 uSun;       // towards the sun
uniform vec3 uSky; uniform vec3 uFill; uniform vec3 uGround; // fill = the light of the sky, which at night is brighter than the sky looks
uniform float uStrength; uniform float uSpread; uniform float uTurn; uniform float uBias;
uniform int uGlows; uniform vec3 uGlowAt[8]; uniform vec3 uGlow[8];
const vec3 WARM = vec3(1.0, 0.95, 0.88);

// Light from the glowing things (no shadows: a lamp also reaches behind other things).
vec3 glowlight(vec3 world, vec3 normal) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < uGlows; i++) {
    vec3 way = uGlowAt[i] - world;
    float far = dot(way, way);
    sum += uGlow[i] * max(dot(normal, way), 0.0) / sqrt(far + 1e-4) / (far + 0.02) * 5.0;
  }
  return sum;
}

// Share of the sun that arrives: a turning disk of samples in the shadow map.
float sunlight(vec3 world, vec3 normal) {
  vec4 clip = uSunView * vec4(world + normal * 0.02, 1.0);
  vec3 at = clip.xyz * 0.5 + 0.5;
  if (any(greaterThan(abs(at - 0.5), vec3(0.5)))) return 1.0;
  float turn = uTurn + 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))), sum = 0.0;
  for (int i = 0; i < 8; i++) {
    float angle = float(i) * 2.39996 + turn, reach = sqrt((float(i) + 0.5) / 8.0) * uSpread;
    sum += texture(uShadow, vec3(at.xy + vec2(cos(angle), sin(angle)) * reach, at.z - uBias));
  }
  return sum / 8.0;
}
// What a ray that leaves the scene sees: ground, sky and one large soft lamp.
vec3 surroundings(vec3 ray, float rough) {
  float edge = mix(0.03, 0.6, rough);
  vec3 sky = mix(uSky, uSky * 0.62, smoothstep(0.0, 1.0, ray.y));
  float lamp = smoothstep(0.80 - edge * 0.5, 0.86 + edge * 0.3, dot(ray, normalize(uSun + vec3(0.35, 0.15, -0.1))));
  return mix(uGround * 0.55, sky, smoothstep(-edge, edge, ray.y)) + lamp * mix(2.4, 0.5, rough);
}
vec3 finish(vec3 light) {
  vec3 c = light * 0.82;
  c = clamp(c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  return pow(c, vec3(1.0 / 2.2));
}
`;

export const THING_FRAGMENT = `${HEAD}${FIELD}${MARCH}${LIGHT}
uniform float uPixel;    // width of one pixel at distance 1
uniform vec3 uEyeWorld;
layout(location = 0) out vec4 outColor;

// Same walk over the solids as field(), for the material: [0] color + rough, [1] metal + glow.
void materialAt(vec3 p, out vec4 paint, out vec2 kind) {
  float d = 1e9, held = 1e9; vec4 heldPaint = vec4(0.5); vec2 heldKind = vec2(0.0);
  paint = heldPaint; kind = heldKind;
  for (int i = 0; i < vRange.y; i++) {
    int row = (vRange.x + i) * 8;
    vec4 head = cell(row), own = cell(row + 4); vec2 ownKind = cell(row + 5).xy;
    int code = int(head.x), op = (code >> 4) & 7;
    float k = head.y, s;
#ifdef GROUPS
    if (op == 4) { held = d; heldPaint = paint; heldKind = kind; d = 1e9; continue; }
    if (op == 5) { s = d; d = held; own = paint; ownKind = kind; paint = heldPaint; kind = heldKind; }
    else
#endif
    {
      vec3 at = cell(row + 2).xyz, q = p;
      if ((code & 128) != 0) q.x = abs(q.x);
      if (code >= 256) q = toFirst(row, q, code >= 512 ? 1.0 : 0.0);
      q -= at;
      if ((op == 0 || op == 3) && length(q) - head.z > (op == 3 ? 0.0 : d + k)) continue;
      s = solidDistance(row, code & 15, q);
      if (op == 3) { if (s < 0.0) { paint = own; kind = ownKind; } continue; }
      if (op != 0) { d = max(d, op == 1 ? -s : s); continue; } // a cut shows the material behind it
    }
    float h = k > 0.0 ? max(k - abs(d - s), 0.0) / k : 0.0, soft = h * h * 0.5;
    float share = k > 0.0 ? (s < d ? 1.0 - soft : soft) : (s < d + near_enough * 0.5 ? 1.0 : 0.0); // on a shared face the later one shows
    paint = mix(paint, own, share); kind = mix(kind, ownKind, share);
    d = min(d, s) - soft * k * 0.5;
  }
}
vec3 normalAt(vec3 p, float e) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) { // a loop, not four calls: drivers copy every call into place, and compiling took seconds
    vec3 way = vec3(((i + 3) >> 1) & 1, (i >> 1) & 1, i & 1) * 2.0 - 1.0;
    sum += way * field(p + way * e, vRange);
  }
  return normalize(sum);
}
void main() {
  vec3 ray = normalize(vLocal - vEye);
  float t = march(vEye, ray, 0.0002, uPixel * 0.5, 72);
  if (t < 0.0) discard;
  vec3 p = vEye + ray * t;
  vec3 normal = normalAt(p, max(uPixel * t, 0.0006));
  vec4 paint; vec2 kind;
  materialAt(p, paint, kind);
  float size = max(vHalf.x, max(vHalf.y, vHalf.z)), open = 0.0;
  for (int i = 1; i <= 3; i++) { float reach = size * 0.09 * float(i); open += (reach - field(p + normal * reach, vRange)) / float(i * i) / reach; }
  vec3 world = toWorld(p), n = turn(vRotation, normal), view = normalize(uEyeWorld - world);
  writeDepth(world);
  float ground = clamp(world.y * 1.6 + 0.35, 0.0, 1.0);
  float ambient = clamp(1.0 - open * 0.75, 0.0, 1.0) * mix(1.0, ground, clamp(0.5 - n.y * 0.5, 0.0, 1.0));
  float rough = max(paint.w, 0.06), facing = max(dot(n, view), 0.001), sun = max(dot(n, uSun), 0.0);
  vec3 halfway = normalize(view + uSun), base = mix(vec3(0.04), paint.rgb, kind.x);
  vec3 fresnel = base + (max(vec3(1.0 - rough), base) - base) * pow(1.0 - facing, 5.0);
  float a2 = pow(rough, 4.0), nh = max(dot(n, halfway), 0.0), spread = nh * nh * (a2 - 1.0) + 1.0, r1 = (rough + 1.0) * (rough + 1.0) / 8.0;
  float shine = a2 / (3.1416 * spread * spread) / (4.0 * (facing * (1.0 - r1) + r1) * (sun * (1.0 - r1) + r1));
  float arrives = sun > 0.0 ? sunlight(world, n) : 0.0;
  vec3 above = mix(uGround * 0.5, uFill, n.y * 0.5 + 0.5);
  vec3 light = paint.rgb * (1.0 - kind.x) * (above * ambient * 0.85 + WARM * uStrength * sun * arrives * 0.75 + glowlight(world, n) * ambient)
    + (base * shine) * WARM * uStrength * sun * arrives + surroundings(reflect(-view, n), rough) * fresnel * ambient * (1.0 - rough * 0.45)
    + paint.rgb * kind.y;
  outColor = vec4(finish(light), 1.0);
}`;

export const FULL_VERTEX = `${HEAD}
out vec2 vScreen;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vScreen = p * 2.0 - 1.0; gl_Position = vec4(vScreen, 1.0, 1.0); }`;

/** Ground and backdrop, drawn once for the whole picture. */
export const BACKDROP_FRAGMENT = `${HEAD}${LIGHT}
in vec2 vScreen;
uniform vec3 uEyeWorld; uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uForward; uniform vec2 uJitter; uniform mat4 uView;
layout(location = 0) out vec4 outColor;
void main() {
  vec2 at = vScreen - uJitter;
  vec3 ray = normalize(uForward + uRight * at.x + uUp * at.y);
  vec3 sky = mix(uSky, uSky * 0.62, smoothstep(0.0, 1.0, max(ray.y, 0.0))) * 0.95;
  gl_FragDepth = 1.0;
  if (ray.y < -1e-4) {
    float t = uEyeWorld.y / -ray.y;
    vec3 world = uEyeWorld + ray * t;
    float lit = sunlight(world, vec3(0.0, 1.0, 0.0));
    vec3 floorLight = uGround * (uFill * 0.62 * mix(0.72, 1.0, lit) + WARM * uStrength * uSun.y * 0.30 * lit + glowlight(world, vec3(0.0, 1.0, 0.0)));
    sky = mix(floorLight, sky, smoothstep(14.0, 60.0, length(world.xz)));
    vec4 clip = uView * vec4(world, 1.0);
    gl_FragDepth = clamp(clip.z / clip.w * 0.5 + 0.5, 0.0, 1.0);
  }
  outColor = vec4(finish(sky), 1.0);
}`;

/** Copies a picture; with uSmooth = 1 it also softens stair steps (used for single frames only). */
export const COPY_FRAGMENT = `${HEAD}
in vec2 vScreen;
uniform sampler2D uPicture; uniform vec2 uStep; uniform float uSmooth;
layout(location = 0) out vec4 outColor;
float bright(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec2 at = vScreen * 0.5 + 0.5;
  vec3 middle = texture(uPicture, at).rgb;
  outColor = vec4(middle, 1.0);
  if (uSmooth < 0.5) return;
  float nw = bright(texture(uPicture, at + vec2(-1.0, 1.0) * uStep).rgb), ne = bright(texture(uPicture, at + uStep).rgb);
  float sw = bright(texture(uPicture, at - uStep).rgb), se = bright(texture(uPicture, at + vec2(1.0, -1.0) * uStep).rgb), m = bright(middle);
  float low = min(m, min(min(nw, ne), min(sw, se))), high = max(m, max(max(nw, ne), max(sw, se)));
  if (high - low < max(0.04, high * 0.1)) return;
  vec2 along = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
  float shrink = 1.0 / (min(abs(along.x), abs(along.y)) + max((nw + ne + sw + se) * 0.03, 0.008));
  along = clamp(along * shrink, -8.0, 8.0) * uStep;
  vec3 near = 0.5 * (texture(uPicture, at - along / 6.0).rgb + texture(uPicture, at + along / 6.0).rgb);
  vec3 wide = near * 0.5 + 0.25 * (texture(uPicture, at - along * 0.5).rgb + texture(uPicture, at + along * 0.5).rgb);
  float w = bright(wide);
  outColor = vec4(w < low || w > high ? near : wide, 1.0);
}`;
