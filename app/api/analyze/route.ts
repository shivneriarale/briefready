import { NextResponse } from "next/server";
import { extractItems, resolveUnclear } from "../../../lib/extract";
import { analyzeConversation } from "../../../lib/conversation";

const MIN_CHARS = 10;
const MAX_CHARS = 4000;
const MAX_REPLIES = 3;

export async function POST(request: Request) {
  let body: { text?: unknown; replies?: unknown };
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

  const replies = Array.isArray(body.replies)
    ? body.replies
        .filter((r): r is string => typeof r === "string")
        .map((r) => r.trim())
        .filter(Boolean)
    : [];
  if (replies.length > MAX_REPLIES) {
    return NextResponse.json(
      { error: `You can add up to ${MAX_REPLIES} client replies.` },
      { status: 400 }
    );
  }
  if (replies.some((r) => r.length > MAX_CHARS)) {
    return NextResponse.json(
      { error: `Please keep each reply under ${MAX_CHARS} characters.` },
      { status: 400 }
    );
  }

  const messages = [
    { label: "original request", text },
    ...replies.map((r, i) => ({ label: `client reply ${i + 1}`, text: r })),
  ];

  try {
    const result = await analyzeConversation(messages, {
      extract: extractItems,
      resolve: resolveUnclear,
    });
    return NextResponse.json(result);
  } catch (e) {
    console.error("analyze failed:", e instanceof Error ? e.message : "unknown");
    return NextResponse.json(
      { error: "The analysis service is unavailable right now. Please try again." },
      { status: 502 }
    );
  }
}
