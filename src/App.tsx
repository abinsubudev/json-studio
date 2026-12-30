import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { EditorHandle } from "./components/Editor";
import { Compare } from "./components/Compare";
import { Convert } from "./components/Convert";
import { Explore } from "./components/Explore";
import { Footer } from "./components/Footer";
import { Header, type ExportItem, type View } from "./components/Header";
import { copyText, readDark, readSaved, save, saveDark, saveFile } from "./lib/files";
import { print } from "./lib/nodes";
import { parse } from "./lib/parse";
import { SAMPLE, SAMPLE_CHANGED } from "./sample";

export type Say = (message: string, undo?: () => void) => void;

export type Indent = "  " | "    " | "\t";

const viewInLink = (): View => {
    const name = location.hash.slice(1);
    return name === "compare" || name === "convert" ? name : "explore";
};

export function App() {
    const [start] = useState(() => readSaved() ?? { text: SAMPLE, after: SAMPLE_CHANGED, fileName: "orders.json" });
    const [view, setView] = useState<View>(viewInLink);
    const [text, setText] = useState(start.text);
    const [after, setAfter] = useState(start.after);
    const [fileName, setFileName] = useState(start.fileName);
    const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null);
    const [dropping, setDropping] = useState(false);
    const [indent, setIndent] = useState<Indent>("  ");
    const [saved, setSaved] = useState<"saving" | "saved" | "failed">("saved");
    const [dark, setDark] = useState(readDark);
    const editor = useRef<EditorHandle>(null);
    const afterEditor = useRef<EditorHandle>(null);
    const picker = useRef<HTMLInputElement>(null);

    // typing stays smooth in big files: the reading happens just after
    const quietText = useDeferredValue(text);
    const quietAfter = useDeferredValue(after);
    const result = useMemo(() => parse(quietText), [quietText]);

    const say = useCallback<Say>((message, undo) => setToast({ message, undo }), []);
    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(null), toast.undo ? 7000 : 3000);
        return () => clearTimeout(timer);
    }, [toast]);

    useEffect(() => {
        setSaved("saving");
        const timer = setTimeout(() => setSaved(save({ text, after, fileName }) ? "saved" : "failed"), 400);
        return () => clearTimeout(timer);
    }, [text, after, fileName]);

    const go = (next: View) => {
        setView(next);
        history.replaceState(null, "", "#" + next);
    };
    useEffect(() => {
        const follow = () => setView(viewInLink());
        addEventListener("hashchange", follow);
        return () => removeEventListener("hashchange", follow);
    }, []);

    const openFile = useCallback(async (file: File | undefined) => {
        if (!file) return;
        if (file.size > 30e6) return say("That file is over 30 MB, which is too big to edit in a browser.");
        const content = (await file.text()).replace(/^\uFEFF/, "");
        // on Compare, a dropped file is the new version
        if (viewInLink() === "compare") afterEditor.current?.setText(content);
        else {
            setText(content);
            editor.current?.setText(content);
            setFileName(file.name.replace(/\.\w+$/, "") + ".json");
        }
        say(`Opened ${file.name}.`);
    }, [say]);

    useEffect(() => {
        let depth = 0;
        const files = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;
        const enter = (event: DragEvent) => { if (files(event)) { depth++; setDropping(true); } };
        const leave = (event: DragEvent) => { if (files(event) && --depth <= 0) setDropping(false); };
        const over = (event: DragEvent) => { if (files(event)) event.preventDefault(); };
        const drop = (event: DragEvent) => {
            if (!files(event)) return;
            event.preventDefault();
            event.stopPropagation();
            depth = 0;
            setDropping(false);
            void openFile(event.dataTransfer?.files[0]);
        };
        addEventListener("dragenter", enter);
        addEventListener("dragleave", leave);
        addEventListener("dragover", over);
        addEventListener("drop", drop, true);
        return () => {
            removeEventListener("dragenter", enter);
            removeEventListener("dragleave", leave);
            removeEventListener("dragover", over);
            removeEventListener("drop", drop, true);
        };
    }, [openFile]);

    const download = () => { saveFile(text, fileName, "application/json"); say(`Saved ${fileName}.`); };
    const items: ExportItem[] = [
        { label: "Download JSON", about: fileName, icon: "download", run: download },
        {
            label: "Download minified", about: "One line, as small as it gets", icon: "minify", run: () => {
                if (!result.ok) return say("Fix the error first, then try again.");
                const name = fileName.replace(/\.json$/i, "") + ".min.json";
                saveFile(print(result.node, { indent: "" }), name, "application/json");
                say(`Saved ${name}.`);
            },
        },
        { label: "Copy JSON", about: "The whole file", icon: "copy", run: async () => say(await copyText(text) ? "Copied." : "Your browser blocked copying.") },
        { label: "CSV, TypeScript or YAML", about: "Opens Convert", icon: "convert", run: () => go("convert") },
    ];

    // Ctrl S saves the file, as it does everywhere else
    const latest = useRef(download);
    latest.current = download;
    useEffect(() => {
        const listen = (event: KeyboardEvent) => {
            if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.key.toLowerCase() !== "s") return;
            event.preventDefault();
            latest.current();
        };
        addEventListener("keydown", listen);
        return () => removeEventListener("keydown", listen);
    }, []);

    return (
        <div className={`app${dark ? " is-dark" : ""}`}>
            <Header view={view} onView={go} fileName={fileName} onRename={setFileName} saved={saved} dark={dark} onDark={(next) => { setDark(next); saveDark(next); }} onOpen={() => picker.current?.click()} items={items} />
            <input ref={picker} type="file" accept=".json,.txt,.geojson,.webmanifest,application/json" hidden onChange={(event) => { void openFile(event.target.files?.[0]); event.target.value = ""; }} />

            <main className="main">
                {view === "explore" && <Explore text={text} result={result} onChange={setText} editor={editor} fileName={fileName} indent={indent} onIndent={setIndent} say={say} />}
                {view === "compare" && <Compare before={text} after={quietAfter} beforeResult={result} onBefore={setText} onAfter={setAfter} beforeEditor={editor} afterEditor={afterEditor} indent={indent} say={say} />}
                {view === "convert" && <Convert text={text} result={result} onChange={setText} editor={editor} fileName={fileName} indent={indent} say={say} />}
            </main>
            <Footer />

            {dropping && <div className="drop">Drop the file to open it</div>}
            <div className="toast-area" role="status">
                {toast && <div className="toast-box">{toast.message}{toast.undo && <button className="toast-undo" type="button" onClick={() => { toast.undo?.(); setToast(null); }}>Undo</button>}</div>}
            </div>
        </div>
    );
}
