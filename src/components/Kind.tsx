import type { Kind as KindName } from "../lib/nodes";

const SIGNS: Record<KindName, string> = { string: "Aa", number: "12", boolean: "TF", null: "–", object: "{}", array: "[]" };
export const KIND_NAMES: Record<KindName, string> = { string: "Text", number: "Number", boolean: "True/false", null: "Null", object: "Object", array: "List" };

export const KindSign = ({ kind }: { kind: KindName }) => <span className={`sign is-${kind}`} aria-hidden="true">{SIGNS[kind]}</span>;
