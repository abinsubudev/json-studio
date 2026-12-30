import { childrenOf, isBranch, type Path } from "./nodes";
import type { ArrayNode, JsonNode } from "./parse";

export type Change = "same" | "added" | "removed" | "changed" | "inside";

export interface DiffNode {
    change: Change; // "inside" means the difference is further down
    key: string | number | null;
    name: string; // what a list item is known by, such as "id 1042"
    path: Path;
    before: JsonNode | null;
    after: JsonNode | null;
    children: DiffNode[];
}

export interface DiffTotals {
    added: number;
    removed: number;
    changed: number;
}

const ID_KEYS = ["id", "_id", "uuid", "key", "code", "sku", "slug", "email", "name"];

function sameValue(a: JsonNode, b: JsonNode): boolean {
    if (a.type === "string" && b.type === "string") return a.value === b.value;
    if (a.type === "boolean" && b.type === "boolean") return a.value === b.value;
    // 1 and 1.0 are the same number, but two long ids that JavaScript would round together are not
    if (a.type === "number" && b.type === "number") return a.raw === b.raw || (Number(a.raw) === Number(b.raw) && !/^-?\d{16,}$/.test(a.raw));
    return a.type === "null" && b.type === "null";
}

const label = (node: JsonNode | undefined) => (node?.type === "string" ? "s" + node.value : node?.type === "number" ? "n" + node.raw : null);

// Finds a key that names every item once in both lists, such as id.
export function idKeyFor(a: ArrayNode, b: ArrayNode): string | null {
    if (!a.items.length || !b.items.length) return null;
    return ID_KEYS.find((key) => [a, b].every((list) => {
        const seen = new Set<string>();
        return list.items.every((item) => {
            const name = item.type === "object" ? label(item.entries.findLast((entry) => entry.key === key)?.value) : null;
            if (name === null || seen.has(name)) return false;
            seen.add(name);
            return true;
        });
    })) ?? null;
}

export function diff(before: JsonNode, after: JsonNode, { matchById = true } = {}): DiffNode {
    const whole = (change: Change, key: DiffNode["key"], path: Path, a: JsonNode | null, b: JsonNode | null): DiffNode => ({ change, key, name: "", path, before: a, after: b, children: [] });

    const pair = (a: JsonNode, b: JsonNode, key: DiffNode["key"], path: Path): DiffNode => {
        if (a.type !== b.type || !isBranch(a)) return whole(a.type === b.type && sameValue(a, b) ? "same" : "changed", key, path, a, b);

        const idKey = matchById && a.type === "array" && b.type === "array" ? idKeyFor(a, b) : null;
        const names = (node: JsonNode) => new Map(childrenOf(node).map((child) => [
            idKey && child.node.type === "object" ? label(child.node.entries.findLast((entry) => entry.key === idKey)?.value)! : String(child.key),
            child,
        ]));
        const olds = names(a);
        const news = names(b);
        const children: DiffNode[] = [];
        const named = (child: DiffNode, id: string): DiffNode => (idKey ? { ...child, name: `${idKey} ${id.slice(1)}` } : child);
        for (const [name, child] of olds) {
            const match = news.get(name);
            children.push(named(match
                ? pair(child.node, match.node, match.key, [...path, match.key])
                : whole("removed", child.key, [...path, child.key], child.node, null), name));
        }
        // new items go in after the one they follow in the new version
        let at = 0;
        for (const [name, child] of news) {
            if (olds.has(name)) at = children.findIndex((one) => one.after === child.node) + 1;
            else children.splice(at++, 0, named(whole("added", child.key, [...path, child.key], null, child.node), name));
        }
        return { change: children.every((child) => child.change === "same") ? "same" : "inside", key, name: "", path, before: a, after: b, children };
    };
    return pair(before, after, null, []);
}

export function totalsOf(node: DiffNode, totals: DiffTotals = { added: 0, removed: 0, changed: 0 }): DiffTotals {
    if (node.change === "added" || node.change === "removed" || node.change === "changed") totals[node.change]++;
    for (const child of node.children) totalsOf(child, totals);
    return totals;
}

export interface DiffRow {
    node: DiffNode;
    depth: number;
}

// Unchanged parts are left out unless they are asked for.
export function diffRows(root: DiffNode, showSame: boolean): DiffRow[] {
    const rows: DiffRow[] = [];
    const visit = (node: DiffNode, depth: number) => {
        if (node.change === "same" && !showSame && depth > 0) return;
        rows.push({ node, depth });
        for (const child of node.children) visit(child, depth + 1);
    };
    visit(root, 0);
    return rows;
}
