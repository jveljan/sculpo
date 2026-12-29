// What an agent reads to place things and let them act.
export const MOTION_GUIDE = `"motion": {"things": [...], "moves": [...], "length": seconds (optional), "gravity": "earth"|"moon"|"none"}
Things: {"id", "part", "turn": [x,y,z], "scale"}. Right is +x, up is +y, front is +z. Things are listed before those that refer to them.
- Place in words; sizes are known: {"near": "table", "side": "right"|"left"|"front"|"behind"|"top", "gap": "touching"|"close"|"apart"|"far"}. "at": [x,y,z] is for the first thing, or a small shift after the words.
- Size in words: {"tall": 0.5, "as": "table"} is half as tall as the table; "tall" alone is a height.
- What sits, is held or hangs: {"on": "car", "spot": "seat"}. It then moves along. Without a part a thing is an invisible handle.
- "rolls": true turns a wheel or ball (axle along x) by itself as it goes.
- Many: {"repeat": "ring", "count": 6, "around": "y", "of": {thing}} or {"repeat": "line", "count": 5, "step": [1,0,0], "of": {thing}}; the ids become "name 1", "name 2".
- "body": "solid"|"light"|"heavy"|"fixed" gives a thing to physics: it falls, bounces ("bounce": 0..1), slides ("grip": 0..2), stacks, and is knocked over. "fixed" stands still. Things without a body are passed through. What you push or attract gets a body by itself.
Moves: {"who": id or list, "do": verb, "for": seconds (often better left out)}. The moves of one thing follow each other. "when" starts one earlier or later: a second, or what happens: "lemon.arrives", "ball.hits", "ball.hits + 0.5". "stagger": seconds between the things of a list.
- Go: moveTo {to}, moveNear {target, gap, attraction: 0..1}, moveAway {target, gap}, follow {target, gap}, circle {target, turns, gap}, along {path: [[x,y,z], ...]}, hop {height, times, to or target}, throw {to or target, height, turns}. They look where they go, unless "face": false.
- Act in place: turnTo {turn or target}, spin {around, turns or speed}, swing {around, degrees, every}, bob {height, every}, shake {amount}, grow {to}, squash {amount}, drop {bounce}, topple {from}. Spin, swing, bob and follow go on for ever without "for".
- Physics: push {target or way, speed: "slow"|"normal"|"fast" or a number, up}, attract {target, strength}: the target is drawn to who.
What happens, for "when" and for the film: starts, arrives, lands, ends; with a body also hits, falls, rests. A second time is "ball.hits 2".`;
