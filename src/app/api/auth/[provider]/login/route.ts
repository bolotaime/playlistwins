import { NextResponse } from "next/server";
import { generateRandomToken } from "@/lib/auth/crypto";
import { setOAuthState } from "@/lib/auth/session";
import { getAppUrl, getProviderCredentialsStatus } from "@/lib/env";
import { getProvider, isValidProviderId } from "@/lib/providers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider: providerParam } = await context.params;
  if (!isValidProviderId(providerParam)) {
    return NextResponse.json(
      { error: "Provedor inválido." },
      { status: 400 }
    );
  }

  const creds = getProviderCredentialsStatus(providerParam);
  if (!creds.configured) {
    const redirectBack = new URL("/", getAppUrl());
    redirectBack.searchParams.set(
      "authError",
      `Configure ${creds.missingVars.join(" e ")} no .env.local para conectar ${providerParam}.`
    );
    return NextResponse.redirect(redirectBack);
  }

  const provider = getProvider(providerParam);
  const state = generateRandomToken(24);
  const redirectUri = `${getAppUrl()}/api/auth/${providerParam}/callback`;
  const auth = provider.getAuthorizeUrl(state, redirectUri);

  await setOAuthState({
    provider: providerParam,
    state,
    codeVerifier: auth.codeVerifier,
    createdAt: Date.now(),
  });

  return NextResponse.redirect(auth.url);
}
