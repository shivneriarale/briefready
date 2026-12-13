import { VerifiedItem } from "./types";
import { MissingItem } from "./missing";

export interface Question {
    text: string;
    priority: number;
    kind: "missing" | "unclear";
    linkedTo: string;
}

export interface BriefSection {
    title: string;
    lines: string[];
}

export interface Brief {
    sections: BriefSection[];
    markdown: string;
}

const TBC = "To be confirmed";

const GROUPS: { title: string; type: string }[] = [
    { title: "Deliverables", type: "deliverable" },
    { title: "Features", type: "feature" },
    { title: "Constraints", type: "constraint" },
    { title: "Dates", type: "date" },
    { title: "Responsibilities", type: "responsibility" },
];

// Built ONLY from verified, confirmed quotes. The AI's notes are left out on purpose.
export function buildBrief(items: VerifiedItem[], missing: MissingItem[]): Brief {
    const sections: BriefSection[] = GROUPS.map((g) => {
        const lines = items
            .filter((i) => i.label === "confirmed" && i.type === g.type)
            .map((i) => `"${i.quote}"`);
        return { title: g.title, lines: lines.length ? lines : [TBC] };
    });

    const unclear = items.filter((i) => i.label === "unclear");
    sections.push({
        title: "Unclear wording",
        lines: unclear.length ? unclear.map((i) => `"${i.quote}": ${TBC}`) : ["None found"],
    });

    sections.push({
        title: "Open decisions",
        lines: missing.length ? missing.map((m) => `${m.label}: ${TBC}`) : ["None found"],
    });

    const markdown =
        "# Project brief\n\n" +
        sections.map((s) => `## ${s.title}\n${s.lines.map((l) => `- ${l}`).join("\n")}`).join("\n\n");

    return { sections, markdown };
}

export function buildQuestions(items: VerifiedItem[], missing: MissingItem[]): Question[] {
    const qs: Question[] = [];
    const seen = new Set<string>();

    for (const it of items) {
        if (it.label !== "unclear") continue;
        const k = it.quote.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        qs.push({
            text: `You wrote "${it.quote}". What exactly do you mean by this?`,
            priority: 2,
            kind: "unclear",
            linkedTo: it.quote,
        });
    }

    for (const m of missing) {
        qs.push({ text: m.question, priority: m.priority, kind: "missing", linkedTo: m.key });
    }

    return qs.sort((a, b) => a.priority - b.priority).slice(0, 8);
}
