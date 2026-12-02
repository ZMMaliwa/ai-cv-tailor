import { NextResponse } from "next/server";
import { z } from "zod";
import { fileToText } from "@/lib/parse";
import { matchCvToJob } from "@/lib/matcher";
import { aiProvider, tailorWithAI, type Tailoring } from "@/lib/llm";
import { saveAnalysis } from "@/lib/db";

export const runtime = "nodejs";
export const maxDuration = 60;

const InputSchema = z.object({
  jobTitle: z.string().trim().min(1, "Add the job title").max(200),
  job: z.string().trim().min(50, "Paste the full job advert (at least 50 characters)").max(20000),
  cvText: z.string().trim().max(30000).optional(),
});

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const input = InputSchema.parse({
      jobTitle: form.get("jobTitle"),
      job: form.get("job"),
      cvText: form.get("cvText") || undefined,
    });

    const file = form.get("cvFile");
    const cv = file instanceof File && file.size > 0 ? await fileToText(file) : input.cvText ?? "";
    if (cv.trim().length < 50) {
      return NextResponse.json({ error: "Upload your CV or paste its text." }, { status: 400 });
    }

    const match = matchCvToJob(cv, input.job);

    let ai: Tailoring | null = null;
    let aiError: string | null = null;
    if (aiProvider()) {
      try {
        ai = await tailorWithAI(cv, input.job, match);
      } catch (err) {
        console.error(err);
        aiError = "The AI step failed, so only the keyword match is shown. Try again in a moment.";
      }
    } else {
      aiError = null; // free mode: keyword match + rule-based requirement check only
    }

    const result = { jobTitle: input.jobTitle, match, ai, aiError };
    const id = await saveAnalysis(input.jobTitle, match.score, result).catch((err) => {
      console.error("Could not save analysis", err);
      return null;
    });

    return NextResponse.json({ id, ...result });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid input" }, { status: 400 });
    }
    const message = err instanceof Error ? err.message : "Something went wrong";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
