import { NextResponse } from "next/server";
import { z } from "zod";
import { previewPlaylistConversion } from "@/lib/conversion/engine";
import { getProvider, getValidAccessToken } from "@/lib/providers";
import { ProviderApiError } from "@/lib/providers/http";

const previewRequestSchema = z.object({
  sourceProvider: z.enum(["spotify", "youtube", "deezer"]),
  targetProvider: z.enum(["spotify", "youtube", "deezer"]),
  playlistIdOrUrl: z.string().min(1, "Informe a playlist de origem."),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = previewRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const { sourceProvider, targetProvider, playlistIdOrUrl } = parsed.data;
  if (sourceProvider === targetProvider) {
    return NextResponse.json(
      { error: "Escolha uma plataforma de destino diferente da origem." },
      { status: 400 }
    );
  }

  try {
    const sourceAdapter = getProvider(sourceProvider);
    const sourceAccessToken = await getValidAccessToken(sourceProvider);
    if (!sourceAccessToken && !sourceAdapter.supportsPublicUrlImport) {
      return NextResponse.json(
        {
          error: `Conecte sua conta do ${sourceAdapter.displayName} para ler a playlist.`,
        },
        { status: 401 }
      );
    }

    const targetAdapter = getProvider(targetProvider);
    const targetAccessToken = await getValidAccessToken(targetProvider);
    if (!targetAccessToken && targetProvider !== "deezer") {
      return NextResponse.json(
        {
          error: `Conecte sua conta do ${targetAdapter.displayName} para pesquisar e criar playlists no destino.`,
        },
        { status: 401 }
      );
    }

    const preview = await previewPlaylistConversion({
      sourceProvider,
      targetProvider,
      sourceAccessToken,
      targetAccessToken,
      playlistIdOrUrl,
    });

    return NextResponse.json(preview);
  } catch (err) {
    if (err instanceof ProviderApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message =
      err instanceof Error ? err.message : "Erro ao gerar prévia da conversão.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
