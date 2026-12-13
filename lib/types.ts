export type Label = "confirmed" | "unclear";

export type ItemType =
    | "deliverable"
    | "feature"
    | "constraint"
    | "date"
    | "responsibility"
    | "vague_term";

// What the AI proposes
export interface RawItem {
    type: ItemType;
    label: Label;
    quote: string;
    note: string;
}

// What survives verification
export interface VerifiedItem extends RawItem {
    id: number;
    start: number; // character position in the pasted text
    end: number;
    verified: true;
}

export interface VerifyResult {
    verified: VerifiedItem[];
    rejected: RawItem[];
}
