import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { describe, isBranch, pathText, preview, sizeOf } from "../lib/nodes";
import type { JsonNode } from "../lib/parse";
import type { Row } from "../lib/search";
import { Icon } from "./Icon";
import { KindSign } from "./Kind";

const ROW = 34;

interface Props {
    rows: Row[];
    selected: string;
    query: string;
    onSelect(row: Row): void;
    onHover(row: Row | null): void;
    onToggle(row: Row): void;
    onEdit(row: Row, text: string): void;
    onCopy(row: Row): void;
    onRemove(row: Row): void;
}

// Marks the searched words inside a key or a value.
function Marked({ text, query }: { text: string; query: string }) {
    const wanted = query.trim().toLowerCase();
    const at = wanted ? text.toLowerCase().indexOf(wanted) : -1;
    if (at < 0) return text;
    return <>{text.slice(0, at)}<mark>{text.slice(at, at + wanted.length)}</mark>{text.slice(at + wanted.length)}</>;
}

function Value({ node, query, open }: { node: JsonNode; query: string; open: boolean }) {
    if (isBranch(node)) {
        const count = sizeOf(node).toLocaleString("en-IN");
        return (
            <>
                <span className={`tree-count is-${node.type}`}>{node.type === "object" ? `{${count}}` : `[${count}]`}</span>
                {!open && <span className="tree-preview">{preview(node)}</span>}
            </>
        );
    }
    const text = node.type === "string" ? node.value : node.type === "number" ? node.raw : node.type === "boolean" ? String(node.value) : "null";
    const meaning = describe(node);
    return (
        <>
            {meaning?.kind === "color" && <span className="tree-color" style={{ backgroundColor: meaning.text }} />}
            <span className={`tree-value is-${node.type}`}>{node.type === "string" && text === "" ? "empty text" : <Marked text={text.length > 400 ? text.slice(0, 400) + "…" : text} query={query} />}</span>
            {meaning?.kind === "date" && <span className="tree-meaning">{meaning.text}</span>}
        </>
    );
}

type Draft = { id: string; type: "string" | "number" | "boolean" | "null"; text: string };

function EditValue({ row, onDone }: { row: Row; onDone(text: string | null): void }) {
    const { node } = row;
    const [draft, setDraft] = useState<Draft>({
        id: row.id,
        type: node.type === "object" || node.type === "array" ? "string" : node.type,
        text: node.type === "string" ? node.value : node.type === "number" ? node.raw : node.type === "boolean" ? String(node.value) : "",
    });
    const field = useRef<HTMLInputElement & HTMLSelectElement>(null);
    const closed = useRef(false);
    useEffect(() => {
        field.current?.focus();
        if (field.current instanceof HTMLInputElement) field.current.select();
    }, [draft.type]);

    const badNumber = draft.type === "number" && !/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(draft.text.trim());
    const finish = (save: boolean) => {
        if (closed.current) return;
        if (save && badNumber) return;
        closed.current = true;
        onDone(!save ? null : draft.type === "string" ? JSON.stringify(draft.text) : draft.type === "number" ? draft.text.trim() : draft.type === "boolean" ? (draft.text === "true" ? "true" : "false") : "null");
    };

    return (
        <form
            className="tree-edit"
            onSubmit={(event) => { event.preventDefault(); finish(true); }}
            onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === "Escape") finish(false);
            }}
            onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) finish(!badNumber); }}
        >
            <select className="tree-edit-type" aria-label="Type" value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value as Draft["type"] })}>
                <option value="string">Text</option>
                <option value="number">Number</option>
                <option value="boolean">True or false</option>
                <option value="null">Null</option>
            </select>
            {draft.type === "boolean" ? (
                <select className="tree-edit-field" ref={field} aria-label="Value" value={draft.text === "true" ? "true" : "false"} onChange={(event) => setDraft({ ...draft, text: event.target.value })}>
                    <option>true</option>
                    <option>false</option>
                </select>
            ) : draft.type !== "null" && (
                <input className="tree-edit-field" ref={field} aria-label="Value" aria-invalid={badNumber} value={draft.text} inputMode={draft.type === "number" ? "decimal" : "text"} onChange={(event) => setDraft({ ...draft, text: event.target.value })} />
            )}
            <button className="btn-small" type="submit">Save</button>
        </form>
    );
}

export function Tree({ rows, selected, query, onSelect, onHover, onToggle, onEdit, onCopy, onRemove }: Props) {
    const box = useRef<HTMLDivElement>(null);
    const [view, setView] = useState({ top: 0, height: 600 });
    const [editing, setEditing] = useState("");
    const at = useMemo(() => rows.findIndex((row) => row.id === selected), [rows, selected]);

    useLayoutEffect(() => {
        const element = box.current!;
        const watch = new ResizeObserver(() => setView((old) => ({ ...old, height: element.clientHeight })));
        watch.observe(element);
        return () => watch.disconnect();
    }, []);

    // keep the chosen row in sight when it changes from the editor or the keyboard
    useEffect(() => {
        const element = box.current;
        if (!element || at < 0) return;
        const top = at * ROW;
        if (top < element.scrollTop) element.scrollTop = top - ROW;
        else if (top + ROW > element.scrollTop + element.clientHeight) element.scrollTop = top + ROW * 2 - element.clientHeight;
        // only when the choice changes, not when rows open or close
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selected]);

    const first = Math.max(0, Math.floor(view.top / ROW) - 8);
    const shown = rows.slice(first, first + Math.ceil(view.height / ROW) + 16);

    const startEdit = (row: Row) => {
        if (!isBranch(row.node)) setEditing(row.id);
    };

    const onKeyDown = (event: KeyboardEvent) => {
        const row = rows[at];
        const go = (index: number) => {
            const next = rows[Math.max(0, Math.min(rows.length - 1, index))];
            if (next) onSelect(next);
        };
        const page = Math.floor(view.height / ROW) - 1;
        const moves: Record<string, () => void> = {
            ArrowDown: () => go(at + 1),
            ArrowUp: () => go(at - 1),
            PageDown: () => go(at + page),
            PageUp: () => go(at - page),
            Home: () => go(0),
            End: () => go(rows.length - 1),
            ArrowRight: () => { if (row && isBranch(row.node)) row.open ? go(at + 1) : onToggle(row); },
            ArrowLeft: () => {
                if (row?.open) onToggle(row);
                else if (row) go(rows.findLastIndex((one, index) => index < at && one.depth < row.depth));
            },
            Enter: () => { if (row) isBranch(row.node) ? onToggle(row) : startEdit(row); },
            Delete: () => { if (row && row.depth) onRemove(row); },
        };
        const move = moves[event.key];
        if (!move || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        move();
    };

    return (
        <div
            className="tree"
            ref={box}
            role="tree"
            tabIndex={0}
            aria-label="JSON tree"
            aria-activedescendant={at >= first && at < first + shown.length ? "row-" + at : undefined}
            onScroll={(event) => setView({ top: event.currentTarget.scrollTop, height: event.currentTarget.clientHeight })}
            onKeyDown={onKeyDown}
            onPointerLeave={() => onHover(null)}
        >
            <div className="tree-all" style={{ height: rows.length * ROW }}>
                {shown.map((row, index) => {
                    const branch = isBranch(row.node);
                    return (
                        <div
                            key={row.id}
                            id={"row-" + (first + index)}
                            className={`tree-row${row.id === selected ? " is-selected" : ""}`}
                            role="treeitem"
                            aria-level={row.depth + 1}
                            aria-expanded={branch ? row.open : undefined}
                            aria-selected={row.id === selected}
                            style={{ top: (first + index) * ROW }}
                            onPointerEnter={() => onHover(row)}
                            onClick={() => onSelect(row)}
                            onDoubleClick={() => (branch ? onToggle(row) : startEdit(row))}
                        >
                            {Array.from({ length: Math.min(row.depth, 24) }, (_, level) => <span key={level} className={`tree-rail is-${level % 6}`} />)}
                            {branch
                                ? <button className="tree-toggle" type="button" tabIndex={-1} aria-label={row.open ? "Close" : "Open"} onClick={(event) => { event.stopPropagation(); onToggle(row); }} onDoubleClick={(event) => event.stopPropagation()}><Icon name="chevron" /></button>
                                : <span className="tree-gap"><KindSign kind={row.node.type} /></span>}
                            <span className={`tree-key${typeof row.key === "string" ? "" : " is-index"}`} title={pathText(row.path)}>
                                {row.key === null ? "root" : <Marked text={String(row.key) || "empty key"} query={typeof row.key === "string" ? query : ""} />}
                            </span>
                            {editing === row.id
                                ? <EditValue row={row} onDone={(text) => { setEditing(""); if (text !== null) onEdit(row, text); box.current?.focus({ preventScroll: true }); }} />
                                : <span className="tree-main"><Value node={row.node} query={query} open={row.open} /></span>}
                            {editing !== row.id && (
                                <span className="tree-tools">
                                    {!branch && <button className="icon-button" type="button" tabIndex={-1} title="Edit value" aria-label="Edit value" onClick={() => startEdit(row)}><Icon name="edit" /></button>}
                                    <button className="icon-button" type="button" tabIndex={-1} title="Copy value" aria-label="Copy value" onClick={() => onCopy(row)}><Icon name="copy" /></button>
                                    {row.depth > 0 && <button className="icon-button" type="button" tabIndex={-1} title="Remove" aria-label="Remove" onClick={() => onRemove(row)}><Icon name="trash" /></button>}
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
