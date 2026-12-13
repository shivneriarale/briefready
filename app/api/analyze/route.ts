import { NextResponse } from "next/server";
import { extractItems } from "../../../lib/extract";
import { verifyItems } from "../../../lib/verify";
import { findMissing } from "../../../lib/missing";
import { buildBrief, buildQuestions } from "../../../lib/brief";

const MIN_CHARS = 10;
const MAX_CHARS = 4000;

export async function POST(request: Request) {
    let body: { text?: unknown };
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (text.length < MIN_CHARS) {
        return NextResponse.json({ error: "Please paste a longer request." }, { status: 400 });
    }
    if (text.length > MAX_CHARS) {
        return NextResponse.json(
            { error: `Please keep the request under ${MAX_CHARS} characters.` },
            { status: 400 }
        );
    }

    try {
        const proposed = await extractItems(text);
        const { verified, rejected } = verifyItems(text, proposed);
        const missing = findMissing(text, verified);
        const brief = buildBrief(verified, missing);
        const questions = buildQuestions(verified, missing);

        return NextResponse.json({
            originalText: text,
            items: verified,
            missing,
            brief,
            questions,
            summary: {
                proposed: proposed.length,
                verified: verified.length,
                rejected: rejected.length,
            },
        });
    } catch (e) {
        console.error("analyze failed:", e instanceof Error ? e.message : "unknown");
        return NextResponse.json(
            { error: "The analysis service is unavailable right now. Please try again." },
            { status: 502 }
        );
    }
}
