import { NextResponse } from "next/server";
import { clearProviderToken } from "@/lib/auth/session";
import { isValidProviderId } from "@/lib/providers";

export async function POST(
  _request: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;
  if (!isValidProviderId(provider)) {
    return NextResponse.json(
      { error: "Provedor inválido." },
      { status: 400 }
    );
  }

  await clearProviderToken(provider);
  return NextResponse.json({ ok: true, provider });
}
