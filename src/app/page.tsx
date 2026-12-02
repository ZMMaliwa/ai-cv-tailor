"use client";

import { useEffect, useState } from "react";
import type { MatchResult } from "@/lib/matcher";
import type { Tailoring } from "@/lib/llm";

interface Result {
  id: number | null;
  jobTitle: string;
  match: MatchResult;
  ai: Tailoring | null;
  aiError: string | null;
}

interface HistoryItem {
  id: number;
  job_title: string;
  score: number;
  created_at: string;
}

function scoreLabel(score: number) {
  if (score >= 75) return { text: "Strong match", cls: "good" };
  if (score >= 50) return { text: "Decent match", cls: "ok" };
  return { text: "Weak match", cls: "bad" };
}

export default function Home() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [copied, setCopied] = useState<number | null>(null);

  async function loadHistory() {
    const res = await fetch("/api/history");
    if (res.ok) setHistory((await res.json()).items);
  }
  useEffect(() => {
    loadHistory();
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/analyze", { method: "POST", body: new FormData(e.currentTarget) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Request failed");
      setResult(data);
      loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }

  async function copy(text: string, i: number) {
    await navigator.clipboard.writeText(text);
    setCopied(i);
    setTimeout(() => setCopied(null), 1500);
  }

  const label = result ? scoreLabel(result.match.score) : null;

  return (
    <main>
      <header>
        <h1>AI CV Tailor &amp; Job Matcher</h1>
        <p className="muted">
          Paste a job advert, add your CV, and see how well they match, what&apos;s missing, and how to reword your
          bullets for this role.
        </p>
      </header>

      <form onSubmit={onSubmit} className="card">
        <label>
          Job title
          <input name="jobTitle" placeholder="e.g. Intermediate Full-Stack Developer" required />
        </label>
        <label>
          Job advert
          <textarea name="job" rows={10} placeholder="Paste the full job advert here" required />
        </label>
        <div className="row">
          <label>
            Upload CV (PDF, DOCX or TXT)
            <input name="cvFile" type="file" accept=".pdf,.docx,.txt,.md" />
          </label>
          <span className="muted or">or</span>
          <label className="grow">
            Paste CV text
            <textarea name="cvText" rows={4} placeholder="Paste your CV text instead of uploading" />
          </label>
        </div>
        <button disabled={loading}>{loading ? "Analysing…" : "Analyse match"}</button>
        {error && <p className="error">{error}</p>}
      </form>

      {result && label && (
        <section className="results">
          <div className="card score">
            <div className={`dial ${label.cls}`}>{result.match.score}</div>
            <div>
              <h2>{label.text}</h2>
              <p className="muted">
                Keyword match for <strong>{result.jobTitle}</strong>. Required skills count double.
              </p>
            </div>
          </div>

          <div className="grid">
            <div className="card">
              <h3>Matched skills</h3>
              <div className="chips">
                {result.match.matched.map((s) => (
                  <span key={s.skill} className="chip good">{s.skill}</span>
                ))}
                {result.match.matched.length === 0 && <p className="muted">None found.</p>}
              </div>
            </div>
            <div className="card">
              <h3>Missing skills</h3>
              <div className="chips">
                {result.match.missing.map((s) => (
                  <span key={s.skill} className={`chip ${s.importance === "required" ? "bad" : "ok"}`}>
                    {s.skill}
                    {s.importance === "nice-to-have" && " (nice to have)"}
                  </span>
                ))}
                {result.match.missing.length === 0 && <p className="muted">Nothing missing.</p>}
              </div>
            </div>
          </div>

          {(() => {
            const other = result.ai?.otherRequirements?.length ? result.ai.otherRequirements : result.match.other;
            if (!other.length) return null;
            return (
              <div className="card">
                <h3>Other requirements in the advert</h3>
                <p className="muted small">
                  Tools, qualifications and conditions outside the built-in skills list, checked against your CV.
                </p>
                <div className="chips">
                  {other.map((r) => (
                    <span
                      key={r.requirement}
                      className={`chip ${r.inCv === true ? "good" : r.inCv === false ? "bad" : "ok"}`}
                      title={r.inCv === null ? "Check this one yourself" : r.inCv ? "Found in your CV" : "Not found in your CV"}
                    >
                      {r.inCv === true ? "✓ " : r.inCv === false ? "✗ " : "? "}
                      {r.requirement}
                    </span>
                  ))}
                </div>
                <p className="muted small">✓ in your CV · ✗ not found · ? check yourself</p>
              </div>
            );
          })()}

          {result.aiError && <p className="notice">{result.aiError}</p>}

          {result.ai && (
            <>
              <div className="card">
                <h3>Tailored summary</h3>
                <p>{result.ai.summary}</p>
                <button className="secondary" onClick={() => copy(result.ai!.summary, -1)}>
                  {copied === -1 ? "Copied" : "Copy"}
                </button>
              </div>

              <div className="card">
                <h3>Improved bullet points</h3>
                {result.ai.tailoredBullets.map((b, i) => (
                  <div key={i} className="bullet">
                    <p className="muted strike">{b.original}</p>
                    <p>
                      <strong>{b.improved}</strong>
                    </p>
                    <p className="muted small">{b.why}</p>
                    <button className="secondary" onClick={() => copy(b.improved, i)}>
                      {copied === i ? "Copied" : "Copy"}
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid">
                <div className="card">
                  <h3>How to close the gaps</h3>
                  <ul>
                    {result.ai.gaps.map((g) => (
                      <li key={g.skill}>
                        <strong>{g.skill}:</strong> {g.suggestion}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="card">
                  <h3>Likely interview questions</h3>
                  <ol>
                    {result.ai.interviewQuestions.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ol>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {history.length > 0 && (
        <section className="card">
          <h3>Recent analyses</h3>
          <table>
            <thead>
              <tr>
                <th>Job</th>
                <th>Score</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td>{h.job_title}</td>
                  <td>
                    <span className={`chip ${scoreLabel(h.score).cls}`}>{h.score}</span>
                  </td>
                  <td>{new Date(h.created_at).toLocaleDateString("en-ZA")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <footer className="muted small">
        Built by Zukisa Maliwa with Next.js, TypeScript and PostgreSQL. Your CV is not stored, only the
        job title and results.
      </footer>
    </main>
  );
}
