import { GoogleGenAI } from "@google/genai";
import { ItemType, Label, RawItem } from "./types";
import { SYSTEM_PROMPT, buildUserPrompt, RESOLVE_PROMPT, buildResolvePrompt } from "./prompt";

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

export interface Settled {
  phrase: string;
  answer: string;
}

export function parseSettled(raw: string): Settled[] {
  const cleaned = raw.replace(/```json|```/g, "").trim();
  const data = JSON.parse(cleaned);
  if (!data || !Array.isArray(data.settled)) throw new Error("Bad JSON shape");
  const out: Settled[] = [];
  for (const s of data.settled) {
    if (s && typeof s.phrase === "string" && typeof s.answer === "string") {
      out.push({ phrase: s.phrase, answer: s.answer });
    }
  }
  return out;
}

async function runWithRetry<T>(
  system: string,
  user: string,
  parse: (raw: string) => T
): Promise<T> {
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
        contents: user,
        config: {
          systemInstruction: system,
          responseMimeType: "application/json",
          temperature: 0,
        },
      });
      return parse(res.text ?? "");
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

export function extractItems(text: string): Promise<RawItem[]> {
  return runWithRetry(SYSTEM_PROMPT, buildUserPrompt(text), parseItems);
}

// Improvement 2: which vague phrases from earlier messages does the client's reply settle?
export function resolveUnclear(pending: string[], reply: string): Promise<Settled[]> {
  if (pending.length === 0) return Promise.resolve([]);
  return runWithRetry(RESOLVE_PROMPT, buildResolvePrompt(pending, reply), parseSettled);
}
