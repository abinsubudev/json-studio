import type { Entry, JsonNode } from "./parse";

export type Path = (string | number)[];
export type Kind = JsonNode["type"];

export const isBranch = (node: JsonNode) => node.type === "object" || node.type === "array";
export const sizeOf = (node: JsonNode) => (node.type === "object" ? node.entries.length : node.type === "array" ? node.items.length : 0);

export interface Child {
    key: string | number;
    node: JsonNode;
    from: number; // where the child starts in the text, with its key
}

export function childrenOf(node: JsonNode): Child[] {
    if (node.type === "object") return node.entries.map(({ key, keyStart, value }) => ({ key, node: value, from: keyStart }));
    if (node.type === "array") return node.items.map((item, index) => ({ key: index, node: item, from: item.start }));
    return [];
}

// The exact number is kept, so 1.50 stays 1.50 and long ids keep every digit.
export function print(node: JsonNode, { indent = "  ", sort = false } = {}): string {
    const line = indent ? "\n" : "";
    const colon = indent ? ": " : ":";
    const write = (one: JsonNode, margin: string): string => {
        switch (one.type) {
            case "string": return JSON.stringify(one.value);
            case "number": return one.raw;
            case "boolean": return String(one.value);
            case "null": return "null";
        }
        const inside = margin + indent;
        const isObject = one.type === "object";
        const parts = isObject
            ? order(one.entries, sort).map(({ key, value }) => JSON.stringify(key) + colon + write(value, inside))
            : one.items.map((item) => write(item, inside));
        const [open, close] = isObject ? "{}" : "[]";
        return parts.length ? open + line + parts.map((part) => (indent ? inside : "") + part).join("," + line) + line + (indent ? margin : "") + close : `${open}${close}`;
    };
    return write(node, "");
}

const order = (entries: Entry[], sort: boolean) => (sort ? [...entries].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)) : entries);

// ["users", 0, "first name"] -> users[0]["first name"]
export function pathText(path: Path): string {
    return path.map((step, index) => {
        if (typeof step === "number") return `[${step}]`;
        if (/^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(step)) return (index ? "." : "") + step;
        return `[${JSON.stringify(step)}]`;
    }).join("");
}

export const idOf = (path: Path) => JSON.stringify(path);

export function nodeAt(root: JsonNode, path: Path): JsonNode | null {
    let node: JsonNode | undefined = root;
    for (const step of path) {
        if (node?.type === "array" && typeof step === "number") node = node.items[step];
        else if (node?.type === "object") node = node.entries.findLast((entry) => entry.key === step)?.value;
        else return null;
        if (!node) return null;
    }
    return node;
}

// Which piece of text to cut so that the commas around it still work.
export function cutRange(root: JsonNode, path: Path): { from: number; to: number } | null {
    const parent = nodeAt(root, path.slice(0, -1));
    if (!parent || !path.length) return null;
    const children = childrenOf(parent);
    const index = children.findLastIndex((child) => child.key === path.at(-1));
    const child = children[index];
    if (!child) return null;
    const next = children[index + 1];
    const before = children[index - 1];
    if (next) return { from: child.from, to: next.from };
    return { from: before ? before.node.end : child.from, to: child.node.end };
}

export interface Facts {
    keys: number;
    depth: number;
    values: number;
    kinds: Record<Kind, number>;
}

export function factsOf(root: JsonNode): Facts {
    const facts = { keys: 0, depth: 0, values: 0, kinds: { string: 0, number: 0, boolean: 0, null: 0, object: 0, array: 0 } };
    const visit = (node: JsonNode, depth: number) => {
        facts.depth = Math.max(facts.depth, depth);
        if (depth) facts.kinds[node.type]++;
        if (node.type === "object") facts.keys += node.entries.length;
        if (!isBranch(node)) facts.values++;
        for (const child of childrenOf(node)) visit(child.node, depth + 1);
    };
    visit(root, 0);
    return facts;
}

// A glimpse of what is inside, so a closed row still tells you which one it is.
export function preview(node: JsonNode): string {
    const say = (one: JsonNode) => (one.type === "string" ? one.value : one.type === "number" ? one.raw : one.type === "boolean" ? String(one.value) : "null");
    const parts: string[] = [];
    if (node.type === "object") for (const { key, value } of node.entries.slice(0, 6)) { if (!isBranch(value) && parts.length < 3) parts.push(`${key}: ${say(value).slice(0, 40)}`); }
    if (node.type === "array") for (const item of node.items.slice(0, 3)) { if (!isBranch(item)) parts.push(say(item).slice(0, 40)); }
    return parts.join(", ");
}

// What a value probably means, shown beside it in the tree.
export function describe(node: JsonNode, now = Date.now()): { kind: "date" | "link" | "color"; text: string } | null {
    if (node.type === "string") {
        if (/^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(node.value)) return { kind: "color", text: node.value };
        if (/^https?:\/\/\S+$/i.test(node.value)) return { kind: "link", text: node.value };
        if (/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(node.value)) return date(new Date(node.value), now);
    }
    // seconds or milliseconds since 1970, between 2001 and 2100
    if (node.type === "number" && /^\d{10}(?:\d{3})?$/.test(node.raw)) {
        const time = Number(node.raw) * (node.raw.length === 10 ? 1000 : 1);
        if (time < 4102444800000) return date(new Date(time), now, true);
    }
    return null;
}

function date(when: Date, now: number, full = false): { kind: "date"; text: string } | null {
    const gap = when.getTime() - now;
    if (Number.isNaN(gap)) return null;
    const steps: [Intl.RelativeTimeFormatUnit, number][] = [["year", 31557600000], ["month", 2629800000], ["day", 86400000], ["hour", 3600000], ["minute", 60000]];
    const [unit, size] = steps.find(([, length]) => Math.abs(gap) >= length) ?? ["minute", 60000];
    const away = new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(Math.round(gap / size), unit);
    return { kind: "date", text: full ? `${when.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}, ${away}` : away };
}
