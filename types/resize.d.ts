export function resized(part: unknown[], { scale, lift }: {
    scale?: number;
    lift?: number;
}): Fields[];
export type Fields = import("./read.js").Fields;
