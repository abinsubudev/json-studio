import { useEffect, useMemo, useRef, useState } from "react";
import { print } from "../lib/nodes";
import { parse, type JsonNode, type ParseResult } from "../lib/parse";
import { diff, diffRows, totalsOf, type DiffNode } from "../lib/diff";
import type { Say } from "../App";
import { SideTitle, Switch } from "./Controls";
import type { EditorHandle } from "./Editor";
import { EditorCard } from "./EditorCard";
import { Frame, type Side } from "./Frame";
import { Icon } from "./Icon";

interface Props {
    before: string;
    after: string;
    beforeResult: ParseResult;
    onBefore(text: string): void;
    onAfter(text: string): void;
    beforeEditor: React.RefObject<EditorHandle | null>;
    afterEditor: React.RefObject<EditorHandle | null>;
    indent: string;
    say: Say;
}

const MANY = 2000;
const short = (node: JsonNode) => {
    const text = print(node, { indent: "" });
    return text.length > 160 ? text.slice(0, 160) + "…" : text;
};

function Line({ node, depth, current, onShow }: { node: DiffNode; depth: number; current: boolean; onShow(): void }) {
    return (
        <button className={`diff-row is-${node.change}${current ? " is-current" : ""}`} type="button" aria-current={current || undefined} onClick={onShow}>
            {Array.from({ length: depth }, (_, level) => <span key={level} className={`tree-rail is-${level % 6}`} />)}
            <span className="diff-sign">{{ added: "Added", removed: "Removed", changed: "Changed", inside: "", same: "" }[node.change]}</span>
            <span className={`tree-key${typeof node.key === "string" ? "" : " is-index"}`}>{node.key === null ? "root" : node.name || String(node.key)}</span>
            {node.change === "changed" && <span className="diff-values"><del>{short(node.before!)}</del> <ins>{short(node.after!)}</ins></span>}
            {node.change === "added" && <span className="diff-values"><ins>{short(node.after!)}</ins></span>}
            {node.change === "removed" && <span className="diff-values"><del>{short(node.before!)}</del></span>}
            {node.change === "same" && !node.children.length && <span className="diff-values">{short(node.after!)}</span>}
        </button>
    );
}

export function Compare({ before, after, beforeResult, onBefore, onAfter, beforeEditor, afterEditor, indent, say }: Props) {
    const [matchById, setMatchById] = useState(true);
    const [showSame, setShowSame] = useState(false);
    const [side, setSide] = useState<Side>("code");
    const afterResult = useMemo(() => parse(after), [after]);

    const compared = useMemo(() => (beforeResult.ok && afterResult.ok ? diff(beforeResult.node, afterResult.node, { matchById }) : null), [beforeResult, afterResult, matchById]);
    const totals = useMemo(() => compared && totalsOf(compared), [compared]);
    const rows = useMemo(() => (compared ? diffRows(compared, showSame) : []), [compared, showSame]);
    const same = compared?.change === "same";

    const [current, setCurrent] = useState<DiffNode | null>(null);
    const list = useRef<HTMLDivElement>(null);
    const stops = useMemo(() => rows.slice(0, MANY).map((row) => row.node).filter((node) => node.change === "changed" || node.change === "added" || node.change === "removed"), [rows]);
    const at = current ? stops.indexOf(current) : -1;
    useEffect(() => { void list.current?.querySelector(".is-current")?.scrollIntoView({ block: "nearest" }); }, [current]);
    const step = (by: number) => {
        const next = stops[at < 0 ? (by > 0 ? 0 : stops.length - 1) : (at + by + stops.length) % stops.length];
        if (next) show(next);
    };

    const show = (node: DiffNode) => {
        setCurrent(node);
        if (node.before) beforeEditor.current?.reveal(node.before.start, node.before.end);
        else beforeEditor.current?.mark(0, 0);
        if (node.after) afterEditor.current?.reveal(node.after.start, node.after.end);
        else afterEditor.current?.mark(0, 0);
    };

    const both = beforeResult.ok && afterResult.ok;
    const total = totals ? totals.added + totals.removed + totals.changed : 0;

    const options = (
        <>
            <div className="side-scroll">
                <SideTitle icon="swap">Compare</SideTitle>
                <Switch checked={matchById} onChange={setMatchById} title="Finds the same item in both lists by its id, even when the order changed">Match list items by id</Switch>
                <Switch checked={showSame} onChange={setShowSame}>Show what’s the same</Switch>
                <hr className="side-line" />
                <SideTitle>Changes</SideTitle>
                <ul className="totals">
                    <li className="total is-changed"><span>Changed</span><b>{totals?.changed ?? 0}</b></li>
                    <li className="total is-added"><span>Added</span><b>{totals?.added ?? 0}</b></li>
                    <li className="total is-removed"><span>Removed</span><b>{totals?.removed ?? 0}</b></li>
                </ul>
                {total > 0 && (
                    <div className="ratio" aria-hidden="true">
                        <span className="ratio-part is-changed" style={{ flexGrow: totals!.changed }} />
                        <span className="ratio-part is-added" style={{ flexGrow: totals!.added }} />
                        <span className="ratio-part is-removed" style={{ flexGrow: totals!.removed }} />
                    </div>
                )}
            </div>
            <div className="side-end">
                <button className="btn-main" type="button" onClick={() => { const old = before; beforeEditor.current?.setText(after); afterEditor.current?.setText(old); }}><Icon name="swap" />Swap sides</button>
            </div>
        </>
    );

    return (
        <Frame side={side} onSide={setSide} resultName="Changes" options={options}>
            <div className="compare">
                <div className="row compare-row">
                    <div className="col-md-6 compare-col"><EditorCard title="Before" text={before} result={beforeResult} editor={beforeEditor} indent={indent} say={say} onChange={onBefore} hint="Paste the old version here." /></div>
                    <div className="col-md-6 compare-col"><EditorCard title="After" text={after} result={afterResult} editor={afterEditor} indent={indent} say={say} onChange={onAfter} hint="Paste the new version here." /></div>
                </div>
                <section className="card changes-card" aria-label="Differences">
                    <header className="card-head">
                        <h2 className="card-title" role="status"><Icon name="list" />{!compared ? "Differences" : same ? "No differences" : `${total.toLocaleString("en-IN")} ${total === 1 ? "difference" : "differences"}`}</h2>
                        {stops.length > 0 && (
                            <div className="pager">
                                <span className="pager-text">{at < 0 ? "Go through them" : `${(at + 1).toLocaleString("en-IN")} of ${stops.length.toLocaleString("en-IN")}`}</span>
                                <button className="page" type="button" aria-label="Previous difference" onClick={() => step(-1)}><Icon name="up" /></button>
                                <button className="page" type="button" aria-label="Next difference" onClick={() => step(1)}><Icon name="down" /></button>
                            </div>
                        )}
                    </header>
                    <div className="diff" ref={list}>
                        {!compared && <p className="diff-note">{!both && ((!beforeResult.ok && !beforeResult.empty) || (!afterResult.ok && !afterResult.empty)) ? "Both sides need to be valid JSON. Fix the one marked above." : "Paste a version on each side to see what changed."}</p>}
                        {same && !showSame && <p className="diff-note">Both sides hold the same data. The order of keys and the spacing don’t count.</p>}
                        {compared && (!same || showSame) && rows.slice(0, MANY).map(({ node, depth }, index) => <Line key={index} node={node} depth={depth} current={node === current} onShow={() => show(node)} />)}
                        {rows.length > MANY && <p className="diff-note">The first {MANY.toLocaleString("en-IN")} lines are shown.</p>}
                    </div>
                </section>
            </div>
        </Frame>
    );
}
