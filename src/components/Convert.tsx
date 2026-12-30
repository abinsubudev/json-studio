import { useMemo, useState } from "react";
import { findTables, toCsv, toTable, type CsvOptions } from "../lib/csv";
import { copyText, saveFile } from "../lib/files";
import { pathText } from "../lib/nodes";
import type { ParseResult } from "../lib/parse";
import { toTypeScript, typeName } from "../lib/typescript";
import { toYaml } from "../lib/yaml";
import type { Say } from "../App";
import { Segments, SideTitle, Switch } from "./Controls";
import type { EditorHandle } from "./Editor";
import { EditorCard } from "./EditorCard";
import { Frame, type Side } from "./Frame";
import { Icon } from "./Icon";
import { Split } from "./Split";

const PAGE = 50;
const RAW = 40000; // letters shown in the raw preview
const KINDS = {
    csv: { name: "JSON to CSV", title: "CSV Preview", short: "CSV", type: "text/csv" },
    types: { name: "JSON to TypeScript", title: "TypeScript types", short: "types", type: "text/plain" },
    yaml: { name: "JSON to YAML", title: "YAML Preview", short: "YAML", type: "application/yaml" },
};
type KindName = keyof typeof KINDS;

interface Props {
    text: string;
    result: ParseResult;
    onChange(text: string): void;
    editor: React.RefObject<EditorHandle | null>;
    fileName: string;
    indent: string;
    say: Say;
}

const many = (count: number, word: string) => `${count.toLocaleString("en-IN")} ${word}${count === 1 ? "" : "s"}`;

// "name: value", with the name in the colour that keys have in the editor
function RawLine({ line }: { line: string }) {
    const [, before = "", key = "", after = line] = line.match(/^([\s-]*)("(?:[^"\\]|\\.)*"\??|[^\s"':{][^:{]*)(:.*)$/) ?? [];
    return <>{before}<span className="code-key">{key}</span>{after}{"\n"}</>;
}

export function Convert({ text, result, onChange, editor, fileName, indent, say }: Props) {
    const [kind, setKind] = useState<KindName>("csv");
    const [side, setSide] = useState<Side>("result");
    const [wide, setWide] = useState(false);
    const [picked, setPicked] = useState("");
    const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
    const [options, setOptions] = useState<CsvOptions>({ separator: ",", header: true, excel: false });
    const [words, setWords] = useState("");
    const [look, setLook] = useState<"table" | "raw">("table");
    const [page, setPage] = useState(0);
    const [rootName, setRootName] = useState("Root");

    const base = fileName.replace(/\.json$/i, "");
    const choices = useMemo(() => (result.ok ? findTables(result.node) : []), [result]);
    const choice = choices.find((one) => pathText(one.path) === picked) ?? choices[0];
    const table = useMemo(() => choice && toTable(choice.node), [choice]);
    const columns = useMemo(() => table?.columns.filter((column) => !hidden.has(column)) ?? [], [table, hidden]);

    // the words for the file, made only when something shows or saves them
    const write = () => {
        if (!result.ok) return "";
        if (kind === "types") return toTypeScript(result.node, rootName);
        if (kind === "yaml") return toYaml(result.node);
        return table ? toCsv({ columns, rows: table.rows }, options) : "";
    };
    const raw = useMemo(() => (kind !== "csv" || look === "raw" ? write() : ""), [kind, look, result, table, columns, options, rootName]);

    const listName = choice ? String(choice.path.findLast((step) => typeof step === "string") ?? base).replace(/[^\p{L}\p{N}_-]+/gu, "-") : base;
    const name = kind === "types" ? `${base}.ts` : kind === "yaml" ? `${base}.yaml` : (listName === base ? base : `${base}-${listName}`) + (options.separator === "\t" ? ".tsv" : ".csv");

    const ready = result.ok && (kind !== "csv" || columns.length > 0);
    const rows = table?.rows ?? [];
    const pages = Math.max(1, Math.ceil(rows.length / PAGE));
    const at = Math.min(page, pages - 1);
    const shown = rows.slice(at * PAGE, at * PAGE + PAGE);
    const size = `${many(rows.length, "row")} · ${many(columns.length, "column")}`;
    const toggle = (column: string) => setHidden((old) => { const next = new Set(old); if (!next.delete(column)) next.add(column); return next; });

    const sidebar = (
        <>
            <div className="side-scroll">
                <SideTitle icon="bolt">Conversion</SideTitle>
                <label className="big-select">
                    <span className="visually-hidden">Convert to</span>
                    <Icon name={kind === "csv" ? "table" : kind === "types" ? "code" : "file"} />
                    <select value={kind} onChange={(event) => setKind(event.target.value as KindName)}>
                        {(Object.keys(KINDS) as KindName[]).map((one) => <option key={one} value={one}>{KINDS[one].name}</option>)}
                    </select>
                    <Icon name="down" />
                </label>

                {kind === "types" && (
                    <label className="side-field">
                        <SideTitle>Name of the main type</SideTitle>
                        <input type="text" value={rootName} spellCheck={false} onChange={(event) => setRootName(event.target.value)} onBlur={() => setRootName(rootName.trim() ? typeName(rootName) : "Root")} />
                    </label>
                )}
                {kind === "types" && <p className="side-text">Every item in a list is read, so a key that only some items have becomes optional.</p>}
                {kind === "yaml" && <p className="side-text">Text that YAML could misread, such as no or 2026-12-30, is kept in quotes.</p>}

                {kind === "csv" && choice && table && (
                    <>
                        {choices.length > 1 && (
                            <label className="side-field">
                                <SideTitle>List</SideTitle>
                                <span className="big-select is-small">
                                    <select value={pathText(choice.path)} onChange={(event) => { setPicked(event.target.value); setHidden(new Set()); setPage(0); }}>
                                        {choices.map((one) => <option key={pathText(one.path)} value={pathText(one.path)}>{pathText(one.path) || "The whole file"} ({one.node.items.length.toLocaleString("en-IN")})</option>)}
                                    </select>
                                    <Icon name="down" />
                                </span>
                            </label>
                        )}
                        <SideTitle>Delimiter</SideTitle>
                        <Segments label="Delimiter" value={options.separator} onChange={(separator) => setOptions({ ...options, separator })} choices={[{ value: ",", label: "Comma" }, { value: ";", label: "Semicolon" }, { value: "\t", label: "Tab" }]} />
                        <Switch checked={options.header} onChange={(header) => setOptions({ ...options, header })}>First row contains headers</Switch>
                        <Switch checked={options.excel} onChange={(excel) => setOptions({ ...options, excel })} title="Marks the file as UTF-8 and stops cells from running as formulas">Excel-friendly output</Switch>
                        <hr className="side-line" />
                        <div className="columns-head">
                            <SideTitle>Columns</SideTitle>
                            <button className="link-button" type="button" onClick={() => setHidden(hidden.size ? new Set() : new Set(table.columns))}>{hidden.size ? "Select All" : "Clear All"}</button>
                        </div>
                        <label className="side-search"><Icon name="search" /><input type="search" placeholder="Search columns…" aria-label="Search columns" value={words} onChange={(event) => setWords(event.target.value)} /></label>
                        <div className="columns" role="group" aria-label="Columns to include">
                            {table.columns.filter((column) => column.toLowerCase().includes(words.trim().toLowerCase())).map((column) => <label key={column} className="column"><input type="checkbox" checked={!hidden.has(column)} onChange={() => toggle(column)} /><span className="column-name">{column}</span></label>)}
                        </div>
                    </>
                )}
            </div>
            <div className="side-end">
                {ready && <p className="side-note"><Icon name="info" />{kind === "csv" ? `${size} ready` : `${name} is ready`}</p>}
                <button className="btn-main" type="button" disabled={!ready} onClick={() => { saveFile(write(), name, KINDS[kind].type + ";charset=utf-8"); say(`Saved ${name}.`); }}><Icon name="download" />Download {KINDS[kind].short}</button>
                <button className="btn-dark" type="button" disabled={!ready} onClick={async () => say(await copyText(write().replace(/^\uFEFF/, "")) ? "Copied." : "Your browser blocked copying.")}><Icon name="copy" />Copy {KINDS[kind].short}</button>
            </div>
        </>
    );

    return (
        <Frame side={side} onSide={setSide} resultName="Preview" options={sidebar}>
            <Split
                wide={wide}
                left={(basis) => <EditorCard title="JSON Editor" basis={basis} text={text} result={result} editor={editor} indent={indent} say={say} onChange={onChange} wide={wide} onWide={() => setWide(!wide)} />}
                right={(
                    <section className="card result-card" aria-label={KINDS[kind].title}>
                        <header className="card-head">
                            <div>
                                <h2 className="card-title"><Icon name={kind === "csv" ? "table" : kind === "types" ? "code" : "file"} />{KINDS[kind].title}</h2>
                                {ready && <p className="card-about">{kind === "csv" ? size : name}</p>}
                            </div>
                            {kind === "csv" && ready && <Segments<"table" | "raw"> label="Show as" value={look} onChange={setLook} choices={[{ value: "table", label: "Table", icon: "table" }, { value: "raw", label: "Raw", icon: "list" }]} />}
                        </header>

                        {!ready
                            ? <div className="empty"><p>{!result.ok ? (result.empty ? "Paste some JSON in the editor to convert it." : "Fix the error in the editor and the preview comes back.") : choice ? "Choose at least one column." : "A table needs a list, like [ { … }, { … } ]. Each item becomes a row."}</p></div>
                            : kind === "csv" && look === "table"
                                ? <>
                                    <div className="table-scroll" tabIndex={0} role="region" aria-label="Table preview">
                                        <table className="table-data">
                                            <thead><tr><th className="table-number" scope="col">#</th>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
                                            <tbody>
                                                {shown.map((row, index) => (
                                                    <tr key={index}>
                                                        <td className="table-number">{at * PAGE + index + 1}</td>
                                                        {columns.map((column) => {
                                                            const value = row.get(column) ?? "";
                                                            return <td key={column}>{value === "true" || value === "false" ? <span className={`pill is-${value === "true" ? "valid" : "error"}`}>{value}</span> : <span className={value.length > 60 ? "cell is-long" : value.length > 10 && value.includes(" ") ? "cell is-wrapped" : "cell"} title={value.length > 60 ? value : undefined}>{value}</span>}</td>;
                                                        })}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    <footer className="card-foot table-foot">
                                        <span className="table-shown"><Icon name="chart" />{rows.length > PAGE ? `Showing ${(at * PAGE + 1).toLocaleString("en-IN")} to ${(at * PAGE + shown.length).toLocaleString("en-IN")} of ${many(rows.length, "row")}` : `Showing ${rows.length} of ${many(rows.length, "row")}`}</span>
                                        <span className="pager">
                                            <button className="page" type="button" aria-label="Previous page" disabled={at === 0} onClick={() => setPage(at - 1)}><Icon name="left" /></button>
                                            <span className="page is-current" aria-label={`Page ${at + 1} of ${pages}`}>{(at + 1).toLocaleString("en-IN")}</span>
                                            <button className="page" type="button" aria-label="Next page" disabled={at === pages - 1} onClick={() => setPage(at + 1)}><Icon name="chevron" /></button>
                                        </span>
                                    </footer>
                                </>
                                : <pre className="raw" tabIndex={0} aria-label="Raw preview">{kind === "csv" ? raw.slice(0, RAW).replace(/^\uFEFF/, "") : raw.slice(0, RAW).split("\n").map((line, index) => <RawLine key={index} line={line} />)}{raw.length > RAW && "\n…\nThe rest is in the download."}</pre>}
                    </section>
                )}
            />
        </Frame>
    );
}
