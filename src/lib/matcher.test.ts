import { describe, expect, it } from "vitest";
import { extractSkills, extractJobSkills, matchCvToJob } from "./matcher";
import { parseModelJson } from "./llm";

describe("extractSkills", () => {
  it("finds skills through their aliases", () => {
    expect(extractSkills("Built APIs with NodeJS and Postgres")).toEqual(
      expect.arrayContaining(["Node.js", "PostgreSQL"]),
    );
  });

  it("does not confuse Java with JavaScript", () => {
    const skills = extractSkills("5 years of JavaScript");
    expect(skills).toContain("JavaScript");
    expect(skills).not.toContain("Java");
  });

  it("does not match short words inside other words", () => {
    expect(extractSkills("good communication, strong team player")).toEqual([]);
  });

  it("handles symbols like C# and CI/CD", () => {
    expect(extractSkills("Experience with C# and CI/CD")).toEqual(expect.arrayContaining(["C#", "CI/CD"]));
  });
});

describe("extractJobSkills", () => {
  it("marks skills under a 'Nice to have' heading as nice-to-have", () => {
    const job = `Requirements:
- React and TypeScript
- Node.js

Nice to have:
- Docker
- AWS`;
    const hits = Object.fromEntries(extractJobSkills(job).map((h) => [h.skill, h.importance]));
    expect(hits).toEqual({
      React: "required",
      TypeScript: "required",
      "Node.js": "required",
      Docker: "nice-to-have",
      AWS: "nice-to-have",
    });
  });

  it("keeps a skill required if it is required anywhere", () => {
    const job = `Docker is a plus.
Must have: Docker and Python`;
    const docker = extractJobSkills(job).find((h) => h.skill === "Docker");
    expect(docker?.importance).toBe("required");
  });
});

describe("matchCvToJob", () => {
  const job = `Requirements:
React, TypeScript, Node.js, PostgreSQL
Nice to have:
Docker`;

  it("weights required skills double", () => {
    // Required: 4 skills x2 = 8, nice: 1 x1 = 1, total 9.
    // CV has React, Node.js, PostgreSQL (6) + Docker (1) = 7 -> 78%.
    const r = matchCvToJob("React, Node.js, PostgreSQL, Docker, Python", job);
    expect(r.score).toBe(78);
    expect(r.missing.map((m) => m.skill)).toEqual(["TypeScript"]);
    expect(r.extra).toEqual(["Python"]);
  });

  it("returns 0 when the job lists no known skills", () => {
    expect(matchCvToJob("React", "We want a hard-working person").score).toBe(0);
  });
});

describe("parseModelJson", () => {
  const valid = {
    summary: "s",
    tailoredBullets: [{ original: "a", improved: "b", why: "c" }],
    gaps: [{ skill: "Docker", suggestion: "build x" }],
    interviewQuestions: ["q1"],
  };

  it("parses JSON wrapped in extra text", () => {
    expect(parseModelJson("Here you go:\n```json\n" + JSON.stringify(valid) + "\n```")).toEqual({
      ...valid,
      otherRequirements: [],
    });
  });

  it("defaults otherRequirements to an empty list for older replies", () => {
    expect(parseModelJson(JSON.stringify(valid)).otherRequirements).toEqual([]);
  });

  it("rejects JSON with the wrong shape", () => {
    expect(() => parseModelJson('{"summary": 1}')).toThrow();
  });
});
