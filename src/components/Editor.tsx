import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { defaultKeymap, history, historyKeymap, indentWithTab, undo } from "@codemirror/commands";
import { json } from "@codemirror/lang-json";
import { bracketMatching, foldGutter, foldKeymap, HighlightStyle, indentOnInput, syntaxHighlighting } from "@codemirror/language";
import { setDiagnostics } from "@codemirror/lint";
import { EditorState, StateEffect, StateField } from "@codemirror/state";
import { Decoration, drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers, type DecorationSet } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import type { Note } from "../lib/parse";

export interface EditorHandle {
    replace(from: number, to: number, text: string): void;
    setText(text: string): void;
    undo(): void;
    reveal(from: number, to: number, focus?: boolean): void;
    mark(from: number, to: number): void;
    find(words: string, step: number): { at: number; total: number };
}

interface Props {
    ref?: Ref<EditorHandle>;
    label: string;
    text: string;
    onChange(text: string): void;
    onCursor?(place: number): void;
    error: Note | null;
    warnings?: Note[];
}

// The colours are in styles.css, once for light and once for dark
const colors = HighlightStyle.define([
    { tag: tags.propertyName, class: "code-key" },
    { tag: tags.string, class: "code-string" },
    { tag: tags.number, class: "code-number" },
    { tag: tags.bool, class: "code-boolean" },
    { tag: tags.null, class: "code-null" },
]);

// The piece of code that belongs to the tree row under the pointer
const setMark = StateEffect.define<{ from: number; to: number } | null>();
const markField = StateField.define<DecorationSet>({
    create: () => Decoration.none,
    update(marks, change) {
        for (const effect of change.effects) {
            if (effect.is(setMark)) return effect.value ? Decoration.set(Decoration.mark({ class: "cm-marked" }).range(effect.value.from, effect.value.to)) : Decoration.none;
        }
        return change.docChanged ? Decoration.none : marks;
    },
    provide: (field) => EditorView.decorations.from(field),
});

export function Editor({ ref, label, text, onChange, onCursor, error, warnings = [] }: Props) {
    const box = useRef<HTMLDivElement>(null);
    const view = useRef<EditorView>(null);
    const events = useRef({ onChange, onCursor });
    events.current = { onChange, onCursor };

    useEffect(() => {
        const editor = new EditorView({
            parent: box.current!,
            state: EditorState.create({
                doc: text,
                extensions: [
                    lineNumbers(), foldGutter(), history(), drawSelection(), indentOnInput(), bracketMatching(), highlightActiveLine(), highlightActiveLineGutter(),
                    json(), syntaxHighlighting(colors), markField,
                    keymap.of([...defaultKeymap, ...historyKeymap, ...foldKeymap, indentWithTab]),
                    EditorView.contentAttributes.of({ "aria-label": label, spellcheck: "false" }),
                    EditorView.updateListener.of((update) => {
                        if (update.docChanged) events.current.onChange(update.state.doc.toString());
                        if (update.selectionSet && update.view.hasFocus) events.current.onCursor?.(update.state.selection.main.head);
                    }),
                ],
            }),
        });
        view.current = editor;
        return () => editor.destroy();
        // the editor keeps its own copy of the text after this, so it is only made once
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        const editor = view.current;
        if (!editor) return;
        const size = editor.state.doc.length;
        const place = (note: Note, severity: "error" | "warning") => ({ from: Math.min(note.start, size), to: Math.min(Math.max(note.end, note.start), size), severity, message: note.message });
        editor.dispatch(setDiagnostics(editor.state, [...(error ? [place(error, "error")] : []), ...warnings.slice(0, 200).map((note) => place(note, "warning"))]));
    }, [error, warnings]);

    useImperativeHandle(ref, () => {
        const reveal = (from: number, to: number, focus = false) => {
            const editor = view.current;
            if (!editor) return;
            const size = editor.state.doc.length;
            const range = { from: Math.min(from, size), to: Math.min(to, size) };
            editor.dispatch({
                selection: { anchor: range.from },
                effects: [EditorView.scrollIntoView(range.from, { y: "center" }), setMark.of(range.to > range.from ? range : null)],
            });
            if (focus) editor.focus();
        };
        return {
            reveal,
            replace(from, to, insert) {
                view.current?.dispatch({ changes: { from, to, insert }, userEvent: "input" });
            },
            setText(insert) {
                const editor = view.current;
                editor?.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert }, selection: { anchor: 0 }, scrollIntoView: true, userEvent: "input" });
            },
            undo() {
                if (view.current) undo(view.current);
            },
            mark(from, to) {
                const size = view.current?.state.doc.length ?? 0;
                view.current?.dispatch({ effects: setMark.of(to > from && to <= size ? { from, to } : null) });
            },
            // step 0 stays on the match at the cursor, 1 goes to the next one and -1 back
            find(words, step) {
                const editor = view.current;
                const places: number[] = [];
                const wanted = words.toLowerCase();
                if (editor && wanted) {
                    const all = editor.state.doc.toString().toLowerCase();
                    for (let at = all.indexOf(wanted); at >= 0; at = all.indexOf(wanted, at + wanted.length)) places.push(at);
                }
                if (!editor || !places.length) {
                    editor?.dispatch({ effects: setMark.of(null) });
                    return { at: 0, total: 0 };
                }
                const cursor = editor.state.selection.main.head;
                const ahead = places.findIndex((place) => (step > 0 ? place > cursor : place >= cursor));
                const index = step < 0 ? (places.findLastIndex((place) => place < cursor) + places.length) % places.length : Math.max(0, ahead);
                const next = step < 0 && !places.some((place) => place < cursor) ? places.length - 1 : index;
                reveal(places[next]!, places[next]! + wanted.length);
                return { at: next + 1, total: places.length };
            },
        };
    }, []);

    return <div className="editor" ref={box} />;
}
