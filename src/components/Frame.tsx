import type { ReactNode } from "react";

export type Side = "options" | "code" | "result";

interface Props {
    side: Side;
    onSide(side: Side): void;
    resultName: string;
    options: ReactNode;
    children: ReactNode;
}

// The settings on the left and the work on the right. On a phone they are tabs.
export function Frame({ side, onSide, resultName, options, children }: Props) {
    const tabs: [Side, string][] = [["code", "Code"], ["result", resultName], ["options", "Options"]];
    return (
        <div className={`frame is-${side}`}>
            <div className="side-tabs" role="group" aria-label="Show">
                {tabs.map(([name, label]) => <button key={name} className="side-tab" type="button" aria-pressed={side === name} onClick={() => onSide(name)}>{label}</button>)}
            </div>
            <aside className="sidebar" aria-label="Options">{options}</aside>
            <div className="work">{children}</div>
        </div>
    );
}
