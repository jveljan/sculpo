export function resized(part: unknown[], { scale, lift }: {
    scale?: number;
    lift?: number;
}): Fields[];
export type Fields = import("../base/read.js").Fields;
