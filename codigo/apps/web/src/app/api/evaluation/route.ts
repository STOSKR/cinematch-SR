import { NextResponse } from "next/server";
import { demoEvaluation } from "@/lib/demo-data";

export async function GET() {
  return NextResponse.json({
    source: "demo-web-route",
    rows: demoEvaluation,
  });
}
