import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

interface Choice<T extends string> { value: T; label: string; icon?: IconName }

export function Segments<T extends string>({ label, value, choices, onChange }: { label: string; value: T; choices: Choice<T>[]; onChange(value: T): void }) {
    return (
        <div className="segments" role="group" aria-label={label}>
            {choices.map((choice) => (
                <button key={choice.value} className="segment" type="button" aria-pressed={value === choice.value} onClick={() => onChange(choice.value)}>
                    {choice.icon && <Icon name={choice.icon} />}{choice.label}
                </button>
            ))}
        </div>
    );
}

export function Switch({ checked, onChange, title, children }: { checked: boolean; onChange(checked: boolean): void; title?: string; children: ReactNode }) {
    return (
        <label className="switch" title={title}>
            <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
            <span className="switch-track" aria-hidden="true" />
            {children}
        </label>
    );
}

export const SideTitle = ({ icon, children }: { icon?: IconName; children: ReactNode }) => <h2 className="side-title">{icon && <Icon name={icon} />}{children}</h2>;
