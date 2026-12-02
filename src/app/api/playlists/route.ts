import { NextResponse } from "next/server";
import {
  getProvider,
  getValidAccessToken,
  isValidProviderId,
} from "@/lib/providers";
import { ProviderApiError } from "@/lib/providers/http";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const providerParam = searchParams.get("provider");
  const publicUrl = searchParams.get("url");

  if (!providerParam || !isValidProviderId(providerParam)) {
    return NextResponse.json(
      { error: "Parâmetro 'provider' inválido (spotify, youtube ou deezer)." },
      { status: 400 }
    );
  }

  const provider = getProvider(providerParam);

  try {
    // Public playlist URL import (e.g., Deezer without OAuth)
    if (publicUrl) {
      if (!provider.supportsPublicUrlImport) {
        return NextResponse.json(
          {
            error: `${provider.displayName} requer conexão OAuth para ler playlists.`,
          },
          { status: 400 }
        );
      }

      const token = await getValidAccessToken(providerParam);
      const { playlist, tracks } = await provider.getPlaylistTracks(
        token,
        publicUrl
      );
      return NextResponse.json({ playlist, tracks });
    }

    const token = await getValidAccessToken(providerParam);
    if (!token) {
      return NextResponse.json(
        { error: `Conta ${provider.displayName} não conectada.` },
        { status: 401 }
      );
    }

    const playlists = await provider.listUserPlaylists(token);
    return NextResponse.json({ playlists });
  } catch (err) {
    if (err instanceof ProviderApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message =
      err instanceof Error ? err.message : "Erro ao buscar playlists.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
