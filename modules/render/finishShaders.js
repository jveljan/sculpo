// The GLSL of the last steps: glow around bright things, the filter of the film, and soft edges.
import { HEAD } from './light.js';

/** Makes a small picture of the bright places, and softens it in one direction. */
export const GLOW_FRAGMENT = `${HEAD}
in vec2 vScreen;
uniform sampler2D uPicture; uniform vec2 uStep; uniform float uFirst;
layout(location = 0) out vec4 outColor;
vec3 bright(vec2 at) { vec3 c = min(texture(uPicture, at).rgb, vec3(12.0)); return uFirst > 0.5 ? c * smoothstep(1.0, 2.2, max(c.r, max(c.g, c.b))) : c; }
void main() {
  vec2 at = vScreen * 0.5 + 0.5;
  vec3 sum = bright(at) * 0.204;
  sum += (bright(at + uStep * 1.407) + bright(at - uStep * 1.407)) * 0.304;
  sum += (bright(at + uStep * 3.294) + bright(at - uStep * 3.294)) * 0.094;
  outColor = vec4(sum, 1.0);
}`;

/** From light to the colors of the screen. The tone curve comes after everything that adds light. */
export const FINISH_FRAGMENT = `${HEAD}
in vec2 vScreen;
uniform sampler2D uPicture; uniform sampler2D uGlowing; uniform vec2 uStep;
uniform float uExposure; uniform float uContrast; uniform float uSaturation; uniform float uWarmth; uniform float uVignette; uniform float uGrain; uniform float uGlowShare; uniform float uOutline; uniform float uFade; uniform float uSeed;
layout(location = 0) out vec4 outColor;
float edgeAt(vec2 at) { // where the distance jumps, or bends sharply
  float middle = texture(uPicture, at).a, most = 0.0;
  for (int i = 0; i < 4; i++) {
    float turn = float(i) * 0.7854; vec2 way = vec2(cos(turn), sin(turn)) * uStep * 1.3;
    float one = texture(uPicture, at + way).a, other = texture(uPicture, at - way).a;
    most = max(most, abs(one + other - 2.0 * middle) / min(middle, min(one, other)));
  }
  return smoothstep(0.012, 0.03, most);
}
void main() {
  vec2 at = vScreen * 0.5 + 0.5;
  vec3 c = texture(uPicture, at).rgb + texture(uGlowing, at).rgb * uGlowShare;
  c *= vec3(1.0 + uWarmth * 0.35, 1.0 + uWarmth * 0.05, 1.0 - uWarmth * 0.35) * uExposure * 0.82;
  if (uOutline > 0.0) c *= 1.0 - edgeAt(at) * uOutline * 0.92;
  c *= 1.0 - uVignette * smoothstep(0.35, 1.5, dot(vScreen, vScreen));
  c = clamp(c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  c = pow(c, vec3(1.0 / 2.2));
  c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, uSaturation);
  c = (c - 0.5) * uContrast + 0.5;
  c += (fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * (uGrain * 0.12 + 0.006); // a little noise hides steps in smooth skies
  outColor = vec4(clamp(c, 0.0, 1.0) * uFade, 1.0);
}`;

/** Copies a picture; with uSmooth = 1 it also softens stair steps. */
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
