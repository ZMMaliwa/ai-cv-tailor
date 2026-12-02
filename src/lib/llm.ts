import { z } from "zod";
import { getVercelOidcToken } from "@vercel/oidc";
import type { MatchResult } from "./matcher";

/** The shape we ask the model to return. Validated with zod before use. */
export const TailoringSchema = z.object({
  summary: z.string().describe("A 2-3 sentence professional summary tailored to this job"),
  tailoredBullets: z
    .array(z.object({ original: z.string(), improved: z.string(), why: z.string() }))
    .max(8),
  gaps: z.array(z.object({ skill: z.string(), suggestion: z.string() })).max(8),
  interviewQuestions: z.array(z.string()).max(5),
  // Requirements our keyword dictionary doesn't know about, found by the model.
  otherRequirements: z
    .array(z.object({ requirement: z.string(), inCv: z.boolean().nullable() }))
    .max(15)
    .default([]),
});
export type Tailoring = z.infer<typeof TailoringSchema>;

const SYSTEM_PROMPT = `You are an experienced technical recruiter and CV coach in the South African tech market.
You help a developer tailor their CV to one specific job advert.
Rules:
- Never invent experience, employers, numbers or skills that are not in the CV. If a bullet would be stronger with a metric, say so in "why" and use a placeholder like [X%] instead of making one up.
- Rewrite bullets to lead with a strong verb, mention the technologies the job asks for (only if the CV shows them) and keep each under 30 words.
- For gaps, suggest a concrete, honest way to close each one (a small project, a course, or wording that surfaces related experience already in the CV).
- In "otherRequirements", list every requirement in the job advert (tools, platforms, certifications, languages, licences, years of experience, domain knowledge) that is NOT already in the keyword analysis below, and say whether the CV shows it.
- Reply with JSON only, no markdown fences, matching exactly:
{"summary": string, "tailoredBullets": [{"original": string, "improved": string, "why": string}], "gaps": [{"skill": string, "suggestion": string}], "interviewQuestions": [string], "otherRequirements": [{"requirement": string, "inCv": boolean}]}`;

function userPrompt(cv: string, job: string, match: MatchResult) {
  return `JOB ADVERT:
"""${job.slice(0, 12000)}"""

CV:
"""${cv.slice(0, 16000)}"""

KEYWORD ANALYSIS (from our own matcher):
- Score: ${match.score}/100
- Matched: ${match.matched.map((m) => m.skill).join(", ") || "none"}
- Missing required: ${match.missing.filter((m) => m.importance === "required").map((m) => m.skill).join(", ") || "none"}
- Missing nice-to-have: ${match.missing.filter((m) => m.importance === "nice-to-have").map((m) => m.skill).join(", ") || "none"}

Pick the 4-6 CV bullets most relevant to this job and improve them, list the gaps, and give up to 5 likely interview questions.`;
}

/** Pull the first JSON object out of a model reply, in case it adds text around it. */
export function parseModelJson(text: string): Tailoring {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("Model did not return JSON");
  return TailoringSchema.parse(JSON.parse(text.slice(start, end + 1)));
}

async function callAnthropic(system: string, user: string): Promise<string> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-haiku-5-5",
      max_tokens: 2000,
      system,
      messages: [{ role: "user", content: user }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic API error ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.content?.map((c: { text?: string }) => c.text ?? "").join("") ?? "";
}

async function callOpenAI(system: string, user: string): Promise<string> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI API error ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? "";
}

/**
 * Vercel AI Gateway: one OpenAI-compatible endpoint for many models.
 * On Vercel it authenticates with the project's OIDC token, so no API key is
 * stored anywhere. Elsewhere, set AI_GATEWAY_API_KEY.
 * Models are tried in order, so if one isn't available on the current plan
 * (the free credit covers a limited set) the next one is used.
 */
const GATEWAY_MODELS = [
  process.env.AI_GATEWAY_MODEL,
  "google/gemini-2.5-flash-lite",
  "anthropic/claude-haiku-4.5",
  "openai/gpt-5-nano",
].filter(Boolean) as string[];

async function gatewayToken(): Promise<string | null> {
  if (process.env.AI_GATEWAY_API_KEY) return process.env.AI_GATEWAY_API_KEY;
  if (!process.env.VERCEL) return null;
  try {
    return await getVercelOidcToken();
  } catch {
    return null;
  }
}

async function callGateway(system: string, user: string): Promise<string> {
  const token = await gatewayToken();
  if (!token) throw new Error("AI Gateway not available");
  let lastError = "";
  for (const model of GATEWAY_MODELS) {
    const res = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (res.ok) {
      const data = await res.json();
      return data.choices?.[0]?.message?.content ?? "";
    }
    lastError = `AI Gateway error ${res.status} (${model}): ${(await res.text()).slice(0, 300)}`;
    // 401/402 mean the account itself can't use the gateway: no point trying other models.
    if (res.status === 401 || res.status === 402) break;
  }
  throw new Error(lastError);
}

type Provider = "anthropic" | "openai" | "gateway";

export function aiProvider(): Provider | null {
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (process.env.OPENAI_API_KEY) return "openai";
  // AI Gateway costs money beyond its free credit (which needs card verification),
  // so it's opt-in: set AI_GATEWAY_API_KEY, or AI_GATEWAY_ENABLED=true on Vercel.
  if (process.env.AI_GATEWAY_API_KEY || process.env.AI_GATEWAY_ENABLED === "true") return "gateway";
  return null;
}

export async function tailorWithAI(cv: string, job: string, match: MatchResult): Promise<Tailoring> {
  const provider = aiProvider();
  if (!provider) throw new Error("No AI configured. Deploy on Vercel (AI Gateway) or set an API key.");
  const call = { anthropic: callAnthropic, openai: callOpenAI, gateway: callGateway }[provider];
  const prompt = userPrompt(cv, job, match);

  // One retry if the model returns invalid JSON.
  try {
    return parseModelJson(await call(SYSTEM_PROMPT, prompt));
  } catch (err) {
    if (err instanceof Error && /API error|Gateway/.test(err.message)) throw err;
    return parseModelJson(await call(SYSTEM_PROMPT, prompt + "\n\nReturn ONLY valid JSON."));
  }
}
