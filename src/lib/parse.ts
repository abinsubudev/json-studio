// A JSON parser that remembers where everything is.
// JSON.parse gives back values only. The tree, the edits and the error messages all need positions,
// and large numbers have to keep every digit, so this one builds a tree of nodes instead.

export type JsonNode = ObjectNode | ArrayNode | StringNode | NumberNode | BooleanNode | NullNode;

interface Place {
    start: number;
    end: number;
}

export interface Entry {
    key: string;
    keyStart: number;
    value: JsonNode;
}

export interface ObjectNode extends Place { type: "object"; entries: Entry[] }
export interface ArrayNode extends Place { type: "array"; items: JsonNode[] }
export interface StringNode extends Place { type: "string"; value: string }
export interface NumberNode extends Place { type: "number"; raw: string }
export interface BooleanNode extends Place { type: "boolean"; value: boolean }
export interface NullNode extends Place { type: "null" }

export interface Note extends Place {
    message: string;
}

export type ParseResult =
    | { ok: true; node: JsonNode; warnings: Note[]; fixes: number }
    | { ok: false; error: Note; empty: boolean };

const MAX_DEPTH = 1500;
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const LOOSE_NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
const WORD = /[\p{L}_$][\p{L}\p{N}_$-]*/uy;
const ESCAPES: Record<string, string> = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
const WORDS: Record<string, string> = { true: "true", false: "false", null: "null", True: "true", False: "false", TRUE: "true", FALSE: "false", None: "null", NULL: "null", Null: "null", undefined: "null", NaN: "null", Infinity: "null", nil: "null" };
const QUOTES: Record<string, string> = { '"': '"', "'": "'", "`": "`", "“": "”", "”": "”", "‘": "’", "’": "’" };

class Problem extends Error {
    constructor(message: string, readonly start: number, readonly end: number) {
        super(message);
    }
}

// With repair on, common slips are corrected instead of reported: single quotes, comments,
// trailing and missing commas, bare keys, Python words, and brackets that were never closed.
export function parse(text: string, { repair = false } = {}): ParseResult {
    let at = 0;
    let fixes = 0;
    const warnings: Note[] = [];

    const fail = (message: string, start = at, end = Math.max(start + 1, at)): never => {
        throw new Problem(message, start, Math.min(end, Math.max(text.length, start)));
    };

    const lineOf = (place: number) => text.slice(0, place).split("\n").length;

    function skip() {
        for (;;) {
            while (at < text.length && /[\s\uFEFF]/.test(text[at]!)) at++;
            const two = text.slice(at, at + 2);
            if (two !== "//" && two !== "/*" && text[at] !== "#") return;
            const start = at;
            const end = two === "/*" ? text.indexOf("*/", at + 2) : text.indexOf("\n", at);
            at = end < 0 ? text.length : two === "/*" ? end + 2 : end;
            if (!repair) fail("JSON can’t have comments. Remove this one.", start, at);
            fixes++;
        }
    }

    function word(): string {
        WORD.lastIndex = at;
        return WORD.exec(text)?.[0] ?? "";
    }

    function string(): string {
        const start = at;
        const open = text[at]!;
        const close = QUOTES[open]!;
        if (open !== '"') {
            if (!repair) {
                const end = text.indexOf(close, at + 1);
                fail("Use straight double quotes around text.", start, end < 0 ? start + 1 : end + 1);
            }
            fixes++;
        }
        at++;
        let value = "";
        for (;;) {
            const letter = text[at];
            if (letter === undefined || (letter === "\n" && !(repair && text.indexOf(close, at) > 0))) {
                if (!repair) fail("This text never ends. Add a closing quote.", start, at);
                fixes++;
                return value;
            }
            if (letter === close) {
                at++;
                return value;
            }
            if (letter === "\\") {
                const next = text[at + 1] ?? "";
                if (next === "u") {
                    const code = text.slice(at + 2, at + 6);
                    if (/^[\da-f]{4}$/i.test(code)) {
                        value += String.fromCharCode(parseInt(code, 16));
                        at += 6;
                        continue;
                    }
                    if (!repair) fail("\\u needs four digits after it, like \\u0041.", at, at + 2 + code.length);
                } else if (next in ESCAPES) {
                    value += ESCAPES[next];
                    at += 2;
                    continue;
                } else if (!repair) fail(`\\${next} isn’t allowed. For a backslash, write \\\\.`, at, at + 2);
                fixes++;
                // \' means a quote. Anything else was probably meant as a backslash, as in C:\Users
                value += next === close || next === "'" ? next : "\\" + next;
                at += 2;
                continue;
            }
            if (letter < " ") {
                if (!repair) fail(letter === "\t" ? "A tab inside text has to be written as \\t." : "This character has to be escaped inside text.", at, at + 1);
                fixes++;
            }
            value += letter;
            at++;
        }
    }

    function number(): NumberNode {
        const start = at;
        NUMBER.lastIndex = at;
        const strict = NUMBER.exec(text)?.[0] ?? "";
        LOOSE_NUMBER.lastIndex = at;
        const loose = LOOSE_NUMBER.exec(text)?.[0] ?? "";
        if (strict && strict.length >= loose.length) {
            at += strict.length;
            if (/^-?\d{16,}$/.test(strict) && !Number.isSafeInteger(Number(strict))) {
                warnings.push({ message: `JavaScript would read ${strict} as ${BigInt(Number(strict))}. Send long ids as text.`, start, end: at });
            }
            return { type: "number", raw: strict, start, end: at };
        }
        if (!loose) return fail("A number is missing after this minus sign.");
        at += loose.length;
        if (!repair) {
            if (loose.startsWith("+")) fail("Numbers can’t start with a plus sign.", start, at);
            if (/^-?0\d/.test(loose)) fail("Numbers can’t start with a zero. If it’s a code, put it in quotes.", start, at);
            fail(/^[+-]?\./.test(loose) ? "Put a 0 before the decimal point." : "A digit is missing after the decimal point.", start, at);
        }
        fixes++;
        // 0042 is more likely to be a code than the number 42, but it was typed as a number, so it stays one
        const fixed = loose.replace(/^\+/, "").replace(/^(-?)0+(?=\d)/, "$1").replace(/^(-?)\./, "$10.").replace(/\.(?=$|e)/i, "");
        return { type: "number", raw: fixed, start, end: at };
    }

    function value(depth: number): JsonNode {
        skip();
        const start = at;
        const letter = text[at];
        if (depth > MAX_DEPTH) fail("This is nested too deeply to show.");
        if (letter === undefined) return fail("The value is missing here.", Math.max(0, text.trimEnd().length - 1), text.length);
        if (letter === "{") return object(depth);
        if (letter === "[") return array(depth);
        if (letter in QUOTES) return { type: "string", value: string(), start, end: at };
        if (/[-+.\d]/.test(letter)) return number();

        const found = word();
        const meaning = Object.hasOwn(WORDS, found) ? WORDS[found]! : "";
        at += found.length;
        if (meaning && (repair || found === meaning)) {
            if (found !== meaning) fixes++;
            return meaning === "null" ? { type: "null", start, end: at } : { type: "boolean", value: meaning === "true", start, end: at };
        }
        if (meaning) fail(/^(undefined|NaN|Infinity)$/.test(found) ? `JSON has no ${found}. Use null.` : `Write this as ${meaning}.`, start, at);
        if (found) {
            if (!repair) fail("Text needs double quotes around it.", start, at);
            fixes++;
            return { type: "string", value: found, start, end: at };
        }
        at = start;
        return fail(/[,}\]:]/.test(letter) ? "The value is missing here." : `This ${letter} doesn’t belong here.`, start, start + 1);
    }

    // The part that objects and lists share: items, commas between them, and a closing bracket.
    function list(open: number, close: "}" | "]", item: () => void) {
        at++;
        let comma = -1;
        for (let first = true; ; first = false) {
            skip();
            if (text[at] === close) {
                if (comma >= 0) {
                    if (!repair) fail("Remove this comma. Nothing comes after it.", comma, comma + 1);
                    fixes++;
                }
                at++;
                return;
            }
            if (at >= text.length || /[}\]]/.test(text[at]!)) {
                const line = lineOf(open);
                if (!repair) {
                    fail(at < text.length ? `Expected ${close} here, to close the ${text[open]} on line ${line}.` : `The ${text[open]} on line ${line} is never closed. Add a ${close}.`,
                        at < text.length ? at : open, at < text.length ? at + 1 : open + 1);
                }
                fixes++;
                return; // the wrong bracket is left for whoever opened it
            }
            if (!first && comma < 0) {
                if (!repair) fail("A comma is missing before this.", at, at + 1);
                fixes++;
            }
            while (text[at] === ",") {
                if (!repair) fail(first ? "Remove this comma. Nothing comes before it." : "There’s an extra comma here.", at, at + 1);
                fixes++;
                at++;
                skip();
            }
            if (text[at] === close) continue;
            item();
            skip();
            comma = -1;
            if (text[at] === ",") comma = at++;
        }
    }

    function object(depth: number): ObjectNode {
        const start = at;
        const entries: Entry[] = [];
        const seen = new Set<string>();
        list(start, "}", () => {
            const keyStart = at;
            let key: string;
            if (text[at]! in QUOTES) key = string();
            else {
                LOOSE_NUMBER.lastIndex = at;
                key = word() || LOOSE_NUMBER.exec(text)?.[0] || "";
                if (!key) fail("A key in double quotes should be here.", at, at + 1);
                at += key.length;
                if (!repair) fail("Keys need double quotes around them.", keyStart, at);
                fixes++;
            }
            const keyEnd = at;
            skip();
            if (text[at] === ":") at++;
            else if (repair && text[at] === "=") {
                at++;
                fixes++;
            } else fail("A colon is missing after this key.", keyStart, keyEnd);
            if (seen.has(key)) warnings.push({ message: `“${key}” is here twice. Most programs keep only the last one.`, start: keyStart, end: keyEnd });
            seen.add(key);
            entries.push({ key, keyStart, value: value(depth + 1) });
        });
        return { type: "object", entries, start, end: at };
    }

    function array(depth: number): ArrayNode {
        const start = at;
        const items: JsonNode[] = [];
        list(start, "]", () => { items.push(value(depth + 1)); });
        return { type: "array", items, start, end: at };
    }

    try {
        skip();
        if (at >= text.length) return { ok: false, empty: true, error: { message: "Paste some JSON to start.", start: 0, end: 0 } };
        const node = value(0);
        skip();
        if (at < text.length) {
            if (!repair) fail(/[}\]]/.test(text[at]!) ? "There’s one closing bracket too many." : "The JSON ended before this. Only one value is allowed.", at, at + 1);
            if (/^[\s}\],;]*$/.test(text.slice(at))) fixes++;
            else fail("The JSON ended before this. Only one value is allowed.", at, at + 1);
        }
        return { ok: true, node, warnings, fixes };
    } catch (problem) {
        if (!(problem instanceof Problem)) throw problem;
        return { ok: false, empty: false, error: { message: problem.message, start: problem.start, end: problem.end } };
    }
}
