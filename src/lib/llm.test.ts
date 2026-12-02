import { afterEach, describe, expect, it, vi } from "vitest";
import { tailorWithAI, aiProvider } from "./llm";
import { matchCvToJob } from "./matcher";

const reply = {
  summary: "s",
  tailoredBullets: [],
  gaps: [],
  interviewQuestions: [],
  otherRequirements: [{ requirement: "SAP", inCv: false }],
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("AI Gateway", () => {
  it("is not used on Vercel unless enabled, so nothing is ever billed by accident", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("AI_GATEWAY_API_KEY", "");
    vi.stubEnv("AI_GATEWAY_ENABLED", "");
    vi.stubEnv("VERCEL", "1");
    expect(aiProvider()).toBeNull();
  });

  it("is used when only an AI_GATEWAY_API_KEY is set", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("AI_GATEWAY_API_KEY", "k");
    expect(aiProvider()).toBe("gateway");
  });

  it("falls back to the next model when one is unavailable", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("AI_GATEWAY_API_KEY", "k");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("model not available", { status: 403 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await tailorWithAI("cv text", "job text", matchCvToJob("", ""));
    expect(result.otherRequirements[0].requirement).toBe("SAP");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const models = fetchMock.mock.calls.map((c) => JSON.parse(c[1].body).model);
    expect(models[0]).not.toBe(models[1]);
  });

  it("stops early when the account can't pay (402)", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("AI_GATEWAY_API_KEY", "k");
    const fetchMock = vi.fn().mockResolvedValue(new Response("no credit", { status: 402 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(tailorWithAI("cv", "job", matchCvToJob("", ""))).rejects.toThrow(/402/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
