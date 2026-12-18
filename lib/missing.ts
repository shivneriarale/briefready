import { VerifiedItem } from "./types";

export interface MissingItem {
  key: string;
  label: string;
  question: string;
  priority: number; // 1 = most important
  state?: "missing" | "unsettled"; // missing = never mentioned, unsettled = mentioned but not decided
  note?: string;
}

interface Decision extends MissingItem {
  patterns: RegExp[];
}

export const DECISIONS: Decision[] = [
  {
    key: "deadline",
    label: "Deadline or delivery date",
    question: "What date do you need this delivered by?",
    priority: 1,
    patterns: [
      /\b(deadline|due date|due on|due by)\b/i,
      /\b\d{1,2}[\/\-.]\d{1,2}([\/\-.]\d{2,4})?\b/,
      /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2}\b/i,
      /\b\d{1,2}(st|nd|rd|th)?\s+(of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i,
      /\b(today|tomorrow|tonight|(this|next) (week|month|weekend)|end of (the )?(week|month|year))\b/i,
      /\b(by|on|before|until)\s+(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*\b/i,
      /\b\d+\s*(day|days|week|weeks|month|months|hour|hours)\b/i,
    ],
  },
  {
    key: "scope",
    label: "Number of pages or screens",
    question: "How many pages or screens do you need, and what should each one contain?",
    priority: 1,
    patterns: [
      /\b\d{1,3}\s*-?\s*(pages?|screens?)\b/i,
      /\b(one|two|three|four|five|six|seven|eight|nine|ten|single)[- ](pages?|screens?)\b/i,
    ],
  },
  {
    key: "done",
    label: "Definition of done",
    question: "What needs to be true for you to consider the project finished and approved?",
    priority: 2,
    patterns: [/\b(done|acceptance|sign[- ]?off|approved?|success criteria|complete when)\b/i],
  },
  {
    key: "content",
    label: "Content and assets (text, images, logo)",
    question: "Who will provide the text, images and logo, and when?",
    priority: 2,
    patterns: [
      /\b(provide|provided|send|supply|share|give|write|writes|create|handle|prepare)\b[^.!?\n]{0,50}\b(content|copy|text|images?|photos?|logo|assets?|videos?|footage)\b/i,
      /\b(content|assets?|copy|footage)\b[^.!?\n]{0,30}\b(ready|provided|supplied)\b/i,
    ],
  },
  {
    key: "budget",
    label: "Budget",
    question: "What budget do you have in mind for this project?",
    priority: 2,
    patterns: [/\b(budget|prices?|costs?|pay|paying|rupees|dollars|money|fees?|charges?|inr|usd)\b|\brs\.?\s?\d|[$₹€£]\s?\d/i],
  },
  {
    key: "design",
    label: "Design references",
    question: "Are there example websites or designs you like, and what do you like about them?",
    priority: 3,
    patterns: [/\b(reference|example sites?|similar to|figma|mockups?|wireframes?|style guide|colou?rs?|brand guidelines?)\b/i],
  },
  {
    key: "platform",
    label: "Platform or technology",
    question: "Do you need a specific platform or technology, such as WordPress, Shopify or a mobile app?",
    priority: 3,
    patterns: [/\b(wordpress|shopify|react|next\.?js|html|php|android|ios|mobile|responsive|framework|wix|webflow)\b/i],
  },
  {
    key: "hosting",
    label: "Hosting and domain",
    question: "Who will arrange hosting and the domain name?",
    priority: 3,
    patterns: [/\b(host|hosting|domain|deploy|deployment|server)\b/i],
  },
  {
    key: "revisions",
    label: "Revisions",
    question: "How many rounds of changes are included?",
    priority: 4,
    patterns: [/\b(revisions?|rounds? of|iterations?)\b/i],
  },
];

export function findMissing(text: string, items: VerifiedItem[]): MissingItem[] {
  return DECISIONS.filter((d) => {
    const mentioned = d.patterns.some((p) => p.test(text));
    const viaItems = d.key === "deadline" && items.some((i) => i.type === "date");
    return !(mentioned || viaItems);
  }).map(({ key, label, question, priority }) => ({ key, label, question, priority }));
}
