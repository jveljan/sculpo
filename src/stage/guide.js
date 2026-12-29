// What an agent reads to set the camera and the light.

export const CAMERA_RULES = `"camera": {"look": [x,y,z], "orbit": 0 is the front and 90 is from the right, "tilt": degrees above the ground, "distance", "fov"}
- Better than "look" and "distance": "frame": "thing id", or a list of ids, or "all". The camera then finds both itself, and keeps those things and what rides on them in the picture wherever they go. A camera cue can "frame" too.`;

export const LIGHT_RULES = `"light": {"sky": "#rrggbb", "ground": "#rrggbb", "sun": {"orbit": -40, "tilt": 45, "strength": 2.6}}. For night: sky about #1b2a4a, ground about #1a2536, strength about 1.2; darker shows nothing.`;
