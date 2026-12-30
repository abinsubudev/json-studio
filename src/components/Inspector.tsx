import { describe, isBranch, pathText, sizeOf, type Path } from "../lib/nodes";
import type { JsonNode } from "../lib/parse";
import { Icon } from "./Icon";
import { KIND_NAMES, KindSign } from "./Kind";

interface Props {
    path: Path;
    node: JsonNode | null;
    onGo(path: Path): void;
    onCopyPath(): void;
    onCopyValue(): void;
}

// Everything about the chosen item: where it is, what it holds and what that means.
export function Inspector({ path, node, onGo, onCopyPath, onCopyValue }: Props) {
    if (!node) return null;
    const meaning = describe(node);
    const size = sizeOf(node);
    const value = node.type === "string" ? node.value || "empty text" : node.type === "number" ? node.raw : node.type === "boolean" ? String(node.value) : node.type === "null" ? "null"
        : `${size.toLocaleString("en-IN")} ${node.type === "object" ? (size === 1 ? "key" : "keys") : size === 1 ? "item" : "items"}`;
    return (
        <section className="inspector" aria-label="Chosen item">
            <nav className="crumbs" aria-label="Path" title={pathText(path)}>
                <button className="crumb" type="button" onClick={() => onGo([])}>root</button>
                {path.map((step, index) => <button key={index} className="crumb" type="button" aria-current={index === path.length - 1 ? "true" : undefined} onClick={() => onGo(path.slice(0, index + 1))}>{String(step) || "empty key"}</button>)}
            </nav>
            <div className="inspector-main">
                <KindSign kind={node.type} />
                <div className="inspector-value">
                    <p className={isBranch(node) ? "inspector-count" : "inspector-text"}>{meaning?.kind === "color" && <span className="tree-color" style={{ backgroundColor: meaning.text }} />}{value.slice(0, 300)}</p>
                    <p className="inspector-about">{KIND_NAMES[node.type]}{node.type === "string" && `, ${[...node.value].length} characters`}{meaning?.kind === "date" && `, ${meaning.text}`}</p>
                </div>
                {meaning?.kind === "link" && <a className="btn-line" href={meaning.text} target="_blank" rel="noreferrer"><Icon name="link" /> Open link</a>}
                <button className="btn-line" type="button" disabled={!path.length} onClick={onCopyPath}>Copy path</button>
                <button className="btn-line" type="button" onClick={onCopyValue}><Icon name="copy" /> Copy {isBranch(node) ? "JSON" : "value"}</button>
            </div>
        </section>
    );
}
