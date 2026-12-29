// The GLSL of the triangle renderer: corners are placed by the GPU, and the light is the same as in the ray renderer.
import { HEAD, LIGHT, TURN } from './light.js';

const PLACE = `
layout(location = 0) in vec3 aCorner;
layout(location = 4) in vec3 aPlace; layout(location = 5) in vec4 aRotation; layout(location = 6) in vec3 aScale;
uniform mat4 uView;
`;

export const MESH_VERTEX = `${HEAD}${TURN}${PLACE}
layout(location = 1) in vec3 aNormal; layout(location = 2) in vec3 aColor; layout(location = 3) in vec4 aKind; // rough, metal, glow, openness
uniform vec2 uJitter;
out vec3 vWorld; out vec3 vNormal; out vec3 vColor; out vec4 vKind;
void main() {
  vWorld = aPlace + turn(aRotation, aCorner * aScale);
  vNormal = turn(aRotation, aNormal / aScale);
  vColor = aColor; vKind = aKind;
  gl_Position = uView * vec4(vWorld, 1.0);
  gl_Position.xy += uJitter * gl_Position.w;
}`;

export const MESH_FRAGMENT = `${HEAD}${LIGHT}
in vec3 vWorld; in vec3 vNormal; in vec3 vColor; in vec4 vKind;
layout(location = 0) out vec4 outColor;
void main() { outColor = vec4(shade(vWorld, normalize(vNormal), vColor, vKind.x, vKind.y, vKind.z, vKind.w), length(vWorld - uEyeWorld)); }`;

export const MESH_SHADOW_VERTEX = `${HEAD}${TURN}${PLACE}
void main() { gl_Position = uView * vec4(aPlace + turn(aRotation, aCorner * aScale), 1.0); }`;

export const MESH_SHADOW_FRAGMENT = `${HEAD}
void main() {}`;
