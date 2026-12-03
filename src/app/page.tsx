"use client";

import { useEffect, useRef, useState } from "react";
import type { MatchResult } from "@/lib/matcher";
import type { Tailoring } from "@/lib/llm";
import { Icon } from "@/components/icons";
import { ThemeToggle } from "@/components/theme";
import { SAMPLE_CV, SAMPLE_JOB, SAMPLE_TITLE } from "@/lib/sample";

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

function verdict(score: number) {
  if (score >= 75) return { text: "Strong match", tone: "good", note: "You meet most of what they're asking for. Apply, and lead with the matched skills." };
  if (score >= 50) return { text: "Decent match", tone: "warn", note: "Worth applying. Close one or two of the required gaps first, or address them in your cover letter." };
  return { text: "Weak match", tone: "bad", note: "Several required skills are missing. Consider a closer role, or build the missing skills first." };
}

const MAX_MB = 5;

export default function Home() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const [jobTitle, setJobTitle] = useState("");
  const [job, setJob] = useState("");
  const [cvMode, setCvMode] = useState<"upload" | "paste">("upload");
  const [cvText, setCvText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const jobReady = jobTitle.trim().length > 1 && job.trim().length > 40;
  const cvReady = cvMode === "upload" ? !!file : cvText.trim().length > 40;

  async function loadHistory() {
    try {
      const res = await fetch("/api/history");
      if (res.ok) setHistory((await res.json()).items);
    } catch {}
  }
  useEffect(() => { loadHistory(); }, []);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 1800);
  }

  function pickFile(f: File | undefined | null) {
    if (!f) return;
    if (!/\.(pdf|docx|txt|md)$/i.test(f.name)) return setError("Please upload a PDF, Word (.docx) or text file.");
    if (f.size > MAX_MB * 1024 * 1024) return setError(`That file is over ${MAX_MB} MB. Try a smaller export, or paste the text instead.`);
    setError(null);
    setFile(f);
  }

  function useExample() {
    setJobTitle(SAMPLE_TITLE);
    setJob(SAMPLE_JOB);
    setCvMode("paste");
    setCvText(SAMPLE_CV);
    setFile(null);
    setError(null);
    notify("Example loaded. Press Analyse.");
  }

  async function analyse() {
    if (!jobReady || !cvReady || loading) return;
    setLoading(true);
    setError(null);
    const fd = new FormData();
    fd.set("jobTitle", jobTitle.trim());
    fd.set("job", job);
    if (cvMode === "upload" && file) fd.set("cvFile", file);
    else fd.set("cvText", cvText);
    try {
      const res = await fetch("/api/analyze", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
      setResult(data);
      loadHistory();
      if (window.innerWidth < 960) setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify("Copied to clipboard");
    } catch {
      notify("Couldn't copy. Select the text instead.");
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="/">
            <span className="brand-mark"><Icon.Logo /></span>
            <span>CV Tailor<small>Job matcher</small></span>
          </a>
          <div className="topbar-actions">
            <a className="btn btn-ghost btn-sm" href="https://github.com/ZMMaliwa/ai-cv-tailor" target="_blank" rel="noreferrer">
              <Icon.Github /> <span className="hide-sm">Source</span>
            </a>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="container">
        <section className="hero">
          <span className="eyebrow"><Icon.Sparkles width={14} height={14} /> Free · no sign-up · CV not stored</span>
          <h1>Will your CV get past this job advert?</h1>
          <p>Paste a job advert and add your CV. In seconds you&apos;ll see your match score, the skills you&apos;re missing, and what to fix before you apply.</p>
        </section>

        <div className="workspace page" style={{ paddingTop: 8 }}>
          {/* ---------------- Inputs ---------------- */}
          <form
            className="panel-left card"
            onSubmit={(e) => { e.preventDefault(); analyse(); }}
            onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") analyse(); }}
            noValidate
          >
            <div className="card-head">
              <div className="card-title">Your details</div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={useExample}>
                <Icon.Sparkles /> Try an example
              </button>
            </div>

            <div className="card-pad stack-lg">
              <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
                <legend className="row" style={{ fontWeight: 650, marginBottom: 12 }}>
                  <span className={`step-num ${jobReady ? "done" : ""}`}>{jobReady ? <Icon.Check width={13} height={13} /> : 1}</span>
                  The job
                </legend>
                <div className="field">
                  <label className="label" htmlFor="jobTitle">Job title</label>
                  <input id="jobTitle" className="input" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g. Intermediate Full-Stack Developer" autoComplete="off" />
                </div>
                <div className="field">
                  <label className="label" htmlFor="job">
                    Job advert <span className="hint tabular">{job.trim() ? `${job.trim().split(/\s+/).length} words` : "Paste the full advert"}</span>
                  </label>
                  <textarea id="job" className="textarea" rows={8} value={job} onChange={(e) => setJob(e.target.value)} placeholder="Paste everything: responsibilities, requirements, nice-to-haves…" />
                </div>
              </fieldset>

              <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
                <legend className="row" style={{ fontWeight: 650, marginBottom: 12, width: "100%" }}>
                  <span className={`step-num ${cvReady ? "done" : ""}`}>{cvReady ? <Icon.Check width={13} height={13} /> : 2}</span>
                  Your CV
                </legend>
                <div className="segmented" role="tablist" aria-label="How to add your CV">
                  <button type="button" role="tab" aria-selected={cvMode === "upload"} onClick={() => setCvMode("upload")}><Icon.Upload width={14} height={14} /> Upload file</button>
                  <button type="button" role="tab" aria-selected={cvMode === "paste"} onClick={() => setCvMode("paste")}><Icon.File width={14} height={14} /> Paste text</button>
                </div>

                {cvMode === "upload" ? (
                  file ? (
                    <div className="file-pill">
                      <Icon.File />
                      <span>{file.name}</span>
                      <span className="faint small tabular" style={{ flex: "none" }}>{(file.size / 1024).toFixed(0)} KB</span>
                      <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label="Remove file" onClick={() => setFile(null)}><Icon.X /></button>
                    </div>
                  ) : (
                    <label
                      className={`dropzone ${drag ? "drag" : ""}`}
                      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                      onDragLeave={() => setDrag(false)}
                      onDrop={(e) => { e.preventDefault(); setDrag(false); pickFile(e.dataTransfer.files[0]); }}
                    >
                      <Icon.Upload />
                      <span><strong>Click to upload</strong> or drag your CV here</span>
                      <span className="small faint">PDF, Word (.docx) or TXT · up to {MAX_MB} MB</span>
                      <input ref={fileInput} type="file" className="sr-only" accept=".pdf,.docx,.txt,.md" onChange={(e) => pickFile(e.target.files?.[0])} />
                    </label>
                  )
                ) : (
                  <div className="field">
                    <label className="sr-only" htmlFor="cvText">CV text</label>
                    <textarea id="cvText" className="textarea" rows={7} value={cvText} onChange={(e) => setCvText(e.target.value)} placeholder="Paste the text of your CV here" />
                  </div>
                )}
              </fieldset>

              {error && <div className="notice error" role="alert"><Icon.Alert /> {error}</div>}

              <div className="stack" style={{ gap: 8 }}>
                <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={!jobReady || !cvReady || loading}>
                  {loading ? <><span className="spinner" /> Analysing…</> : <>Analyse my match <Icon.Arrow /></>}
                </button>
                <p className="small faint" style={{ textAlign: "center" }}>
                  {!jobReady ? "Add the job title and advert to continue." : !cvReady ? "Now add your CV." : <>Press <span className="kbd">Ctrl</span> + <span className="kbd">Enter</span> to analyse</>}
                </p>
              </div>
            </div>
          </form>

          {/* ---------------- Results ---------------- */}
          <div ref={resultsRef} className="stack-lg" aria-live="polite">
            {loading ? <ResultsSkeleton /> : result ? <Results result={result} onCopy={copy} /> : <Welcome />}
            {history.length > 0 && <HistoryCard items={history} />}
          </div>
        </div>
      </main>

      <footer className="footer">
        <div className="container">
          <span>Built by Zukisa Maliwa · Next.js, TypeScript, PostgreSQL</span>
          <span>Your CV is never stored, only the job title and score.</span>
        </div>
      </footer>
      <div className={`toast ${toast ? "show" : ""}`} role="status">{toast && <><Icon.Check width={16} height={16} /> {toast}</>}</div>
    </>
  );
}

function Welcome() {
  return (
    <div className="card card-pad">
      <div className="empty" style={{ padding: "24px 8px", textAlign: "left" }}>
        <div className="empty-icon" style={{ margin: "0 0 16px" }}><Icon.Target /></div>
        <h3>Your results will appear here</h3>
        <p style={{ marginBottom: 18 }}>Here&apos;s what you&apos;ll get:</p>
        <ul className="welcome-steps">
          {[
            ["Match score out of 100", "Required skills count double, so the score reflects what matters to the employer."],
            ["Skills you have and skills you're missing", "Each missing skill is marked as required or nice to have."],
            ["Other requirements", "Degrees, licences, years of experience and tools, checked against your CV."],
          ].map(([t, d], i) => (
            <li key={t}><span className="step-num">{i + 1}</span><span><strong style={{ color: "var(--text)" }}>{t}</strong><br /><span className="small">{d}</span></span></li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <div className="stack-lg" aria-busy="true" aria-label="Analysing">
      <div className="card card-pad score-card">
        <div className="skeleton" style={{ width: 112, height: 112, borderRadius: "50%" }} />
        <div className="stack" style={{ flex: 1 }}><div className="skeleton" style={{ height: 22, width: "45%" }} /><div className="skeleton" style={{ height: 14, width: "85%" }} /><div className="skeleton" style={{ height: 14, width: "70%" }} /></div>
      </div>
      <div className="grid-2">{[0, 1].map((i) => <div key={i} className="card card-pad stack"><div className="skeleton" style={{ height: 16, width: "40%" }} /><div className="skeleton" style={{ height: 60 }} /></div>)}</div>
    </div>
  );
}

function ScoreRing({ score, tone }: { score: number; tone: string }) {
  const r = 46, c = 2 * Math.PI * r;
  const [shown, setShown] = useState(0);
  useEffect(() => { const t = setTimeout(() => setShown(score), 30); return () => clearTimeout(t); }, [score]);
  return (
    <div className={`ring tone-${tone}`} role="img" aria-label={`Match score ${score} out of 100`}>
      <svg width="112" height="112" viewBox="0 0 112 112">
        <circle className="track" cx="56" cy="56" r={r} />
        <circle className="value" cx="56" cy="56" r={r} stroke="currentColor" strokeDasharray={c} strokeDashoffset={c * (1 - shown / 100)} />
      </svg>
      <div className="num" style={{ color: "var(--text)" }}>{score}<small>/100</small></div>
    </div>
  );
}

function Results({ result, onCopy }: { result: Result; onCopy: (t: string) => void }) {
  const v = verdict(result.match.score);
  const requiredMissing = result.match.missing.filter((s) => s.importance === "required");
  const other = result.ai?.otherRequirements?.length ? result.ai.otherRequirements : result.match.other;
  return (
    <div className="stack-lg fade-in">
      <section className="card card-pad score-card">
        <ScoreRing score={result.match.score} tone={v.tone} />
        <div className="stack" style={{ gap: 6 }}>
          <span className={`chip ${v.tone}`} style={{ width: "fit-content" }}><span className="dot" /> {v.text}</span>
          <h2 style={{ fontSize: 20 }}>{result.jobTitle}</h2>
          <p className="muted">{v.note}</p>
          <p className="small faint tabular">
            {result.match.matched.length} matched · {requiredMissing.length} required missing · {result.match.missing.length - requiredMissing.length} nice-to-have missing
          </p>
        </div>
      </section>

      <div className="grid-2">
        <section className="card card-pad stack">
          <h3 className="card-title"><span className="chip good" style={{ padding: "2px 8px" }}>{result.match.matched.length}</span> Skills you have</h3>
          {result.match.matched.length ? (
            <div className="chips">{result.match.matched.map((s) => <span key={s.skill} className="chip good"><Icon.Check width={13} height={13} /> {s.skill}</span>)}</div>
          ) : <p className="muted small">None of the advert&apos;s listed skills were found in your CV.</p>}
        </section>
        <section className="card card-pad stack">
          <h3 className="card-title"><span className="chip bad" style={{ padding: "2px 8px" }}>{result.match.missing.length}</span> Skills to add or show</h3>
          {result.match.missing.length ? (
            <>
              <div className="chips">
                {result.match.missing.map((s) => (
                  <span key={s.skill} className={`chip ${s.importance === "required" ? "bad" : "warn"}`}>{s.skill}</span>
                ))}
              </div>
              <p className="small faint"><span className="chip bad" style={{ padding: "0 6px", fontSize: 11 }}>red</span> required · <span className="chip warn" style={{ padding: "0 6px", fontSize: 11 }}>amber</span> nice to have</p>
            </>
          ) : <p className="muted small">Nothing missing. Great!</p>}
        </section>
      </div>

      {other.length > 0 && (
        <section className="card card-pad stack">
          <div>
            <h3 className="card-title">Other requirements in the advert</h3>
            <p className="card-sub">Qualifications, tools and conditions, checked against your CV.</p>
          </div>
          <div className="chips">
            {other.map((r) => (
              <span key={r.requirement} className={`chip ${r.inCv === true ? "good" : r.inCv === false ? "bad" : ""}`}
                title={r.inCv === null ? "Couldn't tell. Check this one yourself." : r.inCv ? "Found in your CV" : "Not found in your CV"}>
                {r.inCv === true ? <Icon.Check width={13} height={13} /> : r.inCv === false ? <Icon.X width={13} height={13} /> : "?"} {r.requirement}
              </span>
            ))}
          </div>
        </section>
      )}

      {result.aiError && <div className="notice info"><Icon.Alert /> {result.aiError}</div>}

      {result.ai && (
        <>
          <section className="card card-pad stack">
            <div className="row">
              <h3 className="card-title"><Icon.Sparkles width={16} height={16} /> Tailored summary</h3>
              <span className="spacer" />
              <button className="btn btn-secondary btn-sm" onClick={() => onCopy(result.ai!.summary)}><Icon.Copy /> Copy</button>
            </div>
            <p>{result.ai.summary}</p>
          </section>

          <section className="card card-pad">
            <h3 className="card-title" style={{ marginBottom: 14 }}>Stronger bullet points</h3>
            {result.ai.tailoredBullets.map((b, i) => (
              <div key={i} className="bullet">
                <p className="before">{b.original}</p>
                <div className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                  <p className="after" style={{ flex: 1 }}>{b.improved}</p>
                  <button className="btn btn-ghost btn-icon btn-sm" aria-label="Copy improved bullet" onClick={() => onCopy(b.improved)}><Icon.Copy /></button>
                </div>
                <p className="small muted">{b.why}</p>
              </div>
            ))}
          </section>

          <div className="grid-2">
            <section className="card card-pad stack">
              <h3 className="card-title">How to close the gaps</h3>
              <ul className="list">{result.ai.gaps.map((g) => <li key={g.skill}><strong>{g.skill}:</strong> <span className="muted">{g.suggestion}</span></li>)}</ul>
            </section>
            <section className="card card-pad stack">
              <h3 className="card-title">Interview questions to prepare</h3>
              <ol className="list">{result.ai.interviewQuestions.map((q) => <li key={q}>{q}</li>)}</ol>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function HistoryCard({ items }: { items: HistoryItem[] }) {
  return (
    <section className="card">
      <div className="card-head"><h3 className="card-title"><Icon.History width={16} height={16} /> Recent analyses</h3><span className="small faint">Shared, anonymous</span></div>
      <div style={{ overflowX: "auto" }}>
        <table className="table">
          <thead><tr><th>Job</th><th style={{ width: 160 }}>Score</th><th style={{ width: 110 }}>Date</th></tr></thead>
          <tbody>
            {items.slice(0, 8).map((h) => {
              const v = verdict(h.score);
              return (
                <tr key={h.id}>
                  <td style={{ fontWeight: 550 }}>{h.job_title}</td>
                  <td>
                    <div className="row" style={{ flexWrap: "nowrap" }}>
                      <div className="meter" style={{ flex: 1 }}><span style={{ width: `${h.score}%`, background: `var(--${v.tone})` }} /></div>
                      <span className="tabular small" style={{ width: 26, textAlign: "right" }}>{h.score}</span>
                    </div>
                  </td>
                  <td className="tabular muted small">{new Date(h.created_at).toLocaleDateString("en-ZA", { day: "numeric", month: "short" })}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
