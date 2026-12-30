import { useRef, useState, type ReactNode } from "react";

// Two cards with a divider that can be dragged
export function Split({ wide, left, right }: { wide: boolean; left(basis: number): ReactNode; right: ReactNode }) {
    const [percent, setPercent] = useState(48);
    const box = useRef<HTMLDivElement>(null);
    const resize = (next: number) => setPercent(Math.max(28, Math.min(70, next)));
    return (
        <div className={`split${wide ? " is-wide" : ""}`} ref={box}>
            {left(percent)}
            <div
                className="splitter"
                role="separator"
                tabIndex={0}
                aria-label="Width of the editor"
                aria-orientation="vertical"
                aria-valuenow={Math.round(percent)}
                aria-valuemin={28}
                aria-valuemax={70}
                onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); }}
                onPointerMove={(event) => {
                    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                    const edges = box.current!.getBoundingClientRect();
                    resize(((event.clientX - edges.left) / edges.width) * 100);
                }}
                onDoubleClick={() => setPercent(48)}
                onKeyDown={(event) => { if (event.key === "ArrowLeft") resize(percent - 2); if (event.key === "ArrowRight") resize(percent + 2); }}
            />
            {right}
        </div>
    );
}
