import { childrenOf, isBranch, print, type Path } from "./nodes";
import type { ArrayNode, JsonNode } from "./parse";

export interface Table {
    columns: string[];
    rows: Map<string, string>[];
}

export interface TableChoice {
    path: Path;
    node: ArrayNode;
}

// Every list that would make a sensible table, biggest first.
export function findTables(root: JsonNode): TableChoice[] {
    const found: TableChoice[] = [];
    const visit = (node: JsonNode, path: Path) => {
        if (node.type === "array" && node.items.length) {
            found.push({ path, node });
            // lists inside the rows of this one are repeated per row, so they are not offered
            if (node.items.some((item) => item.type === "object")) return;
        }
        for (const child of childrenOf(node)) visit(child.node, [...path, child.key]);
    };
    visit(root, []);
    const score = ({ node }: TableChoice) => (node.items.some((item) => item.type === "object") ? 1e9 : 0) + node.items.length;
    return found.sort((a, b) => score(b) - score(a));
}

const cell = (node: JsonNode): string => {
    if (node.type === "string") return node.value;
    if (node.type === "null") return "";
    if (node.type === "array" && node.items.every((item) => !isBranch(item))) return node.items.map(cell).join("; ");
    return print(node, { indent: "" });
};

// { user: { city: "Pala" } } becomes a column called user.city
export function toTable(list: ArrayNode): Table {
    const columns = new Set<string>();
    const rows = list.items.map((item) => {
        const row = new Map<string, string>();
        const add = (name: string, node: JsonNode) => {
            if (node.type === "object" && node.entries.length) {
                for (const { key, value } of node.entries) add(name ? `${name}.${key}` : key, value);
                return;
            }
            const column = name || "value";
            columns.add(column);
            row.set(column, cell(node));
        };
        if (item.type === "array") item.items.forEach((one, index) => add(String(index + 1), one));
        else add("", item);
        return row;
    });
    return { columns: [...columns], rows };
}

export interface CsvOptions {
    separator: "," | ";" | "\t";
    header: boolean;
    excel: boolean;
}

export function toCsv({ columns, rows }: Table, { separator, header, excel }: CsvOptions): string {
    const write = (text: string) => {
        // Excel runs a cell that starts like a formula, so those get an apostrophe in front.
        // Numbers and phone numbers, such as -5 and +91 90000 00001, are left alone.
        const safe = excel && /^[=+\-@\t\r]/.test(text) && !/^[+-][\d\s.,()-]+(?:e[+-]?\d+)?$/i.test(text) ? "'" + text : text;
        return /["\r\n]/.test(safe) || safe.includes(separator) || /^\s|\s$/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
    };
    const lines = rows.map((row) => columns.map((column) => write(row.get(column) ?? "")).join(separator));
    if (header) lines.unshift(columns.map(write).join(separator));
    // the mark at the start tells Excel the file is UTF-8, so Malayalam and other scripts open correctly
    return (excel ? "\uFEFF" : "") + lines.join("\r\n") + "\r\n";
}
