import { childrenOf, isBranch, sizeOf } from "./nodes";
import type { JsonNode } from "./parse";

export function toYaml(root: JsonNode): string {
    if (!isBranch(root) || !sizeOf(root)) return plain(root) + "\n";
    const lines: string[] = [];
    const write = (node: JsonNode, margin: string, lead: string) => {
        childrenOf(node).forEach((child, index) => {
            const start = (index === 0 ? lead : margin) + (node.type === "array" ? "- " : words(String(child.key)) + ":");
            if (!isBranch(child.node) || !sizeOf(child.node)) lines.push(start + (node.type === "array" ? "" : " ") + plain(child.node));
            else if (node.type === "array") write(child.node, margin + "  ", start);
            else {
                lines.push(start);
                write(child.node, margin + "  ", margin + "  ");
            }
        });
    };
    write(root, "", "");
    return lines.join("\n") + "\n";
}

const plain = (node: JsonNode) => node.type === "string" ? words(node.value) : node.type === "number" ? node.raw : node.type === "boolean" ? String(node.value) : node.type === "null" ? "null" : node.type === "object" ? "{}" : "[]";

// Quotes are left out only when nothing can read the text as something else, such as no, 12 or 2026-12-30.
const words = (text: string) => (/^[A-Za-z_][\w ./@+-]*$/.test(text) && !text.endsWith(" ") && !/^(?:true|false|null|yes|no|on|off|y|n)$/i.test(text) ? text : JSON.stringify(text));
