export async function copyText(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}

export function saveFile(text: string, name: string, type: string) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Kept for this tab only, because API responses often hold private data.
const KEY = "json-studio";

export interface Saved {
    text: string;
    after: string;
    fileName: string;
}

export function readSaved(): Saved | null {
    try {
        const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Saved | null;
        return typeof saved?.text === "string" && typeof saved.after === "string" && typeof saved.fileName === "string" ? saved : null;
    } catch {
        return null;
    }
}

export function save(saved: Saved): boolean {
    try {
        sessionStorage.setItem(KEY, JSON.stringify(saved));
        return true;
    } catch {
        return false; // too big or blocked: the page still works, it just won't survive a refresh
    }
}

export function readDark(): boolean {
    try {
        return localStorage.getItem("json-studio-theme") === "dark";
    } catch {
        return false;
    }
}

export function saveDark(dark: boolean) {
    try {
        localStorage.setItem("json-studio-theme", dark ? "dark" : "light");
    } catch {
        // the choice just lasts until the page is closed
    }
}
