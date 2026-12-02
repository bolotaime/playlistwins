import { NextResponse } from "next/server";
import { consumeOAuthState, setProviderToken } from "@/lib/auth/session";
import { getAppUrl } from "@/lib/env";
import { getProvider, isValidProviderId } from "@/lib/providers";

export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider: providerParam } = await context.params;
  const appUrl = getAppUrl();

  const redirectWithError = (message: string) => {
    const url = new URL("/", appUrl);
    url.searchParams.set("authError", message);
    return NextResponse.redirect(url);
  };

  if (!isValidProviderId(providerParam)) {
    return redirectWithError("Provedor OAuth inválido.");
  }

  const reqUrl = new URL(request.url);
  const error = reqUrl.searchParams.get("error");
  if (error) {
    return redirectWithError(`Autorização cancelada ou negada (${error}).`);
  }

  const code = reqUrl.searchParams.get("code");
  const state = reqUrl.searchParams.get("state");
  if (!code || !state) {
    return redirectWithError("Parâmetros OAuth ausentes no callback.");
  }

  const savedState = await consumeOAuthState();
  if (
    !savedState ||
    savedState.provider !== providerParam ||
    savedState.state !== state
  ) {
    return redirectWithError(
      "Falha na validação de segurança (state OAuth inválido ou expirado). Tente novamente."
    );
  }

  try {
    const provider = getProvider(providerParam);
    const redirectUri = `${appUrl}/api/auth/${providerParam}/callback`;
    const token = await provider.exchangeCodeForToken(
      code,
      redirectUri,
      savedState.codeVerifier
    );
    await setProviderToken(providerParam, token);

    const successUrl = new URL("/", appUrl);
    successUrl.searchParams.set("connected", providerParam);
    return NextResponse.redirect(successUrl);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro ao finalizar login OAuth.";
    return redirectWithError(message);
  }
}
