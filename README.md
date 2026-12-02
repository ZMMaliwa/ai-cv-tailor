# AI CV Tailor & Job Matcher

Paste a job advert, upload your CV, and get:

- **A match score (0–100)** from a keyword matcher I wrote, where required skills count double compared to "nice to have" ones
- **Matched and missing skills**, with required and nice-to-have skills separated
- **AI suggestions** from an LLM: a summary written for this job, reworded bullet points with the reason for each change, ways to close each skill gap, and likely interview questions
- **Catches any requirement:** the AI also lists requirements outside the built-in skills list (tools, certifications, licences, years of experience) and checks each one against the CV
- **History** of past analyses saved in PostgreSQL

**Live demo:** https://ai-cv-tailor-three.vercel.app

![screenshot](docs/screenshot.png)

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript |
| Backend | Next.js API routes (Node.js), zod validation |
| AI | Vercel AI Gateway (keyless OIDC auth on Vercel, model fallback), or Anthropic / OpenAI keys; JSON output validated with zod |
| Files | `pdf-parse` (PDF), `mammoth` (DOCX) |
| Database | PostgreSQL (`pg`), JSONB results column |
| Testing / CI | Vitest unit tests, GitHub Actions (type-check, test, build) |
| Hosting | Vercel + Neon/Supabase Postgres |

## How it works

```
Browser form ──► POST /api/analyze
                   │
                   ├─ parse.ts    PDF/DOCX/TXT → plain text
                   ├─ matcher.ts  extract skills from job + CV, mark required vs nice-to-have, weighted score
                   ├─ llm.ts      send CV + job + keyword analysis to the LLM, validate the JSON reply with zod
                   └─ db.ts       save job title, score and result in Postgres (the CV itself is NOT stored)
```

Design decisions worth knowing:

- **The score doesn't depend on AI.** It comes from a skill dictionary with alias matching (`nodejs` → Node.js, `postgres` → PostgreSQL). The matching only counts whole words, so "Java" doesn't match "JavaScript" and "Go" doesn't match "good". That keeps it fast, free and the same every time, and the app still works if the AI call fails.
- **The AI is given the keyword analysis** along with the CV and job advert, so its suggestions focus on the actual gaps.
- **No made-up experience.** The prompt tells the model never to add employers, numbers or skills that aren't in the CV. Where a bullet needs a number, it writes a placeholder like `[X%]` for the user to fill in.
- **Model output is checked before use.** The reply must match a zod schema, and the app retries once if the JSON is invalid.
- **Privacy:** CV text is used only for the analysis and is never written to the database.

## Run it locally

```bash
git clone https://github.com/ZMMaliwa/ai-cv-tailor.git
cd ai-cv-tailor
npm install
cp .env.example .env.local     # add AI_GATEWAY_API_KEY, ANTHROPIC_API_KEY or OPENAI_API_KEY
npm run dev                    # http://localhost:3000
```

The keyword score works without a key. You need a key for the AI suggestions.

### Optional: history with PostgreSQL

1. Create a free database on [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy the connection string.
2. Put it in `.env.local` as `DATABASE_URL=...`
3. `DATABASE_URL=... npm run db:init` creates the `analyses` table.

## Tests

```bash
npm test        # Vitest unit tests for the matcher and AI-response parsing
npm run lint    # TypeScript type-check
```

## Deploy to Vercel

1. Push the repo to GitHub.
2. On [vercel.com](https://vercel.com), click **Add New → Project** and import the repo.
3. AI works through **Vercel AI Gateway** with no key, because the app signs in with the project's OIDC token. Turn on AI Gateway credit for your team (Vercel → AI Gateway). Optionally, add `DATABASE_URL`.
4. Click **Deploy**, then paste the live link at the top of this README.

## Ideas for what's next

- Login so each user sees only their own history
- Export the tailored CV straight to DOCX
- Generate a cover letter from the same analysis
- Load the skill dictionary from the database, and use embeddings to match skills described in different words
