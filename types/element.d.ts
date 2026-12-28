export class SculpoScene extends HTMLElement {
    static observedAttributes: string[];
    /** @type {string[]} mistakes in the last scene that was set */
    errors: string[];
    /** @type {import('./player.js').Player | null} */
    player: import("./player.js").Player | null;
    /** @returns {void} */
    connectedCallback(): void;
    /** @param {unknown} raw */
    set scene(raw: unknown);
    /** @returns {void} */
    disconnectedCallback(): void;
    /** @returns {void} */
    attributeChangedCallback(): void;
    /**
     * Words in place of the picture.
     * @param {string} words
     * @returns {void}
     */
    say(words: string): void;
    #private;
}
