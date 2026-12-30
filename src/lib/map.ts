import { idOf, isBranch, type Path } from "./nodes";
import type { JsonNode } from "./parse";

// The map draws a file as boxes inside boxes. Every value gets about the same area,
// so a big box is a part of the file that holds a lot.
export interface Tile {
    id: string;
    kind: "box" | "leaf" | "more";
    path: Path;
    key: string | number | null;
    node: JsonNode;
    from: number;
    depth: number;
    x: number;
    y: number;
    width: number;
    height: number;
    hidden: number; // how many items a "more" tile stands for
}

interface Rect { x: number; y: number; width: number; height: number }

const MOST = 60; // children drawn in one box
const HEAD = 30;
const GAP = 4;
const WIDER = 1.7; // words need tiles that are wider than they are tall

// big enough to draw what is inside
export const hasRoom = ({ width, height }: { width: number; height: number }) => width >= 84 && height >= 64;

const weights = new WeakMap<JsonNode, number>();
export function weightOf(node: JsonNode): number {
    if (!isBranch(node)) return 1;
    const known = weights.get(node);
    if (known) return known;
    let sum = 0;
    if (node.type === "object") for (const entry of node.entries) sum += weightOf(entry.value);
    else if (node.type === "array") for (const item of node.items) sum += weightOf(item);
    sum = Math.max(1, sum);
    weights.set(node, sum);
    return sum;
}

// Fills a rectangle in reading order, starting a new strip when the tiles would get too thin.
export function fill(sizes: number[], area: Rect): Rect[] {
    const out: Rect[] = [];
    let left = { x: 0, y: 0, width: area.width / WIDER, height: area.height };
    let total = sizes.reduce((sum, size) => sum + size, 0);
    let start = 0;
    while (start < sizes.length) {
        const side = Math.min(left.width, left.height);
        const scale = (left.width * left.height) / total;
        let end = start;
        let sum = 0;
        let worst = Infinity;
        let least = Infinity;
        let most = 0;
        while (end < sizes.length) {
            const size = sizes[end]! * scale;
            const nextSum = sum + size;
            const nextLeast = Math.min(least, size);
            const nextMost = Math.max(most, size);
            const next = Math.max((side * side * nextMost) / (nextSum * nextSum), (nextSum * nextSum) / (side * side * nextLeast));
            if (next > worst) break;
            [sum, least, most, worst] = [nextSum, nextLeast, nextMost, next];
            end++;
        }
        const thick = sum / side;
        const upright = left.width >= left.height;
        let along = 0;
        for (let index = start; index < end; index++) {
            const long = (sizes[index]! * scale) / thick;
            out.push(upright ? { x: left.x, y: left.y + along, width: thick, height: long } : { x: left.x + along, y: left.y, width: long, height: thick });
            along += long;
            total -= sizes[index]!;
        }
        left = upright
            ? { x: left.x + thick, y: left.y, width: left.width - thick, height: left.height }
            : { x: left.x, y: left.y + thick, width: left.width, height: left.height - thick };
        start = end;
    }
    return out.map((rect) => ({ x: area.x + rect.x * WIDER, y: area.y + rect.y, width: rect.width * WIDER, height: rect.height }));
}

interface Piece { key: string | number; node: JsonNode; from: number }

// Only the pieces that get drawn are read, so a list of 30,000 costs the same as a list of 60.
function piecesOf(node: JsonNode, start: number): Piece[] {
    if (node.type === "object") return node.entries.slice(start, start + MOST).map(({ key, keyStart, value }) => ({ key, node: value, from: keyStart }));
    if (node.type === "array") return node.items.slice(start, start + MOST).map((item, index) => ({ key: start + index, node: item, from: item.start }));
    return [];
}

export function drawMap(root: JsonNode, base: Path, width: number, height: number, start = 0): Tile[] {
    const tiles: Tile[] = [];
    const inside = (node: JsonNode, path: Path, depth: number, area: Rect, first: number) => {
        const pieces = piecesOf(node, first);
        const count = node.type === "object" ? node.entries.length : node.type === "array" ? node.items.length : 0;
        const hidden = count - first - pieces.length;
        const sizes = pieces.map((piece) => weightOf(piece.node));
        if (hidden > 0) sizes.push(Math.max(1, (sizes.reduce((sum, size) => sum + size, 0) / sizes.length) * 2));
        fill(sizes, area).forEach((rect, index) => {
            const piece = pieces[index];
            const box = { x: rect.x + GAP / 2, y: rect.y + GAP / 2, width: Math.max(1, rect.width - GAP), height: Math.max(1, rect.height - GAP) };
            if (!piece) return void tiles.push({ id: idOf(path) + "more", kind: "more", path, key: null, node, from: node.start, depth, ...box, hidden });
            const childPath = [...path, piece.key];
            const roomy = isBranch(piece.node) && hasRoom(box);
            tiles.push({ id: idOf(childPath), kind: isBranch(piece.node) ? "box" : "leaf", path: childPath, key: piece.key, node: piece.node, from: piece.from, depth, ...box, hidden: 0 });
            if (roomy) inside(piece.node, childPath, depth + 1, { x: box.x + GAP, y: box.y + HEAD, width: box.width - GAP * 2, height: box.height - HEAD - GAP }, 0);
        });
    };
    if (width > 20 && height > 20) inside(root, base, 0, { x: 0, y: 0, width, height }, start);
    return tiles;
}
