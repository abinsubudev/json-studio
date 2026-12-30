import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { cutRange, factsOf, idOf, nodeAt, pathText, print, type Kind, type Path } from "../lib/nodes";
import type { JsonNode, ParseResult } from "../lib/parse";
import { isFiltering, rowsOf, search, type Filter, type Row } from "../lib/search";
import { copyText, saveFile } from "../lib/files";
import { SAMPLE } from "../sample";
import type { Indent, Say } from "../App";
import { Segments, SideTitle } from "./Controls";
import type { EditorHandle } from "./Editor";
import { EditorCard } from "./EditorCard";
import { Frame, type Side } from "./Frame";
import { Icon } from "./Icon";
import { Inspector } from "./Inspector";
import { KIND_NAMES, KindSign } from "./Kind";
import { MapView } from "./MapView";
import { Split } from "./Split";
import { Tree } from "./Tree";

const KINDS: Kind[] = ["string", "number", "boolean", "null", "object", "array"];
const NO_FILTER: Filter = { text: "", where: "both", kinds: [] };

interface Props {
    text: string;
    result: ParseResult;
    onChange(text: string): void;
    editor: React.RefObject<EditorHandle | null>;
    fileName: string;
    indent: Indent;
    onIndent(indent: Indent): void;
    say: Say;
}

const fileSize = (text: string) => {
    const bytes = new Blob([text]).size;
    return bytes < 1024 ? `${bytes} bytes` : bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
};

// The way down to whatever the cursor is in.
function pathAt(root: JsonNode, place: number): Path {
    const path: Path = [];
    for (let node = root; ;) {
        if (node.type === "object") {
            const entry = node.entries.find((one) => place >= one.keyStart && place <= one.value.end);
            if (!entry) return path;
            path.push(entry.key);
            node = entry.value;
        } else if (node.type === "array") {
            const index = node.items.findIndex((item) => place >= item.start && place <= item.end);
            if (index < 0) return path;
            path.push(index);
            node = node.items[index]!;
        } else return path;
    }
}

export function Explore({ text, result, onChange, editor, fileName, indent, onIndent, say }: Props) {
    const [filter, setFilter] = useState<Filter>(NO_FILTER);
    const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set());
    const [openTo, setOpenTo] = useState(3);
    const [path, setPath] = useState<Path>([]);
    const [side, setSide] = useState<Side>("code");
    const [shape, setShape] = useState<"tree" | "map">("tree");
    const [wide, setWide] = useState(false);
    const searchField = useRef<HTMLInputElement>(null);
    const quietFilter = useDeferredValue(filter);

    // while the text is broken, the last tree that worked stays up, dimmed
    const lastGood = useRef<JsonNode | null>(null);
    if (result.ok) lastGood.current = result.node;
    else if (result.empty) lastGood.current = null;
    const root = lastGood.current;
    const live = result.ok;

    const filtering = isFiltering(quietFilter);
    const found = useMemo(() => (root && filtering ? search(root, quietFilter) : null), [root, quietFilter, filtering]);
    const rows = useMemo(() => (root ? rowsOf(root, flipped, openTo, found) : []), [root, flipped, openTo, found]);
    const facts = useMemo(() => (root ? factsOf(root) : null), [root]);
    const chosen = root && nodeAt(root, path);

    // a new search starts with everything that leads to a match open
    useEffect(() => setFlipped(new Set()), [quietFilter, openTo]);

    const select = (row: Row) => {
        setPath(row.path);
        if (live) editor.current?.reveal(row.from, row.node.end);
    };

    const go = (target: Path) => {
        setPath(target);
        const node = root && nodeAt(root, target);
        if (node && live) editor.current?.reveal(node.start, node.end);
    };

    const copyRow = async (node: JsonNode) => say(await copyText(node.type === "string" ? node.value : print(node)) ? "Value copied." : "Your browser blocked copying.");

    const remove = (target: Path) => {
        const cut = result.ok && cutRange(result.node, target);
        if (!cut) return;
        editor.current?.replace(cut.from, cut.to, "");
        setPath(target.slice(0, -1));
        say(`Removed ${pathText(target)}.`, () => editor.current?.undo());
    };

    const sort = () => {
        if (!result.ok) return say("Fix the error first, then try again.");
        editor.current?.setText(print(result.node, { indent, sort: true }) + "\n");
        say("Keys sorted from A to Z.", () => editor.current?.undo());
    };

    // press / anywhere to search
    useEffect(() => {
        const listen = (event: KeyboardEvent) => {
            const typing = event.target instanceof HTMLElement && event.target.closest("input, select, textarea, dialog, [contenteditable=true]");
            if (event.key !== "/" || typing || event.ctrlKey || event.metaKey) return;
            event.preventDefault();
            setSide("result");
            setWide(false);
            searchField.current?.focus(); // at once, so fast typing is not lost
            requestAnimationFrame(() => searchField.current?.focus());
        };
        addEventListener("keydown", listen);
        return () => removeEventListener("keydown", listen);
    }, []);

    const toggleKind = (kind: Kind) => setFilter((old) => ({ ...old, kinds: old.kinds.includes(kind) ? old.kinds.filter((one) => one !== kind) : [...old.kinds, kind] }));

    const options = (
        <>
            <div className="side-scroll">
                <SideTitle icon="filter">Show only</SideTitle>
                <div className="kinds">
                    {KINDS.map((kind) => (
                        <button key={kind} className={`kind is-${kind}`} type="button" disabled={!facts?.kinds[kind] && !filter.kinds.includes(kind)} aria-pressed={filter.kinds.includes(kind)} onClick={() => toggleKind(kind)}>
                            <KindSign kind={kind} /><span className="kind-name">{KIND_NAMES[kind]}</span><span className="kind-count">{(facts?.kinds[kind] ?? 0).toLocaleString("en-IN")}</span>
                        </button>
                    ))}
                </div>
                <SideTitle>Search in</SideTitle>
                <Segments label="Search in" value={filter.where} onChange={(where) => setFilter({ ...filter, where })} choices={[{ value: "both", label: "Both" }, { value: "keys", label: "Keys" }, { value: "values", label: "Values" }]} />
                <hr className="side-line" />
                <SideTitle>Indent</SideTitle>
                <Segments label="Indent" value={indent} onChange={onIndent} choices={[{ value: "  ", label: "2" }, { value: "    ", label: "4" }, { value: "\t", label: "Tab" }]} />
                <button className="side-action" type="button" onClick={sort}><Icon name="sort" />Sort keys</button>
            </div>
            <div className="side-end">
                {facts && live && <p className="side-note"><Icon name="info" />{fileSize(text)} · {facts.keys.toLocaleString("en-IN")} keys · {facts.depth} deep</p>}
                <button className="btn-main" type="button" disabled={!text} onClick={() => { saveFile(text, fileName, "application/json"); say(`Saved ${fileName}.`); }}><Icon name="download" />Download JSON</button>
                <button className="btn-dark" type="button" disabled={!text} onClick={async () => say(await copyText(text) ? "Copied." : "Your browser blocked copying.")}><Icon name="copy" />Copy JSON</button>
            </div>
        </>
    );

    return (
        <Frame side={side} onSide={setSide} resultName={shape === "tree" ? "Tree" : "Map"} options={options}>
            <Split
                wide={wide}
                left={(basis) => (
                    <EditorCard title="JSON Editor" basis={basis} text={text} result={result} editor={editor} indent={indent} say={say} onChange={onChange} onCursor={(place) => { if (result.ok) setPath(pathAt(result.node, place)); }} wide={wide} onWide={() => setWide(!wide)} />
                )}
                right={(
                    <section className="card result-card" aria-label={shape === "tree" ? "Tree" : "Map"}>
                        <header className="card-head">
                            <h2 className="card-title"><Icon name={shape} />{shape === "tree" ? "Tree" : "Map"}</h2>
                            <Segments<"tree" | "map"> label="Show as" value={shape} onChange={setShape} choices={[{ value: "tree", label: "Tree", icon: "tree" }, { value: "map", label: "Map", icon: "map" }]} />
                        </header>
                        <div className="tools">
                            <label className="search-field">
                                <Icon name="search" />
                                <input ref={searchField} type="search" aria-label="Search the data" placeholder={{ both: "Search keys and values…", keys: "Search keys…", values: "Search values…" }[filter.where]} value={filter.text} onChange={(event) => setFilter({ ...filter, text: event.target.value })} />
                                {!filtering && <kbd className="key" title="Press / to search">/</kbd>}
                            </label>
                            {filtering && <span className="found" role="status">{(found?.matches.size ?? 0).toLocaleString("en-IN")} found <button className="link-button" type="button" onClick={() => setFilter({ ...NO_FILTER, where: filter.where })}>Clear</button></span>}
                            {!filtering && shape === "tree" && (
                                <>
                                    <button className="icon-button" type="button" title="Open all" aria-label="Open all" onClick={() => { setFlipped(new Set()); setOpenTo(99); }}><Icon name="openAll" /></button>
                                    <button className="icon-button" type="button" title="Close all" aria-label="Close all" onClick={() => { setFlipped(new Set()); setOpenTo(1); }}><Icon name="closeAll" /></button>
                                </>
                            )}
                        </div>

                        {rows.length > 0 && root
                            ? <div className={`tree-wrap${live ? "" : " is-old"}`}>
                                {shape === "map"
                                    ? <MapView root={root} selected={idOf(path)} found={found} onSelect={(target, from, node) => { setPath(target); if (live) editor.current?.reveal(from, node.end); }} onHover={(from, to) => { if (live) editor.current?.mark(from, to); }} />
                                    : <Tree
                                        rows={rows}
                                        selected={idOf(path)}
                                        query={quietFilter.text}
                                        onSelect={select}
                                        onHover={(row) => { if (live) editor.current?.mark(row?.from ?? 0, row?.node.end ?? 0); }}
                                        onToggle={(row) => setFlipped((old) => { const next = new Set(old); if (!next.delete(row.id)) next.add(row.id); return next; })}
                                        onEdit={(row, value) => {
                                            if (!live) return say("Fix the error in the code first.");
                                            if (text.slice(row.node.start, row.node.end) !== value) editor.current?.replace(row.node.start, row.node.end, value);
                                        }}
                                        onCopy={(row) => copyRow(row.node)}
                                        onRemove={(row) => (live ? remove(row.path) : say("Fix the error in the code first."))}
                                    />}
                            </div>
                            : <div className="empty">
                                <p>{filtering ? "Nothing matches. Try fewer letters, or clear the filters." : "It appears here once there is valid JSON."}</p>
                                {!filtering && !result.ok && result.empty && <button className="btn-main" type="button" onClick={() => editor.current?.setText(SAMPLE)}>Load the sample</button>}
                            </div>}

                        <Inspector
                            path={path}
                            node={chosen}
                            onGo={go}
                            onCopyPath={async () => say(await copyText(pathText(path)) ? "Path copied." : "Your browser blocked copying.")}
                            onCopyValue={() => chosen && copyRow(chosen)}
                        />
                    </section>
                )}
            />
        </Frame>
    );
}
