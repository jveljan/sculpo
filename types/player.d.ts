/**
 * @param {HTMLCanvasElement} canvas
 * @param {{wheel?: boolean, playing?: boolean}} [options] wheel = zoom with the wheel; both are on unless set to false
 * @returns {Player}
 */
export function createPlayer(canvas: HTMLCanvasElement, { wheel, playing }?: {
    wheel?: boolean;
    playing?: boolean;
}): Player;
export type Scene = import("./scene.js").Scene;
export type Renderer = import("./renderer.js").Renderer;
/**
 * share = drawn pixels per side, of the canvas
 */
export type Report = {
    fps: number;
    share: number;
    loadMs: number;
    second: number;
    playing: boolean;
};
export type Player = {
    show: (scene: Scene) => void;
    play: () => void;
    pause: () => void;
    seek: (second: number) => void;
    report: () => Report;
    measure: (frames: number) => number;
    dispose: () => void;
};
/**
 * share = see Report; pace = milliseconds per frame; late = share of frames the GPU did not finish in time; settled = frames since the last change
 */
export type Speed = {
    share: number;
    pace: number;
    late: number;
    settled: number;
};
export type Play = {
    canvas: HTMLCanvasElement;
    renderer: Renderer;
    look: import("./view.js").Look;
    speed: Speed;
    scene: Scene | null;
    second: number;
    playing: boolean;
    visible: boolean;
    last: number;
    loadMs: number;
    next: number;
};
