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
};
type Missing = { key: string; label: string; question: string; priority: number };
type Question = { text: string; priority: number; kind: string; linkedTo: string };
type Result = {
  originalText: string;
  items: Item[];
  missing: Missing[];
  brief: { sections: { title: string; lines: string[] }[]; markdown: string };
  questions: Question[];
  summary: { proposed: number; verified: number; rejected: number };
};

const EXAMPLE =
  "Need a modern website quickly, simple, with a contact form. Should look professional and be ready ASAP.";

export default function Home() {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [brief, setBrief] = useState("");
  const [questions, setQuestions] = useState("");
  const [copied, setCopied] = useState("");

  async function analyze() {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong. Please try again.");
        return;
      }
      setResult(data);
      setBrief(data.brief.markdown);
      setQuestions(
        data.questions.map((q: Question, i: number) => `${i + 1}. ${q.text}`).join("\n")
      );
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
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

  function highlighted(r: Result): ReactNode[] {
    const sorted = [...r.items].sort((a, b) => a.start - b.start);
    const parts: ReactNode[] = [];
    let pos = 0;
    for (const it of sorted) {
      if (it.start < pos) continue;
      if (it.start > pos) parts.push(<span key={`t${pos}`}>{r.originalText.slice(pos, it.start)}</span>);
      parts.push(
        <mark
          key={`m${it.id}`}
          className={
            it.label === "confirmed"
              ? "rounded bg-green-200 px-0.5 text-green-950"
              : "rounded bg-amber-200 px-0.5 text-amber-950"
          }
        >
          {r.originalText.slice(it.start, it.end)}
        </mark>
      );
      pos = it.end;
    }
    if (pos < r.originalText.length) parts.push(<span key="end">{r.originalText.slice(pos)}</span>);
    return parts;
  }

  const confirmed = result?.items.filter((i) => i.label === "confirmed") ?? [];
  const unclear = result?.items.filter((i) => i.label === "unclear") ?? [];

  return (
    <main className="mx-auto max-w-6xl p-6 text-gray-900">
      <h1 className="text-3xl font-bold">BriefReady</h1>
      <p className="mb-6 mt-1 text-gray-600">
        Paste a client&apos;s project request. See what is confirmed, what is unclear, and what is
        missing, with quotes from the original text.
      </p>

      <textarea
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
          {loading ? "Analyzing..." : "Analyze request"}
        </button>
        <button
          onClick={() => setText(EXAMPLE)}
          disabled={loading}
          className="rounded border border-gray-300 px-4 py-2"
        >
          Try an example
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded bg-red-100 p-3 text-red-800">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-8 space-y-8">
          <p className="text-sm text-gray-600">
            Checked against your text: {result.summary.proposed} points proposed,{" "}
            {result.summary.verified} verified, {result.summary.rejected} rejected as unsupported.
          </p>

          <div className="grid gap-6 md:grid-cols-2">
            <section>
              <h2 className="mb-2 text-xl font-semibold">Original request</h2>
              <p className="whitespace-pre-wrap rounded border border-gray-200 bg-gray-50 p-3 leading-7">
                {highlighted(result)}
              </p>
              <p className="mt-2 text-xs text-gray-500">
                Green = confirmed, amber = unclear. Highlights come only from quotes found in your text.
              </p>
            </section>

            <section className="space-y-4">
              <div>
                <h2 className="mb-1 font-semibold text-green-800">Confirmed ({confirmed.length})</h2>
                {confirmed.length === 0 && <p className="text-sm text-gray-500">Nothing confirmed.</p>}
                {confirmed.map((i) => (
                  <p key={i.id} className="mb-1 rounded bg-green-50 p-2 text-sm">
                    <b>&ldquo;{i.quote}&rdquo;</b> ({i.type}): {i.note}
                  </p>
                ))}
              </div>
              <div>
                <h2 className="mb-1 font-semibold text-amber-800">Unclear ({unclear.length})</h2>
                {unclear.length === 0 && <p className="text-sm text-gray-500">Nothing unclear.</p>}
                {unclear.map((i) => (
                  <p key={i.id} className="mb-1 rounded bg-amber-50 p-2 text-sm">
                    <b>&ldquo;{i.quote}&rdquo;</b> ({i.type}): {i.note}
                  </p>
                ))}
              </div>
              <div>
                <h2 className="mb-1 font-semibold text-red-800">Missing ({result.missing.length})</h2>
                {result.missing.map((m) => (
                  <p key={m.key} className="mb-1 rounded bg-red-50 p-2 text-sm">
                    {m.label}: not mentioned in the request
                  </p>
                ))}
              </div>
            </section>
          </div>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xl font-semibold">Draft brief (editable)</h2>
              <button onClick={() => copy("brief", brief)} className="rounded border border-gray-300 px-3 py-1 text-sm">
                {copied === "brief" ? "Copied" : "Copy brief"}
              </button>
            </div>
            <textarea
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              rows={14}
              className="w-full rounded border border-gray-300 p-3 font-mono text-sm"
            />
            <p className="text-xs text-gray-500">
              Built only from confirmed quotes. Anything not stated says &quot;To be confirmed&quot;.
            </p>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xl font-semibold">Questions for the client (editable)</h2>
              <button onClick={() => copy("questions", questions)} className="rounded border border-gray-300 px-3 py-1 text-sm">
                {copied === "questions" ? "Copied" : "Copy questions"}
              </button>
            </div>
            <textarea
              value={questions}
              onChange={(e) => setQuestions(e.target.value)}
              rows={8}
              className="w-full rounded border border-gray-300 p-3 text-sm"
            />
          </section>
        </div>
      )}
    </main>
  );
}