// The GLSL that both renderers share: how light falls on a surface. What comes out is light, not yet a color for the screen;
// finish.js turns it into one. The programs are fixed: a scene is only data, so they compile once per page.

export const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

export const TURN = `
vec3 turn(vec4 q, vec3 v) { vec3 t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
vec3 turnBack(vec4 q, vec3 v) { vec3 t = 2.0 * cross(v, q.xyz); return v + q.w * t + cross(t, q.xyz); }
`;

export const LIGHT = `
uniform highp sampler2DShadow uShadow;
uniform mat4 uSunView;
uniform vec3 uSun;       // towards the sun
uniform vec3 uShine;     // its light: color times strength
uniform vec3 uSky; uniform vec3 uHorizon; uniform vec3 uFill; uniform vec3 uGround; // fill = the light of the sky, which at night is brighter than the sky looks
uniform float uSpread; uniform float uTurn; uniform float uBias;
uniform float uBands;    // steps of light, 0 = smooth
uniform float uHaze; uniform float uWide; // wide = how large the scene is
uniform vec3 uEyeWorld;
uniform int uGlows; uniform vec3 uGlowAt[12]; uniform vec3 uGlow[12];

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
  vec4 clip = uSunView * vec4(world + normal * uBias, 1.0);
  vec3 at = clip.xyz * 0.5 + 0.5;
  if (any(greaterThan(abs(at - 0.5), vec3(0.5)))) return 1.0;
  float turn = uTurn + 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))), sum = 0.0;
  for (int i = 0; i < 8; i++) {
    float angle = float(i) * 2.39996 + turn, reach = sqrt((float(i) + 0.5) / 8.0) * uSpread;
    sum += texture(uShadow, vec3(at.xy + vec2(cos(angle), sin(angle)) * reach, at.z - 0.0008));
  }
  return sum / 8.0;
}
vec3 skyAt(float up) { return mix(uHorizon, uSky, pow(clamp(up, 0.0, 1.0), 0.55)); }
// What a ray that leaves the scene sees: ground, sky and one large soft lamp.
vec3 surroundings(vec3 ray, float rough) {
  float edge = mix(0.03, 0.6, rough);
  float lamp = smoothstep(0.80 - edge * 0.5, 0.86 + edge * 0.3, dot(ray, normalize(uSun + vec3(0.35, 0.15, -0.1))));
  return mix(uGround * 0.55, skyAt(ray.y) * 0.9, smoothstep(-edge, edge, ray.y)) + lamp * mix(2.4, 0.5, rough) * uShine * 0.4;
}
vec3 hazy(vec3 light, vec3 world) {
  float far = length(world - uEyeWorld);
  return mix(light, uHorizon, uHaze * 0.85 * smoothstep(uWide * 1.5, uWide * 9.0, far));
}
float banded(float light) { return uBands < 0.5 ? light : (floor(light * uBands) + smoothstep(0.35, 0.65, fract(light * uBands))) / uBands; }

// All the light that a point of a surface sends to the eye.
vec3 shade(vec3 world, vec3 n, vec3 paint, float rough, float metal, float glow, float open) {
  vec3 view = normalize(uEyeWorld - world);
  float ground = clamp(world.y * 1.6 + 0.35, 0.0, 1.0);
  float ambient = open * mix(1.0, ground, clamp(0.5 - n.y * 0.5, 0.0, 1.0));
  rough = max(rough, 0.06);
  float facing = max(dot(n, view), 0.001), sun = max(dot(n, uSun), 0.0);
  float arrives = sun > 0.0 ? sunlight(world, n) : 0.0;
  vec3 halfway = normalize(view + uSun), base = mix(vec3(0.04), paint, metal);
  vec3 fresnel = base + (max(vec3(1.0 - rough), base) - base) * pow(1.0 - facing, 5.0);
  float a2 = pow(rough, 4.0), nh = max(dot(n, halfway), 0.0), spread = nh * nh * (a2 - 1.0) + 1.0, r1 = (rough + 1.0) * (rough + 1.0) / 8.0;
  float shine = min(a2 / (3.1416 * spread * spread) / (4.0 * (facing * (1.0 - r1) + r1) * (sun * (1.0 - r1) + r1)), 40.0);
  float lit = banded(sun * arrives), spot = sun * arrives;
  if (uBands > 0.5) { shine = smoothstep(0.4, 0.6, shine * (1.0 - rough)) * 1.2; ambient = mix(1.0, ambient, 0.6); }
  vec3 above = mix(uGround * 0.5, uFill, n.y * 0.5 + 0.5);
  float rim = pow(1.0 - facing, 3.0) * clamp(n.y * 0.6 + 0.5, 0.0, 1.0) * 0.22;
  vec3 light = paint * (1.0 - metal) * (above * ambient * 0.85 + uShine * lit * 0.75 + glowlight(world, n) * ambient)
    + base * shine * uShine * spot + surroundings(reflect(-view, n), rough) * fresnel * ambient * (1.0 - rough * 0.45)
    + (uHorizon * rim * ambient) * (0.3 + paint) + paint * glow;
  return hazy(light, world);
}
`;

export const FULL_VERTEX = `${HEAD}
out vec2 vScreen;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vScreen = p * 2.0 - 1.0; gl_Position = vec4(vScreen, 1.0, 1.0); }`;

/** Ground and sky, drawn once for the whole picture. Alpha is the distance to the eye; the filters use it to draw edges. */
export const BACKDROP_FRAGMENT = `${HEAD}${LIGHT}
in vec2 vScreen;
uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uForward; uniform vec2 uJitter; uniform mat4 uView;
layout(location = 0) out vec4 outColor;
void main() {
  vec2 at = vScreen - uJitter;
  vec3 ray = normalize(uForward + uRight * at.x + uUp * at.y);
  vec3 light = skyAt(ray.y);
  float far = 1000.0;
  gl_FragDepth = 1.0;
  if (ray.y < -1e-4) {
    float t = uEyeWorld.y / -ray.y;
    vec3 world = uEyeWorld + ray * t;
    float lit = sunlight(world, vec3(0.0, 1.0, 0.0));
    vec3 floorLight = uGround * (uFill * 0.62 * mix(0.72, 1.0, lit) + uShine * uSun.y * 0.32 * banded(lit) + glowlight(world, vec3(0.0, 1.0, 0.0)));
    light = mix(floorLight, uHorizon, smoothstep(uWide * 1.6, uWide * 8.0, length(world.xz)));
    vec4 clip = uView * vec4(world, 1.0);
    gl_FragDepth = clamp(clip.z / clip.w * 0.5 + 0.5, 0.0, 1.0);
  }
  outColor = vec4(light, far);
}`;
