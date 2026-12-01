import { NextResponse } from "next/server";
import { listAnalyses } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ items: await listAnalyses() });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ items: [], error: "Could not load history" }, { status: 500 });
  }
}
