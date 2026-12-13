import { RawItem, VerifiedItem, VerifyResult } from "./types";

// Make curly quotes straight WITHOUT changing text length,
// so character positions stay correct.
function normalize(s: string): string {
    return s
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"');
}

function escapeRegex(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Find the quote in the original text, ignoring case and
// differences in spaces or line breaks. Returns null if not found.
function findQuote(
    text: string,
    quote: string
): { start: number; end: number } | null {
    const q = normalize(quote).trim();
    if (q.length < 2) return null;

    const pattern = q.split(/\s+/).map(escapeRegex).join("\\s+");
    const match = new RegExp(pattern, "i").exec(normalize(text));
    if (!match) return null;

    return { start: match.index, end: match.index + match[0].length };
}

export function verifyItems(text: string, items: RawItem[]): VerifyResult {
    const verified: VerifiedItem[] = [];
    const rejected: RawItem[] = [];

    for (const item of items) {
        const pos = findQuote(text, item.quote);
        if (pos) {
            verified.push({
                ...item,
                quote: text.slice(pos.start, pos.end), // the ORIGINAL wording
                id: verified.length + 1,
                start: pos.start,
                end: pos.end,
                verified: true,
            });
        } else {
            rejected.push(item);
        }
    }

    return { verified, rejected };
}
