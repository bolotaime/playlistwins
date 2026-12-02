import { NextResponse } from "next/server";
import { getAllProvidersStatus } from "@/lib/providers";

export async function GET() {
  const providers = await getAllProvidersStatus();
  return NextResponse.json({ providers });
}
