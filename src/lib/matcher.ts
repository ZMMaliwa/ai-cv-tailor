import { SKILLS, NICE_HINTS } from "./skills";

export type Importance = "required" | "nice-to-have";

export interface SkillHit {
  skill: string;
  importance: Importance;
}

export interface MatchResult {
  /** 0-100, weighted: required skills count double. */
  score: number;
  matched: SkillHit[];
  missing: SkillHit[];
  /** Skills on the CV that the job doesn't ask for (still worth keeping, lower down). */
  extra: string[];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Build a regex per alias that only matches whole tokens, so "java" doesn't
 * match "javascript" and "go" doesn't match "good".
 */
function aliasRegex(alias: string): RegExp {
  return new RegExp(`(^|[^a-z0-9+#.])${escape(alias)}(?=$|[^a-z0-9+#])`, "i");
}

const COMPILED = Object.entries(SKILLS).map(([skill, aliases]) => ({
  skill,
  patterns: aliases.map(aliasRegex),
}));

/** Return the canonical skills mentioned anywhere in the text. */
export function extractSkills(text: string): string[] {
  const t = text.toLowerCase();
  return COMPILED.filter(({ patterns }) => patterns.some((p) => p.test(t))).map((s) => s.skill);
}

/**
 * Split a job advert into lines and decide, per skill, whether it appears in a
 * "nice to have" part of the advert. Anything else counts as required.
 */
export function extractJobSkills(job: string): SkillHit[] {
  const lines = job.split(/\r?\n/);
  let inNiceSection = false;
  const found = new Map<string, Importance>();

  for (const raw of lines) {
    const line = raw.toLowerCase();
    // A heading such as "Nice to have:" switches section until the next heading.
    if (/^\s*[a-z /&-]{2,40}:\s*$/.test(line) || /^#+\s/.test(line)) {
      inNiceSection = NICE_HINTS.some((h) => line.includes(h));
    }
    const lineIsNice = inNiceSection || NICE_HINTS.some((h) => line.includes(h));

    for (const skill of extractSkills(line)) {
      const importance: Importance = lineIsNice ? "nice-to-have" : "required";
      // If a skill is required anywhere, keep it required.
      if (found.get(skill) !== "required") found.set(skill, importance);
    }
  }
  return [...found].map(([skill, importance]) => ({ skill, importance }));
}

export function matchCvToJob(cv: string, job: string): MatchResult {
  const jobSkills = extractJobSkills(job);
  const cvSkills = new Set(extractSkills(cv));

  const matched = jobSkills.filter((s) => cvSkills.has(s.skill));
  const missing = jobSkills.filter((s) => !cvSkills.has(s.skill));
  const jobSet = new Set(jobSkills.map((s) => s.skill));
  const extra = [...cvSkills].filter((s) => !jobSet.has(s));

  const weight = (s: SkillHit) => (s.importance === "required" ? 2 : 1);
  const total = jobSkills.reduce((n, s) => n + weight(s), 0);
  const got = matched.reduce((n, s) => n + weight(s), 0);
  const score = total === 0 ? 0 : Math.round((got / total) * 100);

  return { score, matched, missing, extra };
}
