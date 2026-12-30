import { childrenOf, idOf, isBranch, type Kind, type Path } from "./nodes";
import type { JsonNode } from "./parse";

export interface Filter {
    text: string;
    where: "both" | "keys" | "values";
    kinds: Kind[]; // empty means every kind
}

export interface Found {
    matches: Set<string>;
    parents: Set<string>; // everything that has a match somewhere inside it
}

export const isFiltering = (filter: Filter) => filter.text.trim() !== "" || filter.kinds.length > 0;

const plain = (node: JsonNode) => (node.type === "string" ? node.value : node.type === "number" ? node.raw : node.type === "boolean" ? String(node.value) : node.type === "null" ? "null" : "");

export function search(root: JsonNode, filter: Filter): Found {
    const wanted = filter.text.trim().toLowerCase();
    const matches = new Set<string>();
    const parents = new Set<string>();

    const visit = (node: JsonNode, key: string | number | null, path: Path): boolean => {
        const kindFits = !filter.kinds.length || filter.kinds.includes(node.type);
        const inKey = filter.where !== "values" && typeof key === "string" && key.toLowerCase().includes(wanted);
        const inValue = filter.where !== "keys" && !isBranch(node) && plain(node).toLowerCase().includes(wanted);
        const hit = kindFits && (wanted === "" ? path.length > 0 : inKey || inValue);
        let inside = false;
        for (const child of childrenOf(node)) inside = visit(child.node, child.key, [...path, child.key]) || inside;
        if (hit) matches.add(idOf(path));
        if (inside) parents.add(idOf(path));
        return hit || inside;
    };
    visit(root, null, []);
    return { matches, parents };
}

export interface Row {
    id: string;
    path: Path;
    key: string | number | null;
    node: JsonNode;
    from: number;
    depth: number;
    open: boolean;
    match: boolean;
}

// The rows that are on show, top to bottom. `flipped` holds the ones a person opened or closed by hand.
export function rowsOf(root: JsonNode, flipped: ReadonlySet<string>, openTo: number, found: Found | null): Row[] {
    const rows: Row[] = [];
    const visit = (node: JsonNode, key: string | number | null, from: number, path: Path, inMatch: boolean) => {
        const id = idOf(path);
        const match = found?.matches.has(id) ?? false;
        const leads = found?.parents.has(id) ?? false;
        if (found && !match && !leads && !inMatch) return;
        const byDefault = found ? leads : path.length < openTo;
        const open = isBranch(node) && byDefault !== flipped.has(id);
        rows.push({ id, path, key, node, from, depth: path.length, open, match });
        if (open) for (const child of childrenOf(node)) visit(child.node, child.key, child.from, [...path, child.key], inMatch || match);
    };
    visit(root, null, root.start, [], false);
    return rows;
}
