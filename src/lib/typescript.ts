import type { JsonNode } from "./parse";

// Writes TypeScript types for a JSON file. Every item of a list is read,
// so a key that only some items have comes out as optional.
export function toTypeScript(root: JsonNode, rootName = "Root"): string {
    const blocks: string[] = [];
    const used = new Map<string, string>(); // name -> body

    const take = (wanted: string, body: string, write: (name: string) => string): string => {
        let name = wanted;
        for (let count = 2; used.has(name) && used.get(name) !== body; count++) name = wanted + count;
        if (!used.has(name)) {
            used.set(name, body);
            blocks.push(write(name));
        }
        return name;
    };

    const typeOf = (nodes: JsonNode[], name: string): string => {
        const types = new Set<string>();
        const objects = nodes.filter((node) => node.type === "object");
        const lists = nodes.filter((node) => node.type === "array");
        if (objects.length) {
            const keys = new Map<string, JsonNode[]>();
            for (const node of objects) {
                const own = new Map(node.entries.map((entry) => [entry.key, entry.value])); // the last of two same keys counts
                for (const [key, value] of own) {
                    const values = keys.get(key);
                    if (values) values.push(value);
                    else keys.set(key, [value]);
                }
            }
            const at = blocks.length;
            const lines = [...keys].map(([key, values]) => `    ${/^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(key) ? key : JSON.stringify(key)}${values.length < objects.length ? "?" : ""}: ${typeOf(values, typeName(key))};`);
            const body = lines.join("\n");
            const inner = blocks.splice(at); // the outer type is written before the ones it uses
            types.add(take(name, body, (final) => lines.length ? `export interface ${final} {\n${body}\n}` : `export type ${final} = Record<string, unknown>;`));
            blocks.push(...inner);
        }
        if (lists.length) {
            const items = lists.flatMap((node) => node.items);
            const inside = items.length ? typeOf(items, single(name)) : "unknown";
            types.add(inside.includes(" | ") ? `(${inside})[]` : `${inside}[]`);
        }
        for (const node of nodes) if (node.type !== "object" && node.type !== "array") types.add(node.type);
        return [...types].sort((a, b) => Number(a === "null") - Number(b === "null")).join(" | ");
    };

    const name = typeName(rootName);
    if (root.type === "object") typeOf([root], name);
    else {
        used.set(name, "");
        const type = typeOf([root], name);
        blocks.unshift(`export type ${name} = ${type};`);
    }
    return blocks.join("\n\n") + "\n";
}

// placed_at -> PlacedAt
export function typeName(key: string): string {
    const name = key.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((word) => word[0]!.toUpperCase() + word.slice(1)).join("");
    if (!name) return "Value";
    if (/^\p{N}/u.test(name)) return "Type" + name;
    return ["Array", "Boolean", "Date", "Error", "Function", "Map", "Number", "Object", "Record", "Set", "String", "Symbol"].includes(name) ? name + "Data" : name;
}

// Orders -> Order, Categories -> Category
function single(name: string): string {
    if (/[^aeiou]ies$/.test(name)) return name.slice(0, -3) + "y";
    if (/(?:ss|sh|ch|x)es$/.test(name)) return name.slice(0, -2);
    if (/[^su]s$/.test(name) && name.length > 3) return name.slice(0, -1);
    return name + "Item";
}
