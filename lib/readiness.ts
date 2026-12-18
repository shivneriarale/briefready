import { VerifiedItem } from "./types";
import { DECISIONS, MissingItem } from "./missing";

export interface Message {
  label: string; // "original request", "client reply 1", ...
  text: string;
}

export interface Quote {
  text: string;
  start: number;
  end: number;
  source?: string;
}

export interface Contradiction {
  kind:
    | "urgency_no_date"
    | "simple_vs_large"
    | "conflicting_pages"
    | "conflicting_budget"
    | "changed_in_reply";
  message: string;
  quotes: Quote[];
  question: string;
}

export interface Readiness {
  score: number; // 0 to 100: share of the nine key decisions that are settled
  label: string;
  settled: string[];
  unsettled: MissingItem[]; // mentioned, but hedged or only vague wording
  missing: MissingItem[]; // never mentioned
  contradictions: Contradiction[];
}

const HEDGES =
  /\b(not sure|maybe|perhaps|tbd|to be decided|undecided|figure (?:it )?out|no idea|don'?t know|haven'?t decided|not decided|around|roughly|approx(?:imately)?|something like)\b/i;

const URGENCY =
  /\b(urgent(?:ly)?|asap|immediately|right away|rush(?:ed)?|jaldi|quickly|as soon as possible)\b/i;

const VAGUE_TIME =
  /\b(summer|winter|monsoon|diwali|christmas|new year|soon|sometime|eventually|next year|this year|later)\b/i;

const SIMPLE = /\b(simple|small|basic|minimal|lightweight)\b/i;

const LARGE: [string, RegExp][] = [
  ["user login", /\b(log ?in|sign ?up|sign ?in|authentication|user accounts?)\b/i],
  ["payments", /\b(payments?|checkout|billing|razorpay|stripe)\b/i],
  ["an admin panel", /\b(admin(?:istrator)?(?: panel| dashboard)?|dashboard|cms)\b/i],
  ["an online shop", /\b(e-?commerce|online store|shop|marketplace|cart)\b/i],
  ["booking", /\b(bookings?|reservations?|appointments?|scheduling)\b/i],
  ["real-time features", /\b(real[- ]?time|live chat|chat|notifications?)\b/i],
  ["multiple languages", /\b(multi[- ]?lingual|multi[- ]?language|multiple languages)\b/i],
  ["mobile apps", /\b(android|ios|mobile app|iphone)\b/i],
];

const PAGES_RE = /(\d{1,3})\s*-?\s*pages?\b/i;
const MONEY_RES = [
  /(?:rs\.?|inr|₹|\$|usd|€|£)\s?(\d[\d,]*(?:\.\d+)?)/i,
  /(\d[\d,]*(?:\.\d+)?)\s*(?:rs\b|rupees|inr|usd|dollars)/i,
];

interface Hit {
  text: string;
  start: number;
  end: number;
  group?: string;
}

function findAll(text: string, re: RegExp): Hit[] {
  const flags = re.flags.includes("g") ? re.flags : re.flags + "g";
  const g = new RegExp(re.source, flags);
  const out: Hit[] = [];
  let m: RegExpExecArray | null;
  while ((m = g.exec(text)) !== null) {
    out.push({ text: m[0], start: m.index, end: m.index + m[0].length, group: m[1] });
    if (m[0].length === 0) g.lastIndex++;
  }
  return out;
}

function moneyHits(text: string): Hit[] {
  return MONEY_RES.flatMap((re) => findAll(text, re)).map((h) => ({
    ...h,
    group: (h.group ?? "").replace(/,/g, ""),
  }));
}

function decisionStatus(text: string, items: VerifiedItem[]) {
  const sentences = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const settled: string[] = [];
  const unsettled: MissingItem[] = [];
  const missing: MissingItem[] = [];
  let deadlineSettled = false;

  for (const d of DECISIONS) {
    const meta = { key: d.key, label: d.label, question: d.question, priority: d.priority };
    const hits = sentences.filter((s) => d.patterns.some((p) => p.test(s)));

    if (d.key === "deadline") {
      for (const it of items) {
        if (it.type === "date" && it.label === "confirmed") {
          const s = sentences.find((x) => x.toLowerCase().includes(it.quote.toLowerCase()));
          if (s && !hits.includes(s)) hits.push(s);
        }
      }
    }

    if (hits.length === 0) {
      if (d.key === "deadline" && (URGENCY.test(text) || VAGUE_TIME.test(text))) {
        unsettled.push({ ...meta, state: "unsettled", note: "Only vague timing wording was given, no real date." });
      } else {
        missing.push({ ...meta, state: "missing" });
      }
    } else if (hits.every((s) => HEDGES.test(s))) {
      unsettled.push({ ...meta, state: "unsettled", note: "Mentioned, but the client has not decided yet." });
    } else {
      settled.push(d.label);
      if (d.key === "deadline") deadlineSettled = true;
    }
  }
  return { settled, unsettled, missing, deadlineSettled };
}

function withinMessage(text: string, source: string, deadlineSettled: boolean): Contradiction[] {
  const out: Contradiction[] = [];
  const q = (h: Hit): Quote => ({ text: h.text, start: h.start, end: h.end, source });

  const urgent = findAll(text, URGENCY);
  if (urgent.length > 0 && !deadlineSettled) {
    const u = urgent[0];
    out.push({
      kind: "urgency_no_date",
      message: "The request is urgent but gives no real deadline.",
      quotes: [q(u)],
      question: `You wrote "${u.text}". What exact date do you need this delivered by?`,
    });
  }

  const simple = findAll(text, SIMPLE);
  if (simple.length > 0) {
    const big = LARGE.map(([name, re]) => ({ name, hit: findAll(text, re)[0] })).filter((x) => x.hit);
    if (big.length >= 2) {
      const names = big.map((b) => b.name);
      out.push({
        kind: "simple_vs_large",
        message: `Described as "${simple[0].text}" but asks for ${names.join(", ")}.`,
        quotes: [simple[0], ...big.map((b) => b.hit)].map(q),
        question: `You asked for a "${simple[0].text}" project but also ${names.join(", ")}. Which matters more: keeping it simple or having all of these?`,
      });
    }
  }

  const pages = findAll(text, PAGES_RE);
  const pageNums = new Set(pages.map((p) => p.group));
  if (pageNums.size >= 2) {
    out.push({
      kind: "conflicting_pages",
      message: `Different page counts are mentioned (${[...pageNums].join(" and ")}).`,
      quotes: pages.map(q),
      question: `You mention ${[...pageNums].join(" and ")} pages. How many pages do you actually want?`,
    });
  }

  const money = moneyHits(text);
  const amounts = new Set(money.map((m) => m.group));
  if (amounts.size >= 2) {
    out.push({
      kind: "conflicting_budget",
      message: `Different amounts are mentioned (${[...amounts].join(" and ")}).`,
      quotes: money.map(q),
      question: `You mention ${[...amounts].join(" and ")}. What is the budget?`,
    });
  }
  return out;
}

// A later message that gives a different page count or amount than an earlier one
function changesAcrossMessages(messages: Message[]): Contradiction[] {
  const out: Contradiction[] = [];
  const kinds: { name: string; get: (t: string) => Hit[]; word: string }[] = [
    { name: "page count", get: (t) => findAll(t, PAGES_RE), word: "pages" },
    { name: "budget", get: moneyHits, word: "amount" },
  ];
  for (const k of kinds) {
    let last: { label: string; hits: Hit[]; vals: Set<string | undefined> } | null = null;
    for (const m of messages) {
      const hits = k.get(m.text);
      if (hits.length === 0) continue;
      const vals = new Set(hits.map((h) => h.group));
      if (last && [...vals].some((v) => !last!.vals.has(v))) {
        out.push({
          kind: "changed_in_reply",
          message: `The ${k.name} changed between ${last.label} and ${m.label}.`,
          quotes: [
            ...last.hits.map((h) => ({ text: h.text, start: h.start, end: h.end, source: last!.label })),
            ...hits.map((h) => ({ text: h.text, start: h.start, end: h.end, source: m.label })),
          ],
          question: `The ${k.name} differs between ${last.label} (${[...last.vals].join(", ")}) and ${m.label} (${[...vals].join(", ")}). Which one is final?`,
        });
      }
      last = { label: m.label, hits, vals };
    }
  }
  return out;
}

export function assessConversation(messages: Message[], items: VerifiedItem[]): Readiness {
  const combined = messages.map((m) => m.text).join("\n\n");
  const { settled, unsettled, missing, deadlineSettled } = decisionStatus(combined, items);

  const contradictions: Contradiction[] = [
    ...messages.flatMap((m) => withinMessage(m.text, m.label, deadlineSettled)),
    ...changesAcrossMessages(messages),
  ];

  // The same kind of contradiction in several messages is shown once
  const seen = new Set<string>();
  const unique = contradictions.filter((c) => {
    const key = c.kind + "|" + c.question;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const score = Math.round((settled.length / DECISIONS.length) * 100);
  let label =
    score >= 80 ? "Ready to start" : score >= 50 ? "Nearly ready: a few decisions are open" : "Not ready: key decisions are open";
  if (items.length === 0 && settled.length === 0) label = "Not enough information: this may not be a project request";
  else if (unique.length > 0) label += " (resolve the contradictions first)";

  return { score, label, settled, unsettled, missing, contradictions: unique };
}

export function assessReadiness(text: string, items: VerifiedItem[]): Readiness {
  return assessConversation([{ label: "original request", text }], items);
}
