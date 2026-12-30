import { useEffect, useRef, useState } from "react";
import { Icon, Tick, type IconName } from "./Icon";

export type View = "explore" | "compare" | "convert";
const VIEWS: [View, string, IconName][] = [["explore", "Explore", "code"], ["compare", "Compare", "swap"], ["convert", "Convert", "convert"]];

export interface ExportItem { label: string; about: string; icon: IconName; run(): void }

interface Props {
    view: View;
    onView(view: View): void;
    fileName: string;
    onRename(name: string): void;
    saved: "saving" | "saved" | "failed";
    dark: boolean;
    onDark(dark: boolean): void;
    onOpen(): void;
    items: ExportItem[];
}

function ExportMenu({ items }: { items: ExportItem[] }) {
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        box.current?.querySelector<HTMLElement>(".menu-item")?.focus();
        const away = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
        const key = (event: KeyboardEvent) => {
            const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
            if (event.key === "Escape") {
                setOpen(false);
                box.current?.querySelector("button")?.focus();
            } else if (step) {
                event.preventDefault();
                const all = [...box.current!.querySelectorAll<HTMLElement>(".menu-item")];
                all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length]?.focus();
            }
        };
        addEventListener("pointerdown", away);
        addEventListener("keydown", key);
        return () => {
            removeEventListener("pointerdown", away);
            removeEventListener("keydown", key);
        };
    }, [open]);
    return (
        <div className="export" ref={box}>
            <button className="btn-main" type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="download" /><span className="export-word">Export</span><Icon name="down" /></button>
            {open && (
                <div className="menu" role="menu">
                    {items.map((item) => <button key={item.label} className="menu-item" type="button" role="menuitem" onClick={() => { setOpen(false); item.run(); }}><Icon name={item.icon} /><span><b>{item.label}</b>{item.about}</span></button>)}
                </div>
            )}
        </div>
    );
}

export function Header({ view, onView, fileName, onRename, saved, dark, onDark, onOpen, items }: Props) {
    return (
        <header className="header">
            <a className="logo" href="./">
                <svg className="logo-mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M11 5q-5 0-5 5 0 6-4 6 4 0 4 6t5 5M21 5q5 0 5 5 0 6 4 6-4 0-4 6t-5 5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" /></svg>
                JSON Studio
            </a>
            <div className="file">
                <Icon name="file" />
                <input
                    key={fileName}
                    className="file-name"
                    aria-label="File name"
                    title="Rename the file"
                    defaultValue={fileName}
                    spellCheck={false}
                    size={Math.min(28, fileName.length)}
                    onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                    onBlur={(event) => {
                        const name = event.target.value.trim().replace(/[\\/:*?"<>|]/g, "").replace(/\.json$/i, "");
                        event.target.value = name ? name + ".json" : fileName;
                        if (name) onRename(name + ".json");
                    }}
                />
                <span className="saved" title={saved === "failed" ? "This file is too big for the browser to keep. Download it before you close the tab." : "Kept in this tab until you close it. Nothing is uploaded."}>{saved === "failed" ? "Not saved" : <><Tick />{saved === "saved" ? "Saved" : "Saving"}</>}</span>
            </div>
            <nav className="views" aria-label="Tools">
                {VIEWS.map(([name, label, icon]) => <button key={name} className="view" type="button" aria-current={view === name ? "page" : undefined} onClick={() => onView(name)}><Icon name={icon} />{label}</button>)}
            </nav>
            <div className="header-end">
                <button className="round-button" type="button" title={dark ? "Light mode" : "Dark mode"} aria-label={dark ? "Light mode" : "Dark mode"} onClick={() => onDark(!dark)}><Icon name={dark ? "sun" : "moon"} /></button>
                <button className="btn-plain" type="button" onClick={onOpen}><Icon name="folder" /><span className="open-word">Open File</span></button>
                <ExportMenu items={items} />
            </div>
        </header>
    );
}
