import { RawItem, VerifiedItem } from "./types";
import { verifyItems, findQuote } from "./verify";
import { assessConversation, Message } from "./readiness";
import { buildBrief, buildQuestions, Question, Clarified } from "./brief";

export interface SourcedItem extends VerifiedItem {
  source: string;
  messageIndex: number;
  resolved?: boolean;
}

export interface Resolution extends Clarified {
  termSource: string;
  messageIndex: number;
  start: number;
  end: number;
}

export interface Api {
  extract: (text: string) => Promise<RawItem[]>;
  resolve: (pending: string[], reply: string) => Promise<{ phrase: string; answer: string }[]>;
}

// Improvement 2: the original request plus any client replies are analysed together.
// Every quote is verified against the message it came from, and an answer only settles
// a vague phrase if the answer itself is a verified quote from the reply.
export async function analyzeConversation(messages: Message[], api: Api) {
  const proposedPerMessage = await Promise.all(messages.map((m) => api.extract(m.text)));

  let nextId = 1;
  let proposedCount = 0;
  let rejectedCount = 0;
  const items: SourcedItem[] = [];
  proposedPerMessage.forEach((proposed, k) => {
    const { verified, rejected } = verifyItems(messages[k].text, proposed);
    proposedCount += proposed.length;
    rejectedCount += rejected.length;
    for (const v of verified) {
      items.push({ ...v, id: nextId++, source: messages[k].label, messageIndex: k });
    }
  });

  const resolutions: Resolution[] = [];
  for (let k = 1; k < messages.length; k++) {
    const pending = new Map<string, string>();
    for (const it of items) {
      if (it.label === "unclear" && !it.resolved && it.messageIndex < k) {
        const key = it.quote.toLowerCase();
        if (!pending.has(key)) pending.set(key, it.quote);
      }
    }
    if (pending.size === 0) continue;

    let answers: { phrase: string; answer: string }[] = [];
    try {
      answers = await api.resolve([...pending.values()], messages[k].text);
    } catch {
      answers = []; // if this step fails, the phrases simply stay unclear
    }

    for (const a of answers) {
      const key = a.phrase.trim().toLowerCase();
      const term = pending.get(key);
      if (!term) continue;
      const pos = findQuote(messages[k].text, a.answer);
      if (!pos) continue;
      const answer = messages[k].text.slice(pos.start, pos.end);
      if (answer.trim().toLowerCase() === key) continue;

      const first = items.find(
        (i) => i.label === "unclear" && i.quote.toLowerCase() === key && i.messageIndex < k
      );
      for (const it of items) {
        if (it.label === "unclear" && it.quote.toLowerCase() === key && it.messageIndex < k) {
          it.resolved = true;
        }
      }
      resolutions.push({
        term,
        termSource: first ? first.source : messages[0].label,
        answer,
        answerSource: messages[k].label,
        messageIndex: k,
        start: pos.start,
        end: pos.end,
      });
      pending.delete(key);
    }
  }

  const readiness = assessConversation(messages, items);
  const open = [...readiness.missing, ...readiness.unsettled].sort((a, b) => a.priority - b.priority);
  const active = items.filter((i) => !(i.label === "unclear" && i.resolved));

  const brief = buildBrief(active, open, resolutions, messages.length > 1);
  const contradictionQuestions: Question[] = readiness.contradictions.map((c) => ({
    text: c.question,
    priority: 1,
    kind: "contradiction",
    linkedTo: c.kind,
  }));
  // If "urgent but no date" is already asked as a contradiction, don't also ask the generic deadline question
  const urgencyAsked = readiness.contradictions.some((c) => c.kind === "urgency_no_date");
  const baseQuestions = buildQuestions(active, open).filter(
    (q) => !(urgencyAsked && q.linkedTo === "deadline")
  );
  const questions = [...contradictionQuestions, ...baseQuestions].slice(0, 8);

  return {
    messages,
    items,
    resolutions,
    missing: open,
    readiness: {
      score: readiness.score,
      label: readiness.label,
      settled: readiness.settled,
      contradictions: readiness.contradictions,
    },
    brief,
    questions,
    summary: {
      proposed: proposedCount,
      verified: items.length,
      rejected: rejectedCount,
      replies: messages.length - 1,
      clarified: resolutions.length,
    },
  };
}
