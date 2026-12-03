import { SKILLS, NICE_HINTS } from "./skills";

export type Importance = "required" | "nice-to-have";

export interface SkillHit {
  skill: string;
  importance: Importance;
}

export interface OtherRequirement {
  requirement: string;
  /** true = found in the CV, false = not found, null = can't be checked automatically (e.g. years). */
  inCv: boolean | null;
}

export interface MatchResult {
  /** 0-100, weighted: required skills count double. */
  score: number;
  matched: SkillHit[];
  missing: SkillHit[];
  /** Skills on the CV that the job doesn't ask for (still worth keeping, lower down). */
  extra: string[];
  /** Requirements outside the skills dictionary, found by rules (no AI needed). */
  other: OtherRequirement[];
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

  return { score, matched, missing, extra, other: extractOtherRequirements(job, cv) };
}

// ---------- requirements outside the skills dictionary (rule-based, free) ----------

const KNOWN_ALIASES = new Set(Object.values(SKILLS).flat());
const KNOWN_SKILLS = new Set(Object.keys(SKILLS).map((s) => s.toLowerCase()));

/** Capitalised words that are just ordinary words at the start of a bullet or sentence. */
const COMMON_WORDS = new Set(
  (
    "a an and are as at be by can for from have in is it of on or our the to we will with you your " +
    "about ability able experience experienced knowledge strong good excellent understanding working work " +
    "requirements required requirement responsibilities duties skills skill nice minimum preferred advantageous " +
    "must should would plus bonus team teams develop developing development design build maintain support " +
    "candidate role job position company client clients business new proven solid familiarity proficient " +
    "proficiency qualifications qualification essential key what who why how this that these those all any " +
    "south africa african cape town johannesburg durban pretoria east london remote hybrid onsite office " +
    "monday friday salary benefits apply closing date please only shortlisted candidates will contacted " +
    "valid proven demonstrated hands-on hands familiar familiarity exposure sound basic advanced previous prior " +
    "relevant related similar equivalent deep broad keen passion passionate self-motivated attention " +
    "willingness willing least ideally preferably including such etc using use"
  ).split(" "),
);

/** Verbs that commonly start a responsibilities bullet. */
const BULLET_VERBS = new Set(
  (
    "write deploy build design develop maintain create manage lead implement collaborate ensure participate take " +
    "provide assist troubleshoot test review own drive deliver monitor analyse analyze document communicate mentor " +
    "optimise optimize integrate configure perform conduct prepare coordinate help apply attend identify improve " +
    "report research support debug refactor migrate automate plan contribute engage liaise oversee set handle"
  ).split(" "),
);

const PATTERNS: { re: RegExp; check: "text" | "manual" }[] = [
  { re: /\b\d+\s*\+?\s*(?:-\s*\d+\s*)?years?(?:'|’)?\s+(?:of\s+)?(?:\w+\s+){0,3}experience\b/gi, check: "manual" },
  { re: /\bdriver(?:'|’)?s\s+licen[cs]e\b/gi, check: "text" },
  { re: /\bown\s+(?:car|transport|vehicle)\b/gi, check: "text" },
  { re: /\b(?:matric|grade\s*12|national\s+senior\s+certificate)\b/gi, check: "text" },
  {
    re: /\b(?:bachelor(?:'|’)?s?|honours|master(?:'|’)?s?|degree|diploma|bsc|bcom|btech|msc|nqf\s*\d+)\b(?:\s+(?:in|of)(?:\s+(?!or\b|and\b|a\b|related\b)[\w&-]+){1,3})?/gi,
    check: "text",
  },
  { re: /\b(?:[A-Z][\w+#.-]*\s+){1,4}certified(?:\s+[A-Z][\w+#.-]*){0,3}/g, check: "text" },
  { re: /\b(?:[A-Z][\w+#.-]*\s+){1,4}certification\b/g, check: "text" },
  { re: /\b(?:afrikaans|isizulu|zulu|isixhosa|xhosa|sesotho|setswana|french|german|portuguese)\b/gi, check: "text" },
];

/** Lines that describe requirements (bullets or lines under a requirements-type heading). */
function requirementLines(job: string): string[] {
  const lines = job.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // Short adverts with no structure: use everything.
  if (lines.length < 4) return lines;
  const out: string[] = [];
  let inReq = false;
  for (const line of lines) {
    if (/^#*\s*[a-z][a-z /&'-]{1,49}:?\s*$/i.test(line) && line.split(/\s+/).length <= 6) {
      inReq = /require|qualif|skill|experience|nice|advantag|must|looking for|you have|about you|competenc/i.test(line);
      continue;
    }
    if (inReq || /^[-•*·▪●–]|^\d+[.)]/.test(line)) out.push(line);
  }
  return out.length ? out : lines;
}

function isKnownSkill(term: string): boolean {
  const t = term.toLowerCase();
  return KNOWN_SKILLS.has(t) || KNOWN_ALIASES.has(t) || extractSkills(term).length > 0;
}

function cvMentions(cv: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, "i").test(cv);
}

/**
 * Find requirements the skills dictionary doesn't know about:
 * - named tools/products/frameworks written with capitals or as acronyms (SAP, Salesforce, Jira)
 * - patterns: years of experience, degrees, certifications, licences, languages
 * Each is checked against the CV with a whole-word search.
 */
export function extractOtherRequirements(job: string, cv: string, limit = 15): OtherRequirement[] {
  const found = new Map<string, OtherRequirement>();
  const add = (raw: string, check: "text" | "manual", fromPattern = false) => {
    const requirement = raw.replace(/\s+/g, " ").replace(/[.,;:]+$/, "").trim();
    const key = requirement.toLowerCase();
    if (requirement.length < 2 || found.has(key)) return;
    if (!fromPattern && isKnownSkill(requirement)) return;
    found.set(key, { requirement, inCv: check === "manual" ? null : cvMentions(cv, requirement) });
  };

  for (const line of requirementLines(job)) {
    for (const { re, check } of PATTERNS) {
      for (const m of line.matchAll(re)) add(m[0], check, true);
    }
    // Named things: capitalised words or acronyms not at the very start of the line,
    // grouped when adjacent ("Microsoft Dynamics 365", "Google Analytics").
    const body = line.replace(/^[-•*·▪●–\d.)\s]+/, "");
    const words = body.split(/\s+/);
    let group: string[] = [];
    const flush = () => {
      const phrase = group.join(" ").replace(/[(),;:]+/g, "").trim();
      group = [];
      if (!phrase) return;
      const parts = phrase.split(" ");
      if (parts.every((p) => COMMON_WORDS.has(p.toLowerCase()))) return;
      add(phrase, "text");
    };
    words.forEach((w, i) => {
      const clean = w.replace(/^[("']+|[)"',;:.!?]+$/g, "");
      const looksNamed =
        /^[A-Z][a-zA-Z0-9+#.-]*$/.test(clean) &&
        !(i === 0 && /^[A-Z][a-z]+$/.test(clean) && COMMON_WORDS.has(clean.toLowerCase())) &&
        // Bullets often start with a verb ("Write tests", "Deploy to AWS"); that's not a product name.
        !(i === 0 && BULLET_VERBS.has(clean.toLowerCase()));
      const isAcronym = /^[A-Z0-9][A-Z0-9+#&./-]{1,9}$/.test(clean) && /[A-Z]/.test(clean);
      const isVersion = group.length > 0 && /^\d{2,4}$/.test(clean);
      if ((looksNamed && !(i === 0 && !isAcronym && COMMON_WORDS.has(clean.toLowerCase()))) || isAcronym || isVersion) {
        if (!COMMON_WORDS.has(clean.toLowerCase()) || isAcronym) group.push(clean);
        else flush();
      } else flush();
      if (/[,;:.!?)]$/.test(w)) flush();
    });
    flush();
  }
  // Drop items that are part of a longer item ("BSc" inside "BSc in Computer Science").
  const items = [...found.values()];
  const kept = items.filter(
    (a) =>
      !items.some(
        (b) => b !== a && b.requirement.length > a.requirement.length && cvMentions(b.requirement, a.requirement),
      ),
  );
  // A combined item counts as "in CV" if its main named part is in the CV.
  return kept.slice(0, limit);
}
