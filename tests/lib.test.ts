import { parse as readYaml } from "yaml";
import { toTypeScript, typeName } from "../src/lib/typescript";
import { toYaml } from "../src/lib/yaml";
import { describe as group, expect, test } from "vitest";
import { findTables, toCsv, toTable } from "../src/lib/csv";
import { diff, diffRows, totalsOf } from "../src/lib/diff";
import { cutRange, describe, factsOf, nodeAt, pathText, preview, print } from "../src/lib/nodes";
import { drawMap, fill } from "../src/lib/map";
import { parse, type JsonNode } from "../src/lib/parse";
import { rowsOf, search } from "../src/lib/search";

const read = (text: string): JsonNode => {
    const result = parse(text);
    if (!result.ok) throw new Error(result.error.message);
    return result.node;
};
const problem = (text: string) => {
    const result = parse(text);
    if (result.ok) throw new Error("should have failed");
    return [result.error.message, text.slice(result.error.start, result.error.end)];
};
const repaired = (text: string) => {
    const result = parse(text, { repair: true });
    return result.ok ? print(result.node, { indent: "" }) : result.error.message;
};

// a small random JSON maker, always the same for the same seed
function maker(seed: number) {
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)]!;
    const text = () => Array.from({ length: Math.floor(random() * 6) }, () => pick(["a", '"', "\\", "\n", "അ", "😀", "/", "\u0001", " ", "}", ","])).join("");
    const value = (depth: number): unknown => {
        const kind = Math.floor(random() * (depth > 3 ? 5 : 8));
        if (kind === 0) return Math.floor(random() * 2000) - 1000;
        if (kind === 1) return (random() - 0.5) * 10 ** Math.floor(random() * 40 - 20);
        if (kind === 2) return random() < 0.5;
        if (kind === 3) return null;
        if (kind === 4) return text();
        if (kind < 7) return Object.fromEntries(Array.from({ length: Math.floor(random() * 5) }, () => [text() + "k", value(depth + 1)]));
        return Array.from({ length: Math.floor(random() * 5) }, () => value(depth + 1));
    };
    return { value: () => value(0), random };
}

group("parse", () => {
    test("agrees with JSON.parse on 2,000 random values", () => {
        const { value } = maker(5);
        for (let i = 0; i < 2000; i++) {
            const text = JSON.stringify(value(), null, i % 3);
            expect(JSON.parse(print(read(text)))).toEqual(JSON.parse(text));
            expect(print(read(text), { indent: "" })).toBe(JSON.stringify(JSON.parse(text)));
        }
    });

    test("agrees with JSON.parse on what is broken", () => {
        const { value, random } = maker(11);
        let broken = 0;
        for (let i = 0; i < 4000; i++) {
            const text = JSON.stringify(value());
            const at = Math.floor(random() * (text.length + 1));
            const changed = random() < 0.5 ? text.slice(0, at) + text.slice(at + 1) : text.slice(0, at) + '{}[],:"0-.e\\ntx'[Math.floor(random() * 15)] + text.slice(at);
            let valid = true;
            try { JSON.parse(changed); } catch { valid = false; }
            expect(parse(changed).ok, changed).toBe(valid);
            if (!valid) broken++;
        }
        expect(broken).toBeGreaterThan(1000);
    });

    test("knows where everything is", () => {
        const text = '{ "a": [1, "two"] }';
        const node = nodeAt(read(text), ["a", 1])!;
        expect(text.slice(node.start, node.end)).toBe('"two"');
    });

    test("keeps every digit and warns about long numbers", () => {
        const result = parse('{"id":9007199254740993,"price":1.50}');
        expect(result.ok && print(result.node, { indent: "" })).toBe('{"id":9007199254740993,"price":1.50}');
        expect(result.ok && result.warnings[0]!.message).toContain("9007199254740992");
    });

    test("warns about a key used twice", () => {
        const result = parse('{"a":1,"a":2}');
        expect(result.ok && result.warnings).toHaveLength(1);
    });

    test.each([
        ['{"a":1,}', "Remove this comma. Nothing comes after it.", ","],
        ["{'a':1}", "Use straight double quotes around text.", "'a'"],
        ["{a:1}", "Keys need double quotes around them.", "a"],
        ['{"a" 1}', "A colon is missing after this key.", '"a"'],
        ['{"a":1 "b":2}', "A comma is missing before this.", '"'],
        ['{"a":True}', "Write this as true.", "True"],
        ['{"a":undefined}', "JSON has no undefined. Use null.", "undefined"],
        ['{"a":007}', "Numbers can’t start with a zero. If it’s a code, put it in quotes.", "007"],
        ['["a', "This text never ends. Add a closing quote.", '"a'],
        ["[1,2", "The [ on line 1 is never closed. Add a ].", "["],
        ['{"a":[1}', "Expected ] here, to close the [ on line 1.", "}"],
        ["[1]]", "There’s one closing bracket too many.", "]"],
        ['{"a":}', "The value is missing here.", "}"],
        ["[1] // x", "JSON can’t have comments. Remove this one.", "// x"],
        ['["C:\\Users"]', "\\U isn’t allowed. For a backslash, write \\\\.", "\\U"],
    ])("explains %s", (text, message, marked) => expect(problem(text)).toEqual([message, marked]));

    test("does not crash on very deep nesting", () => expect(parse("[".repeat(50000)).ok).toBe(false));

    test.each([
        ["{'a': 'it\\'s', b: [1, 2,], /* note */ c: None}", '{"a":"it\'s","b":[1,2],"c":null}'],
        ['{"a": 1 "b": True // yes\n}', '{"a":1,"b":true}'],
        ['{"a": [1, 2', '{"a":[1,2]}'],
        ['{"a": {"b": 1]}', '{"a":{"b":1}}'],
        ["{“name”: “Anu”}", '{"name":"Anu"}'],
        ["[.5, +2, 01, 3.]", "[0.5,2,1,3]"],
        ['["C:\\Users"]', '["C:\\\\Users"]'],
        ["[1,,2]", "[1,2]"],
    ])("repairs %s", (text, fixed) => expect(repaired(text)).toBe(fixed));

    test("repair always ends with valid JSON or a message", () => {
        const { value, random } = maker(23);
        for (let i = 0; i < 3000; i++) {
            const text = JSON.stringify(value());
            const at = Math.floor(random() * (text.length + 1));
            const result = parse(text.slice(0, at) + "{}[],:\"'x"[Math.floor(random() * 9)] + text.slice(at + Math.floor(random() * 2)), { repair: true });
            if (result.ok) JSON.parse(print(result.node));
            else expect(result.error.message).not.toBe("");
        }
    });
});

group("nodes", () => {
    test("writes paths", () => expect(pathText(["users", 0, "first name", "city"])).toBe('users[0]["first name"].city'));
    test("sorts keys at every level", () => expect(print(read('{"b":{"d":1,"c":2},"a":3}'), { indent: "", sort: true })).toBe('{"a":3,"b":{"c":2,"d":1}}'));
    test("cuts any item and leaves valid JSON", () => {
        const text = '{ "a": 1, "b": [10, 20, 30], "c": 3 }';
        const cut = (path: (string | number)[]) => {
            const { from, to } = cutRange(read(text), path)!;
            return print(read(text.slice(0, from) + text.slice(to)), { indent: "" });
        };
        expect(cut(["a"])).toBe('{"b":[10,20,30],"c":3}');
        expect(cut(["c"])).toBe('{"a":1,"b":[10,20,30]}');
        expect(cut(["b", 0])).toBe('{"a":1,"b":[20,30],"c":3}');
        expect(cut(["b", 2])).toBe('{"a":1,"b":[10,20],"c":3}');
    });
    test("explains dates, links and colours", () => {
        const now = Date.UTC(2026, 11, 30);
        expect(describe(read('"2026-12-28T00:00:00Z"'), now)?.text).toBe("2 days ago");
        expect(describe(read("1798588800"), now)?.kind).toBe("date");
        expect(describe(read('"#00DB8B"'))?.kind).toBe("color");
        expect(describe(read('"https://a.in/x"'))?.kind).toBe("link");
        for (const other of ['"2026"', '"hello"', "12", "9999999999999", '"2026-99-99"']) expect(describe(read(other), now)).toBeNull();
    });
});

group("search", () => {
    const root = read('{"users":[{"name":"Anu","city":"Pala"},{"name":"Biju","city":"Kochi"}],"total":2,"nameless":null}');
    const rows = (text: string, where: "both" | "keys" | "values" = "both", kinds: JsonNode["type"][] = []) =>
        rowsOf(root, new Set(), 2, search(root, { text, where, kinds })).map((row) => pathText(row.path));
    test("shows matches with the way to them", () => expect(rows("biju")).toEqual(["", "users", "users[1]", "users[1].name"]));
    test("looks in keys only", () => expect(rows("name", "keys")).toEqual(["", "users", "users[0]", "users[0].name", "users[1]", "users[1].name", "nameless"]));
    test("filters by kind", () => expect(rows("", "both", ["number", "null"])).toEqual(["", "total", "nameless"]));
    test("opens and closes rows", () => {
        expect(rowsOf(root, new Set(), 1, null)).toHaveLength(4);
        expect(rowsOf(root, new Set(['["users"]']), 1, null)).toHaveLength(6);
    });
});

group("diff", () => {
    const compare = (a: string, b: string, matchById = true) => {
        const result = diff(read(a), read(b), { matchById });
        return { totals: totalsOf(result), rows: diffRows(result, false).slice(1).map(({ node }) => `${node.change} ${pathText(node.path)}`) };
    };
    test("ignores key order and 1 against 1.0", () => expect(compare('{"a":1,"b":2}', '{"b":2,"a":1.0}').rows).toEqual([]));
    test("tells long ids apart", () => expect(compare("[9007199254740993]", "[9007199254740992]").totals.changed).toBe(1));
    test("finds what changed", () => expect(compare('{"a":1,"b":{"c":2,"d":3},"e":4}', '{"a":1,"b":{"c":5,"d":3},"f":6}').rows).toEqual(["added f", "inside b", "changed b.c", "removed e"].sort((x, y) => ["inside b", "changed b.c", "added f", "removed e"].indexOf(x) - ["inside b", "changed b.c", "added f", "removed e"].indexOf(y))));
    test("follows list items by id", () => {
        const a = '[{"id":1,"n":"a"},{"id":2,"n":"b"},{"id":3,"n":"c"}]';
        const b = '[{"id":2,"n":"b"},{"id":3,"n":"x"},{"id":4,"n":"d"}]';
        expect(compare(a, b).totals).toEqual({ added: 1, removed: 1, changed: 1 });
        expect(compare(a, b, false).totals.changed).toBeGreaterThan(3);
        expect(diff(read(a), read(b)).children.map((child) => child.name)).toEqual(["id 1", "id 2", "id 3", "id 4"]);
    });
    test("says nothing when both are the same", () => {
        const { value } = maker(3);
        for (let i = 0; i < 300; i++) {
            const text = JSON.stringify(value());
            expect(diff(read(text), read(text)).change).toBe("same");
        }
    });
});

group("csv", () => {
    const table = (text: string) => toTable(findTables(read(text))[0]!.node);
    const options = { separator: ",", header: true, excel: false } as const;
    test("flattens objects and joins lists", () => expect(toCsv(table('{"rows":[{"a":1,"b":{"c":"x"}},{"a":2,"t":["p","q"]}]}'), options)).toBe("a,b.c,t\r\n1,x,\r\n2,,p; q\r\n"));
    test("quotes what needs quotes", () => expect(toCsv(table('[{"a":"x,y","b":"say \\"hi\\"","c":"two\\nlines"}]'), options)).toBe('a,b,c\r\n"x,y","say ""hi""","two\nlines"\r\n'));
    test("stops formulas for Excel, but not negative numbers", () => expect(toCsv(table('[{"a":"=1+1","b":-5,"c":"+91 90000 00001","d":"-2+cmd"}]'), { ...options, excel: true })).toBe("\uFEFFa,b,c,d\r\n'=1+1,-5,+91 90000 00001,'-2+cmd\r\n"));
    test("offers the list of objects before a longer plain list", () => expect(findTables(read('{"tags":[1,2,3,4],"users":[{"a":1}]}'))[0]!.path).toEqual(["users"]));
});

group("map", () => {
    test("the tiles cover the whole area and never overlap", () => {
        const area = { x: 10, y: 20, width: 900, height: 500 };
        const tiles = fill([1, 5, 2, 9, 1, 1, 30, 4, 4], area);
        expect(tiles.reduce((sum, one) => sum + one.width * one.height, 0)).toBeCloseTo(900 * 500, 3);
        tiles.forEach((a, index) => {
            expect(a.x).toBeGreaterThanOrEqual(10 - 1e-6);
            expect(a.x + a.width).toBeLessThanOrEqual(910 + 1e-6);
            expect(a.y + a.height).toBeLessThanOrEqual(520 + 1e-6);
            for (const b of tiles.slice(index + 1)) {
                const wide = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
                const high = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
                expect(Math.min(wide, high)).toBeLessThan(1e-6);
            }
        });
    });

    test("a long list is drawn 60 at a time", () => {
        const list = read(JSON.stringify(Array.from({ length: 500 }, (_, id) => ({ id }))));
        const first = drawMap(list, [], 900, 600);
        expect(first.filter((tile) => tile.kind === "box")).toHaveLength(60);
        expect(first.find((tile) => tile.kind === "more")?.hidden).toBe(440);
        expect(drawMap(list, [], 900, 600, 480).filter((tile) => tile.kind === "box").map((tile) => tile.key)).toEqual(Array.from({ length: 20 }, (_, index) => 480 + index));
    });

    test("empty files and tiny screens are fine", () => {
        expect(drawMap(read("{}"), [], 900, 600)).toEqual([]);
        expect(drawMap(read("[1,2]"), [], 0, 0)).toEqual([]);
        expect(drawMap(read("5"), [], 900, 600)).toEqual([]);
    });
});

test("kinds are counted and closed rows say what is inside", () => {
    const node = read('{"id":7,"name":"Anu","tags":["a","b"],"ok":true}');
    expect(factsOf(node).kinds).toEqual({ string: 3, number: 1, boolean: 1, null: 0, object: 0, array: 1 });
    expect(preview(node)).toBe("id: 7, name: Anu, ok: true");
});

group("TypeScript", () => {
    test("keys that only some items have are optional, and mixed values become unions", () => {
        const code = toTypeScript(read('{"orders":[{"id":1,"note":"x","by":{"name":"A"}},{"id":"2","by":null,"tags":[]},{"id":3,"by":{"name":"B"},"tags":["a",1]}],"first-name":"a"}'), "api response");
        expect(code).toBe(`export interface ApiResponse {
    orders: Order[];
    "first-name": string;
}

export interface Order {
    id: number | string;
    note?: string;
    by: By | null;
    tags?: (string | number)[];
}

export interface By {
    name: string;
}
`);
    });

    test("lists, single values and clashing names", () => {
        expect(toTypeScript(read('[{"a":1}]'))).toBe("export type Root = RootItem[];\n\nexport interface RootItem {\n    a: number;\n}\n");
        expect(toTypeScript(read("[]"))).toBe("export type Root = unknown[];\n");
        expect(toTypeScript(read("5"))).toBe("export type Root = number;\n");
        const code = toTypeScript(read('{"a":{"item":{"x":1}},"b":{"item":{"y":1}},"root":{"z":1}}'));
        expect(code).toContain("item: Item;");
        expect(code).toContain("item: Item2;");
        expect(typeName("placed_at")).toBe("PlacedAt");
        expect(typeName("2fa")).toBe("Type2fa");
        expect(typeName("date")).toBe("DateData");
    });
});

group("YAML", () => {
    test("a real YAML reader gets the same data back", () => {
        const texts = ['{"a":"no","b":"yes ","c":"12","d":"2026-12-30","e":"x: y","f":"# hi","g":"","h":"മലയാളം","i":"a\\nb","j":"- x","k":null,"l":true,"m":1.5e3,"n":-0.5}', "[]", "{}", "5", '"no"', "[[1,2],[[3]],[]]", '[{"a":[{"b":1,"c":[1,{"d":{}}]}],"":1,"true":2}]', '{"a":{"b":{"c":[{"d":1},{"d":2,"e":{"f":3}}]}}}'];
        for (const text of texts) expect(readYaml(toYaml(read(text)))).toEqual(JSON.parse(text));
    });

    test("300 random files", () => {
        let seed = 7;
        const next = (limit: number) => (seed = (seed * 48271) % 2147483647) % limit;
        const words = ["no", "~", "null", "a b", " x", "x ", "1", "0x1F", ".5", "+1", "a:", "a: b", "a #b", "@x", "%y", "'q", '"', "\\", "\t", "é", "=", "<<", "2001-01-01", "a/b", "ok", "1_000", "e", "_"];
        const make = (depth: number): unknown => {
            const kind = next(depth > 3 ? 4 : 6);
            if (kind < 2) return words[next(words.length)];
            if (kind === 2) return next(1000) / 8;
            if (kind === 3) return [true, false, null][next(3)];
            if (kind === 4) return Array.from({ length: next(4) }, () => make(depth + 1));
            return Object.fromEntries(Array.from({ length: next(4) }, () => [words[next(words.length)]!, make(depth + 1)]));
        };
        for (let count = 0; count < 300; count++) {
            const value = make(0);
            expect(readYaml(toYaml(read(JSON.stringify(value))), { merge: false })).toEqual(value);
        }
    });
});
