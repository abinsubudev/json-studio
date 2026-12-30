import { useMemo, useState } from "react";
import { print } from "../lib/nodes";
import { parse, type ParseResult } from "../lib/parse";
import type { Say } from "../App";
import { Editor, type EditorHandle } from "./Editor";
import { Icon, Tick } from "./Icon";

interface Props {
    title: string;
    text: string;
    result: ParseResult;
    editor: React.RefObject<EditorHandle | null>;
    indent: string;
    say: Say;
    onChange(text: string): void;
    onCursor?(place: number): void;
    hint?: string; // shown while there is nothing in it
    wide?: boolean;
    onWide?(): void;
    basis?: number;
}

const lineOf = (text: string, place: number) => text.slice(0, place).split("\n").length;

export function EditorCard({ title, text, result, editor, indent, say, onChange, onCursor, hint, wide, onWide, basis }: Props) {
    const [words, setWords] = useState("");
    const [found, setFound] = useState<{ at: number; total: number } | null>(null);
    const repair = useMemo(() => (result.ok || result.empty ? null : parse(text, { repair: true })), [result, text]);
    const error = result.ok || result.empty ? null : result.error;
    const toCheck = result.ok ? result.warnings.length : 0;

    const rewrite = (margin: string, message: string) => {
        if (!result.ok) return say(result.empty ? "There is nothing here yet." : "Fix the error first, then try again.");
        editor.current?.setText(print(result.node, { indent: margin }) + (margin ? "\n" : ""));
        say(message, () => editor.current?.undo());
    };
    const validate = () => {
        if (error) editor.current?.reveal(error.start, error.end, true);
        const count = repair?.ok ? repair.fixes : 1;
        say(result.ok ? (toCheck ? `Valid JSON, with ${toCheck} ${toCheck === 1 ? "thing" : "things"} to check.` : "Valid JSON. No problems found.") : result.empty ? "There is nothing to check yet." : `Not valid yet. ${count} ${count === 1 ? "problem" : "problems"} found.`);
    };
    const paste = async () => {
        let content: string;
        try {
            content = await navigator.clipboard.readText();
        } catch {
            return say("Your browser blocked reading the clipboard. Click in the code and press Ctrl V.");
        }
        if (!content.trim()) return say("There is no text on your clipboard.");
        const read = parse(content);
        editor.current?.setText(read.ok ? print(read.node, { indent }) + "\n" : content);
        say(read.ok ? "Pasted and formatted." : "Pasted. There is an error to fix.", () => editor.current?.undo());
    };

    return (
        <section className="card editor-card" aria-label={title} style={basis ? { flexBasis: `${basis}%` } : undefined}>
            <header className="card-head">
                <h2 className="card-title"><Icon name="code" />{title}</h2>
                {result.ok && toCheck > 0 && <button className="pill is-warning" type="button" title={result.warnings[0]!.message} onClick={() => editor.current?.reveal(result.warnings[0]!.start, result.warnings[0]!.end, true)}><Icon name="warning" />{toCheck} to check</button>}
                {result.ok && <span className="pill is-valid"><Tick />Valid JSON</span>}
                {error && <span className="pill is-error"><Icon name="warning" />Not valid</span>}
            </header>
            <div className="tools">
                <button className="tool" type="button" onClick={() => rewrite(indent, "Formatted.")}><Icon name="format" />Format</button>
                <button className="tool" type="button" onClick={() => rewrite("", "Minified to one line.")}><Icon name="minify" />Minify</button>
                <button className="tool" type="button" onClick={validate}><Icon name="check" />Validate</button>
                <label className="find">
                    <Icon name="search" />
                    <input
                        type="search"
                        placeholder="Find…"
                        aria-label={`Find in ${title}`}
                        value={words}
                        onChange={(event) => { setWords(event.target.value); setFound(event.target.value ? editor.current!.find(event.target.value, 0) : (editor.current?.mark(0, 0), null)); }}
                        onKeyDown={(event) => {
                            if (event.key === "Enter" && words) setFound(editor.current!.find(words, event.shiftKey ? -1 : 1));
                            if (event.key === "Escape") { setWords(""); setFound(null); editor.current?.mark(0, 0); }
                        }}
                    />
                    {found && <span className="find-count" role="status" title="Enter goes to the next one">{found.total ? `${found.at}/${found.total.toLocaleString("en-IN")}` : "None"}</span>}
                </label>
                <button className="icon-button" type="button" title="Paste" aria-label="Paste" onClick={paste}><Icon name="paste" /></button>
                {onWide && <button className="icon-button wide-button" type="button" title={wide ? "Show both sides" : "Full width"} aria-label={wide ? "Show both sides" : "Full width"} onClick={onWide}><Icon name={wide ? "shrink" : "expand"} /></button>}
            </div>
            <Editor ref={editor} label={title + " code"} text={text} onChange={onChange} onCursor={onCursor} error={error} warnings={result.ok ? result.warnings : undefined} />
            {error && (
                <div className="problem" role="alert">
                    <button className="problem-text" type="button" onClick={() => editor.current?.reveal(error.start, error.end, true)}><b>Line {lineOf(text, error.start)}</b> {error.message}</button>
                    {repair?.ok && (
                        <button className="btn-main" type="button" onClick={() => {
                            editor.current?.setText(print(repair.node, { indent }) + "\n");
                            say(`Fixed ${repair.fixes} ${repair.fixes === 1 ? "problem" : "problems"}. Check the result.`, () => editor.current?.undo());
                        }}>Fix {repair.fixes === 1 ? "it" : `all ${repair.fixes}`}</button>
                    )}
                </div>
            )}
            {!result.ok && result.empty && <p className="card-foot">{hint ?? result.error.message}</p>}
        </section>
    );
}
