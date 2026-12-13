import { GoogleGenAI } from "@google/genai";
import { ItemType, Label, RawItem } from "./types";
import { SYSTEM_PROMPT, buildUserPrompt } from "./prompt";

const TYPES: ItemType[] = [
    "deliverable",
    "feature",
    "constraint",
    "date",
    "responsibility",
    "vague_term",
];
const LABELS: Label[] = ["confirmed", "unclear"];

export function parseItems(raw: string): RawItem[] {
    const cleaned = raw.replace(/```json|```/g, "").trim();
    const data = JSON.parse(cleaned);
    if (!data || !Array.isArray(data.items)) throw new Error("Bad JSON shape");

    const out: RawItem[] = [];
    for (const it of data.items) {
        if (
            it &&
            typeof it.quote === "string" &&
            typeof it.note === "string" &&
            TYPES.includes(it.type) &&
            LABELS.includes(it.label)
        ) {
            out.push({
                type: it.type,
                label: it.label,
                quote: it.quote,
                note: it.note.slice(0, 200),
            });
        }
    }
    return out;
}

export async function extractItems(text: string): Promise<RawItem[]> {
    const apiKey = process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_MODEL;
    if (!apiKey || !model) {
        throw new Error("Missing GEMINI_API_KEY or GEMINI_MODEL in .env.local");
    }

    const ai = new GoogleGenAI({ apiKey });
    let lastError: unknown;

    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const res = await ai.models.generateContent({
                model,
                contents: buildUserPrompt(text),
                config: {
                    systemInstruction: SYSTEM_PROMPT,
                    responseMimeType: "application/json",
                    temperature: 0,
                },
            });
            return parseItems(res.text ?? "");
        } catch (e) {
            lastError = e;
        }
    }
    throw lastError;
}
