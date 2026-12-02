import { z } from "zod";
import { getProvider, getValidAccessToken } from "@/lib/providers";
import { ProviderApiError } from "@/lib/providers/http";

const executeRequestSchema = z.object({
  targetProvider: z.enum(["spotify", "youtube", "deezer"]),
  playlistName: z.string().min(1).max(150),
  description: z.string().max(300).optional(),
  isPublic: z.boolean().default(false),
  trackIds: z.array(z.string().min(1)).min(1, "Selecione pelo menos 1 faixa."),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "JSON inválido." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const parsed = executeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return new Response(
      JSON.stringify({
        error: parsed.error.issues[0]?.message || "Dados inválidos.",
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const { targetProvider, playlistName, description, isPublic, trackIds } =
    parsed.data;
  const provider = getProvider(targetProvider);
  const accessToken = await getValidAccessToken(targetProvider);

  if (!accessToken) {
    return new Response(
      JSON.stringify({
        error: `Conecte sua conta do ${provider.displayName} para criar a playlist no destino.`,
      }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      try {
        send("status", {
          step: "creating_playlist",
          message: `Criando playlist "${playlistName}" no ${provider.displayName}...`,
          added: 0,
          total: trackIds.length,
        });

        const created = await provider.createPlaylist(accessToken, {
          name: playlistName,
          description,
          isPublic,
        });

        send("playlist_created", {
          playlist: created,
          added: 0,
          total: trackIds.length,
        });

        const result = await provider.addTracksToPlaylist(
          accessToken,
          created.id,
          trackIds,
          (addedSoFar, total, lastTrackId) => {
            send("progress", {
              added: addedSoFar,
              total,
              lastTrackId,
            });
          }
        );

        send("complete", {
          playlist: created,
          addedCount: result.addedCount,
          failedTrackIds: result.failedTrackIds,
          totalRequested: trackIds.length,
        });
      } catch (err) {
        const message =
          err instanceof ProviderApiError || err instanceof Error
            ? err.message
            : "Erro inesperado durante a conversão.";
        send("error", { message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
