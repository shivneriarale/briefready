"use client";

import { useState, type ReactNode } from "react";

type Item = {
  id: number;
  type: string;
  label: "confirmed" | "unclear";
  quote: string;
  note: string;
  start: number;
  end: number;
  source: string;
  messageIndex: number;
  resolved?: boolean;
};
type Missing = {
  key: string;
  label: string;
  question: string;
  priority: number;
  state?: "missing" | "unsettled";
  note?: string;
};
type Question = { text: string; priority: number; kind: string; linkedTo: string };
type Contradiction = {
  kind: string;
  message: string;
  quotes: { text: string; start: number; end: number; source?: string }[];
  question: string;
};
type Resolution = { term: string; answer: string; answerSource: string; termSource: string };
type Result = {
  messages: { label: string; text: string }[];
  items: Item[];
  resolutions: Resolution[];
  missing: Missing[];
  readiness: { score: number; label: string; settled: string[]; contradictions: Contradiction[] };
  brief: { sections: { title: string; lines: string[] }[]; markdown: string };
  questions: Question[];
  summary: { proposed: number; verified: number; rejected: number; replies: number; clarified: number };
};

const MAX_REPLIES = 3;
const EXAMPLE =
  "Need a modern website quickly, simple, with a contact form. Should look professional and be ready ASAP.";
const CONTRADICTION_EXAMPLE =
  "Urgent! Simple site with user login, online payments and an admin panel. I want 5 pages. Actually make it 10 pages. Not sure about the date yet.";
const REPLY_EXAMPLE =
  "By modern I mean minimal and clean, like Stripe. We need it by 20 Jan 2027. It should have 5 pages.";

export default function Home() {
  const [text, setText] = useState("");
  const [original, setOriginal] = useState("");
  const [replies, setReplies] = useState<string[]>([]);
  const [replyText, setReplyText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [brief, setBrief] = useState("");
  const [questions, setQuestions] = useState("");
  const [copied, setCopied] = useState("");

  async function run(orig: string, reps: string[]): Promise<boolean> {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: orig, replies: reps }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong. Please try again.");
        return false;
      }
      setResult(data);
      setOriginal(orig);
      setReplies(reps);
      setBrief(data.brief.markdown);
      setQuestions(
        data.questions.map((q: Question, i: number) => `${i + 1}. ${q.text}`).join("\n")
      );
      return true;
    } catch {
      setError("Could not reach the server. Please try again.");
      return false;
    } finally {
      setLoading(false);
    }
  }

  function analyze() {
    setResult(null);
    setReplyText("");
    run(text, []);
  }

  async function addReply() {
    const ok = await run(original, [...replies, replyText.trim()]);
    if (ok) setReplyText("");
  }

  function removeLastReply() {
    run(original, replies.slice(0, -1));
  }

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      setError("Copy failed. Select the text and copy it manually.");
    }
  }

  function highlighted(msgText: string, items: Item[]): ReactNode[] {
    const sorted = [...items].sort((a, b) => a.start - b.start);
    const parts: ReactNode[] = [];
    let pos = 0;
    for (const it of sorted) {
      if (it.start < pos) continue;
      if (it.start > pos) parts.push(<span key={`t${pos}`}>{msgText.slice(pos, it.start)}</span>);
      const cls = it.resolved
        ? "rounded bg-blue-200 px-0.5 text-blue-950"
        : it.label === "confirmed"
        ? "rounded bg-green-200 px-0.5 text-green-950"
        : "rounded bg-amber-200 px-0.5 text-amber-950";
      parts.push(
        <mark key={`m${it.id}`} className={cls}>
          {msgText.slice(it.start, it.end)}
        </mark>
      );
      pos = it.end;
    }
    if (pos < msgText.length) parts.push(<span key="end">{msgText.slice(pos)}</span>);
    return parts;
  }

  const confirmed = result?.items.filter((i) => i.label === "confirmed") ?? [];
  const unclear = result?.items.filter((i) => i.label === "unclear" && !i.resolved) ?? [];
  const seenUnclear = new Set<string>();
  const unclearUnique = unclear.filter((i) => {
    const k = i.quote.toLowerCase();
    if (seenUnclear.has(k)) return false;
    seenUnclear.add(k);
    return true;
  });
  const score = result?.readiness.score ?? 0;
  const scoreColor = score >= 80 ? "text-green-700" : score >= 50 ? "text-amber-700" : "text-red-700";
  const hasReplies = replies.length > 0;

  return (
    <main className="mx-auto max-w-6xl p-6 text-gray-900">
      <h1 className="text-3xl font-bold">BriefReady</h1>
      <p className="mb-6 mt-1 text-gray-600">
        Paste a client&apos;s project request. See what is confirmed, what is unclear, and what is
        missing, with quotes from the original text. Then paste the client&apos;s answers to update
        the brief.
      </p>

      <label htmlFor="request" className="mb-1 block text-sm font-medium">
        Client request
      </label>
      <textarea
        id="request"
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={4000}
        rows={5}
        placeholder="Paste the client's message here..."
        className="w-full rounded border border-gray-300 p-3"
      />
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          onClick={analyze}
          disabled={loading || text.trim().length < 10}
          className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
        >
          {loading && !hasReplies ? "Analyzing..." : "Analyze request"}
        </button>
        <button
          onClick={() => setText(EXAMPLE)}
          disabled={loading}
          className="rounded border border-gray-300 px-4 py-2"
        >
          Try an example
        </button>
        <button
          onClick={() => setText(CONTRADICTION_EXAMPLE)}
          disabled={loading}
          className="rounded border border-gray-300 px-4 py-2"
        >
          Example with contradictions
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded bg-red-100 p-3 text-red-800">
          {error}
        </p>
      )}

      <div aria-live="polite">
        {result && (
          <div className="mt-8 space-y-8">
            <section className="rounded border border-gray-200 p-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className={`text-5xl font-bold ${scoreColor}`}>
                  {score}
                  <span className="text-lg text-gray-500">/100</span>
                </div>
                <div>
                  <h2 className="font-semibold">Readiness to start</h2>
                  <p className="text-sm">{result.readiness.label}</p>
                  <p className="text-xs text-gray-500">
                    {result.readiness.settled.length} of 9 key project decisions are settled.
                    Vague wording such as &quot;ASAP&quot; does not count as settled.
                  </p>
                </div>
              </div>

              {result.readiness.contradictions.length > 0 && (
                <div className="mt-4 space-y-2">
                  <h3 className="font-semibold text-red-800">
                    Contradictions found ({result.readiness.contradictions.length})
                  </h3>
                  {result.readiness.contradictions.map((c, i) => (
                    <div key={i} className="rounded bg-red-50 p-2 text-sm">
                      <p>{c.message}</p>
                      <p className="text-xs text-gray-600">
                        Quoted:{" "}
                        {c.quotes
                          .map((q) => `\u201C${q.text}\u201D${q.source ? ` (${q.source})` : ""}`)
                          .join(", ")}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <p className="text-sm text-gray-600">
              Checked against the text: {result.summary.proposed} points proposed,{" "}
              {result.summary.verified} verified, {result.summary.rejected} rejected as unsupported.
              {hasReplies &&
                ` ${result.summary.clarified} vague phrase(s) settled by ${result.summary.replies} client reply(ies).`}
            </p>

            <div className="grid gap-6 md:grid-cols-2">
              <section className="space-y-4">
                <h2 className="text-xl font-semibold">Messages</h2>
                {result.messages.map((m, k) => (
                  <div key={k}>
                    <h3 className="mb-1 text-sm font-semibold capitalize text-gray-700">{m.label}</h3>
                    <p className="whitespace-pre-wrap rounded border border-gray-200 bg-gray-50 p-3 leading-7">
                      {highlighted(
                        m.text,
                        result.items.filter((i) => i.messageIndex === k)
                      )}
                    </p>
                  </div>
                ))}
                <p className="text-xs text-gray-500">
                  Green = confirmed, amber = unclear, blue = vague wording the client has since settled.
                  Highlights come only from quotes found in the text.
                </p>
              </section>

              <section className="space-y-4">
                <div>
                  <h2 className="mb-1 font-semibold text-green-800">Confirmed ({confirmed.length})</h2>
                  {confirmed.length === 0 && <p className="text-sm text-gray-500">Nothing confirmed.</p>}
                  {confirmed.map((i) => (
                    <p key={i.id} className="mb-1 rounded bg-green-50 p-2 text-sm">
                      <b>&ldquo;{i.quote}&rdquo;</b> ({i.type}): {i.note}
                      {hasReplies && <span className="text-xs text-gray-500"> [{i.source}]</span>}
                    </p>
                  ))}
                </div>
                {result.resolutions.length > 0 && (
                  <div>
                    <h2 className="mb-1 font-semibold text-blue-800">
                      Clarified by the client ({result.resolutions.length})
                    </h2>
                    {result.resolutions.map((r, i) => (
                      <p key={i} className="mb-1 rounded bg-blue-50 p-2 text-sm">
                        <b>&ldquo;{r.term}&rdquo;</b> became <b>&ldquo;{r.answer}&rdquo;</b>{" "}
                        <span className="text-xs text-gray-500">[{r.answerSource}]</span>
                      </p>
                    ))}
                  </div>
                )}
                <div>
                  <h2 className="mb-1 font-semibold text-amber-800">Unclear ({unclearUnique.length})</h2>
                  {unclearUnique.length === 0 && <p className="text-sm text-gray-500">Nothing unclear.</p>}
                  {unclearUnique.map((i) => (
                    <p key={i.id} className="mb-1 rounded bg-amber-50 p-2 text-sm">
                      <b>&ldquo;{i.quote}&rdquo;</b> ({i.type}): {i.note}
                      {hasReplies && <span className="text-xs text-gray-500"> [{i.source}]</span>}
                    </p>
                  ))}
                </div>
                <div>
                  <h2 className="mb-1 font-semibold text-red-800">Open decisions ({result.missing.length})</h2>
                  {result.missing.length === 0 && (
                    <p className="text-sm text-gray-500">All key decisions are settled.</p>
                  )}
                  {result.missing.map((m) => (
                    <p key={m.key} className="mb-1 rounded bg-red-50 p-2 text-sm">
                      {m.label}:{" "}
                      {m.state === "unsettled"
                        ? m.note || "mentioned, but not decided"
                        : "not mentioned yet"}
                    </p>
                  ))}
                </div>
              </section>
            </div>

            <section>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-xl font-semibold">Draft brief (editable)</h2>
                <button
                  onClick={() => copy("brief", brief)}
                  className="rounded border border-gray-300 px-3 py-1 text-sm"
                >
                  {copied === "brief" ? "Copied" : "Copy brief"}
                </button>
              </div>
              <textarea
                aria-label="Draft brief"
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                rows={14}
                className="w-full rounded border border-gray-300 p-3 font-mono text-sm"
              />
              <p className="text-xs text-gray-500">
                Built only from quotes found in the messages. Anything not stated says &quot;To be
                confirmed&quot;. Adding a client reply rebuilds the brief, so copy your edits first.
              </p>
            </section>

            <section>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-xl font-semibold">Questions for the client (editable)</h2>
                <button
                  onClick={() => copy("questions", questions)}
                  className="rounded border border-gray-300 px-3 py-1 text-sm"
                >
                  {copied === "questions" ? "Copied" : "Copy questions"}
                </button>
              </div>
              <textarea
                aria-label="Questions for the client"
                value={questions}
                onChange={(e) => setQuestions(e.target.value)}
                rows={8}
                className="w-full rounded border border-gray-300 p-3 text-sm"
              />
            </section>

            <section className="rounded border border-blue-200 bg-blue-50 p-4">
              <h2 className="text-xl font-semibold">Did the client reply?</h2>
              <p className="mb-2 text-sm text-gray-700">
                Paste the client&apos;s answer. Vague phrases it settles move to &quot;Clarified&quot;,
                new decisions are picked up, and the questions list gets shorter. You can add up to{" "}
                {MAX_REPLIES} replies ({replies.length} added).
              </p>
              <label htmlFor="reply" className="mb-1 block text-sm font-medium">
                Client reply
              </label>
              <textarea
                id="reply"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                maxLength={4000}
                rows={4}
                disabled={replies.length >= MAX_REPLIES}
                placeholder="Paste the client's reply here..."
                className="w-full rounded border border-gray-300 bg-white p-3 disabled:opacity-50"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  onClick={addReply}
                  disabled={loading || replyText.trim().length < 3 || replies.length >= MAX_REPLIES}
                  className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
                >
                  {loading ? "Updating..." : "Update brief with reply"}
                </button>
                <button
                  onClick={() => setReplyText(REPLY_EXAMPLE)}
                  disabled={loading || replies.length >= MAX_REPLIES}
                  className="rounded border border-gray-300 bg-white px-4 py-2"
                >
                  Example reply
                </button>
                {hasReplies && (
                  <button
                    onClick={removeLastReply}
                    disabled={loading}
                    className="rounded border border-gray-300 bg-white px-4 py-2"
                  >
                    Remove last reply
                  </button>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
