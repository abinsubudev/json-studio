import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { drawMap, hasRoom, type Tile } from "../lib/map";
import { describe, idOf, isBranch, nodeAt, pathText, preview, sizeOf, type Path } from "../lib/nodes";
import type { JsonNode } from "../lib/parse";
import type { Found } from "../lib/search";
import { Icon } from "./Icon";

interface Props {
    root: JsonNode;
    selected: string;
    found: Found | null;
    onSelect(path: Path, from: number, node: JsonNode): void;
    onHover(from: number, to: number): void;
}

const plain = (node: JsonNode) => (node.type === "string" ? node.value || "empty text" : node.type === "number" ? node.raw : node.type === "boolean" ? String(node.value) : "null");
const count = (node: JsonNode) => `${sizeOf(node).toLocaleString("en-IN")} ${node.type === "object" ? (sizeOf(node) === 1 ? "key" : "keys") : sizeOf(node) === 1 ? "item" : "items"}`;

const closed = (tile: Tile) => tile.kind === "box" && !hasRoom(tile);

function TileFace({ tile }: { tile: Tile }) {
    const { node, width, height } = tile;
    if (tile.kind === "more") return <span className="tile-key">{tile.hidden.toLocaleString("en-IN")} more</span>;
    if (width < 44 || height < 24) return null;
    // a list item is easier to know by what is in it than by its number
    if (tile.kind === "box") return <><span className="tile-key">{String(tile.key)}</span>{(width > 110 || (closed(tile) && height >= 52)) && <span className="tile-count">{(closed(tile) || typeof tile.key === "number") && preview(node) || count(node)}</span>}</>;
    const meaning = describe(node);
    return (
        <>
            {(typeof tile.key === "string" || height >= 76) && <span className="tile-key">{String(tile.key) || "empty key"}</span>}
            {(height >= 52 || width >= 96 || typeof tile.key === "number") && <span className={`tile-value${width > 150 && height > 84 ? " is-large" : ""}`}>{plain(node).slice(0, 200)}</span>}
            {meaning?.kind === "date" && height >= 84 && <span className="tile-meaning">{meaning.text}</span>}
            {meaning?.kind === "color" && height >= 76 && <span className="tile-swatch" style={{ backgroundColor: meaning.text }} />}
        </>
    );
}

export function MapView({ root, selected, found, onSelect, onHover }: Props) {
    const box = useRef<HTMLDivElement>(null);
    const [size, setSize] = useState({ width: 0, height: 0 });
    const [wanted, setInside] = useState<Path>([]);
    const [start, setStart] = useState(0);

    // the box being looked at can disappear while the code is edited
    const there = nodeAt(root, wanted);
    const inside = there && isBranch(there) ? wanted : [];
    const node = there && isBranch(there) ? there : root;

    useLayoutEffect(() => {
        const element = box.current!;
        const watch = new ResizeObserver(() => setSize({ width: element.clientWidth, height: element.clientWidth < 520 ? Math.max(660, element.clientHeight) : element.clientHeight }));
        watch.observe(element);
        return () => watch.disconnect();
    }, []);
    useEffect(() => { if (start >= sizeOf(node)) setStart(0); }, [node, start]);

    const tiles = useMemo(() => drawMap(node, inside, size.width, size.height, start), [node, idOf(inside), size, start]);
    const enter = (path: Path) => { setInside(path); setStart(0); };

    return (
        <div className="map">
            <div className="map-bar">
                <button className="map-out" type="button" disabled={!inside.length && !start} onClick={() => (start ? setStart(0) : enter(inside.slice(0, -1)))}><Icon name="back" /> {start ? "Back to the first" : "Go out"}</button>
                <span className="map-place"><b>{inside.length ? pathText(inside) : "Whole file"}</b> {count(node)}{start > 0 && `, from ${(start + 1).toLocaleString("en-IN")}`}</span>
                {!inside.length && <span className="map-hint">Click a group to go inside</span>}
            </div>
            <div className="map-area" ref={box} onPointerLeave={() => onHover(0, 0)}>
                {tiles.map((tile) => {
                    const faded = found !== null && tile.kind !== "more" && !found.matches.has(tile.id) && !(tile.kind === "box" && found.parents.has(tile.id));
                    const name = tile.kind === "more" ? `Show ${tile.hidden} more` : `${pathText(tile.path)}, ${tile.kind === "box" ? count(tile.node) : plain(tile.node).slice(0, 200)}`;
                    return (
                        <button
                            key={tile.id}
                            className={`tile is-${tile.kind}${tile.height < 52 ? " is-low" : closed(tile) ? " is-closed" : ""} is-${tile.kind === "leaf" ? tile.node.type : `level-${tile.depth % 5}`}${tile.id === selected ? " is-selected" : ""}${faded ? " is-faded" : ""}`}
                            type="button"
                            title={name}
                            aria-label={name}
                            style={{ left: tile.x, top: tile.y, width: tile.width, height: tile.height }}
                            onPointerEnter={() => onHover(tile.from, tile.node.end)}
                            onClick={() => {
                                if (tile.kind === "more") {
                                    const same = idOf(tile.path) === idOf(inside);
                                    setInside(tile.path);
                                    setStart((same ? start : 0) + 60);
                                    return;
                                }
                                onSelect(tile.path, tile.from, tile.node);
                                if (tile.kind === "box" && sizeOf(tile.node)) enter(tile.path);
                            }}
                        >
                            <TileFace tile={tile} />
                        </button>
                    );
                })}
                {!isBranch(node) && <p className="map-single">{plain(node)}</p>}
            </div>
        </div>
    );
}
