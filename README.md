# JSON Studio

A JSON viewer and editor for people who work with APIs. Paste a response, read it as a tree or a map, fix it, compare it with another version, or convert it to CSV, TypeScript or YAML. Everything runs in the browser and nothing is uploaded.

Live: https://abinsubudev.github.io/json-studio/

## What it does

- **Format, minify, sort keys**, with undo
- **Errors in plain English**, on the right line, with a button that fixes common slips: single quotes, trailing commas, comments, bare keys, Python's `True` and `None`, brackets that were never closed
- **Tree** with keyboard control. Edit a value, remove an item, copy a value or its path (`orders[1].total`). Timestamps show as dates and hex colours show the colour
- **Map** that draws the whole file as boxes inside boxes, so you can see its shape before reading it. Click a group to go inside
- **Search and filter** by key, value or type
- **Compare** two versions. List items are matched by `id`, so one deleted row doesn't make every row after it look changed. Step through the differences one by one
- **Convert** to
  - **CSV**, from any list, with nested objects as `customer.name` columns and an Excel-friendly option
  - **TypeScript** types. Every item of a list is read, so a key that only some items have becomes optional
  - **YAML**, with quotes kept around text that YAML would misread, such as `no` or `2026-12-30`
- **Dark mode**

Press `/` to search and `Ctrl S` to download.

## The interesting part

`JSON.parse` gives you values and nothing else, so I wrote a parser (`src/lib/parse.ts`) that keeps the position of everything. Most features come from that:

- Pointing at a tree row lights up its code, and the cursor in the code selects the tree row
- An edit in the tree changes only those characters, so the rest of the file keeps its formatting and undo works
- Error messages know which bracket on which line was never closed
- Numbers keep every digit. `JSON.parse` turns `9007199254740993` into `9007199254740992` without telling you. This shows a warning instead

The tests run it against `JSON.parse` with 2,000 random files and 4,000 broken ones, and both have to agree every time. The YAML output is read back by a real YAML parser.

The map is my own layout too (`src/lib/map.ts`). It fills the space in reading order, keeps tiles wide enough for words, and draws long lists 60 items at a time.

The tree only draws the rows on screen. A 3.7 MB file with 30,000 records opens in under a second on my test machine.

## Stack

React, TypeScript and Vite. The code editor is CodeMirror 6 with my own theme. Bootstrap is used for `row` and `col` only. Fonts are Geist and JetBrains Mono, under the SIL Open Font License (`src/fonts/OFL.txt`).

```
npm install
npm run dev
npm test
npm run build   # writes docs/, which GitHub Pages serves
```

## Good to know

- Your text is kept in this browser tab until you close it, because API responses often hold private data
- Files over 30 MB are refused
- In a CSV, a list inside a row is joined with `; ` if it holds plain values, and kept as JSON if it holds objects
