import type { ProviderToken, ProviderUserProfile } from "../auth/session";
import { fetchWithRetry, ProviderApiError } from "./http";
import type {
  AddTracksResult,
  CreatedPlaylistResult,
  CreatePlaylistInput,
  NormalizedPlaylist,
  NormalizedTrack,
  OAuthAuthorizeResult,
  StreamingProvider,
} from "./types";

const DEEZER_OAUTH_AUTH = "https://connect.deezer.com/oauth/auth.php";
const DEEZER_OAUTH_TOKEN = "https://connect.deezer.com/oauth/access_token.php";
const DEEZER_API_BASE = "https://api.deezer.com";

interface DeezerTrackRaw {
  id: number | string;
  title?: string;
  duration?: number; // seconds
  isrc?: string;
  link?: string;
  artist?: { name?: string };
  album?: { title?: string; cover_medium?: string; cover?: string };
}

function mapDeezerTrack(raw: DeezerTrackRaw): NormalizedTrack | null {
  if (!raw.id || !raw.title) return null;
  return {
    id: String(raw.id),
    provider: "deezer",
    title: raw.title,
    artists: raw.artist?.name ? [raw.artist.name] : [],
    album: raw.album?.title,
    durationMs: typeof raw.duration === "number" ? raw.duration * 1000 : undefined,
    isrc: raw.isrc || undefined,
    coverUrl: raw.album?.cover_medium || raw.album?.cover,
    externalUrl: raw.link || `https://www.deezer.com/track/${raw.id}`,
  };
}

/**
 * Extracts a numeric Deezer playlist ID from a URL or raw ID.
 * Supports:
 * - https://www.deezer.com/br/playlist/123456789
 * - https://www.deezer.com/playlist/123456789?utm_source=...
 * - 123456789
 */
export function extractDeezerPlaylistId(input: string): string | null {
  const trimmed = input.trim();
  if (/^\d+$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname.includes("deezer.com")) {
      return null;
    }
    const match = parsed.pathname.match(/\/playlist\/(\d+)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export class DeezerProvider implements StreamingProvider {
  readonly id = "deezer" as const;
  readonly displayName = "Deezer";
  readonly supportsPublicUrlImport = true;

  private getCredentials() {
    const appId = process.env.DEEZER_APP_ID;
    const appSecret = process.env.DEEZER_APP_SECRET;
    if (!appId || !appSecret) {
      throw new ProviderApiError(
        "deezer",
        500,
        "DEEZER_APP_ID e DEEZER_APP_SECRET não configurados. Use a importação por URL pública para migrar a partir da Deezer."
      );
    }
    return { appId, appSecret };
  }

  getAuthorizeUrl(state: string, redirectUri: string): OAuthAuthorizeResult {
    const { appId } = this.getCredentials();
    const params = new URLSearchParams({
      app_id: appId,
      redirect_uri: redirectUri,
      perms: "basic_access,manage_library",
      state,
    });
    return { url: `${DEEZER_OAUTH_AUTH}?${params.toString()}` };
  }

  async exchangeCodeForToken(code: string): Promise<ProviderToken> {
    const { appId, appSecret } = this.getCredentials();
    const params = new URLSearchParams({
      app_id: appId,
      secret: appSecret,
      code,
      output: "json",
    });

    const response = await fetchWithRetry(
      "deezer",
      `${DEEZER_OAUTH_TOKEN}?${params.toString()}`
    );
    const data = (await response.json()) as {
      access_token?: string;
      expires?: number;
      error_reason?: string;
    };

    if (!data.access_token) {
      throw new ProviderApiError(
        "deezer",
        400,
        data.error_reason || "Falha ao obter token OAuth da Deezer."
      );
    }

    const user = await this.getCurrentUser(data.access_token);
    return {
      accessToken: data.access_token,
      expiresAt: data.expires ? Date.now() + data.expires * 1000 : 0,
      user,
    };
  }

  async getCurrentUser(accessToken: string): Promise<ProviderUserProfile> {
    const response = await fetchWithRetry(
      "deezer",
      `${DEEZER_API_BASE}/user/me?access_token=${encodeURIComponent(accessToken)}`
    );
    const data = (await response.json()) as {
      id?: number;
      name?: string;
      picture_medium?: string;
      error?: { message?: string };
    };
    if (data.error || !data.id) {
      throw new ProviderApiError(
        "deezer",
        401,
        data.error?.message || "Sessão Deezer inválida."
      );
    }

    return {
      id: String(data.id),
      displayName: data.name || `Usuário ${data.id}`,
      avatarUrl: data.picture_medium,
    };
  }

  async listUserPlaylists(accessToken: string): Promise<NormalizedPlaylist[]> {
    const response = await fetchWithRetry(
      "deezer",
      `${DEEZER_API_BASE}/user/me/playlists?access_token=${encodeURIComponent(
        accessToken
      )}&limit=100`
    );
    const data = (await response.json()) as {
      data?: Array<{
        id: number;
        title: string;
        description?: string;
        nb_tracks?: number;
        picture_medium?: string;
        creator?: { name?: string };
        link?: string;
        public?: boolean;
      }>;
      error?: { message?: string };
    };

    if (data.error) {
      throw new ProviderApiError(
        "deezer",
        400,
        data.error.message || "Erro ao listar playlists da Deezer."
      );
    }

    return (data.data ?? []).map((item) => ({
      id: String(item.id),
      provider: "deezer",
      name: item.title,
      description: item.description || undefined,
      trackCount: item.nb_tracks ?? 0,
      coverUrl: item.picture_medium,
      ownerName: item.creator?.name,
      externalUrl: item.link || `https://www.deezer.com/playlist/${item.id}`,
      isPublic: item.public,
    }));
  }

  async getPlaylistTracks(
    accessToken: string | null,
    playlistIdOrUrl: string
  ): Promise<{ playlist: NormalizedPlaylist; tracks: NormalizedTrack[] }> {
    const playlistId = extractDeezerPlaylistId(playlistIdOrUrl);
    if (!playlistId) {
      throw new ProviderApiError(
        "deezer",
        400,
        "ID ou URL de playlist da Deezer inválido."
      );
    }

    const tokenQuery = accessToken
      ? `?access_token=${encodeURIComponent(accessToken)}`
      : "";
    const metaRes = await fetchWithRetry(
      "deezer",
      `${DEEZER_API_BASE}/playlist/${encodeURIComponent(playlistId)}${tokenQuery}`
    );
    const meta = (await metaRes.json()) as {
      id?: number;
      title?: string;
      description?: string;
      nb_tracks?: number;
      picture_medium?: string;
      creator?: { name?: string };
      link?: string;
      public?: boolean;
      tracks?: { data?: DeezerTrackRaw[]; next?: string };
      error?: { message?: string; code?: number };
    };

    if (meta.error || !meta.id) {
      throw new ProviderApiError(
        "deezer",
        404,
        meta.error?.message ||
          "Playlist da Deezer não encontrada ou privada."
      );
    }

    const tracks: NormalizedTrack[] = [];
    for (const raw of meta.tracks?.data ?? []) {
      const mapped = mapDeezerTrack(raw);
      if (mapped) tracks.push(mapped);
    }

    // Paginate remaining tracks if playlist has more than initial page
    let nextUrl: string | undefined = meta.tracks?.next;
    while (nextUrl && tracks.length < 500) {
      const pageRes = await fetchWithRetry("deezer", nextUrl);
      const pageData = (await pageRes.json()) as {
        data?: DeezerTrackRaw[];
        next?: string;
      };
      for (const raw of pageData.data ?? []) {
        const mapped = mapDeezerTrack(raw);
        if (mapped) tracks.push(mapped);
      }
      nextUrl = pageData.next;
    }

    return {
      playlist: {
        id: String(meta.id),
        provider: "deezer",
        name: meta.title || "Playlist Deezer",
        description: meta.description || undefined,
        trackCount: tracks.length || meta.nb_tracks || 0,
        coverUrl: meta.picture_medium,
        ownerName: meta.creator?.name,
        externalUrl: meta.link || `https://www.deezer.com/playlist/${meta.id}`,
        isPublic: meta.public,
      },
      tracks,
    };
  }

  async searchTrack(
    _accessToken: string | null,
    query: { title: string; artists: string[]; isrc?: string }
  ): Promise<NormalizedTrack[]> {
    // 1. Exact ISRC lookup (works publicly on Deezer without OAuth)
    if (query.isrc) {
      try {
        const res = await fetchWithRetry(
          "deezer",
          `${DEEZER_API_BASE}/track/isrc:${encodeURIComponent(query.isrc)}`
        );
        const data = (await res.json()) as DeezerTrackRaw & {
          error?: { message?: string };
        };
        if (!data.error) {
          const mapped = mapDeezerTrack(data);
          if (mapped) return [mapped];
        }
      } catch {
        // fallback to text search
      }
    }

    // 2. Public text search
    const primaryArtist = query.artists[0] ?? "";
    const q = primaryArtist
      ? `artist:"${primaryArtist}" track:"${query.title}"`
      : query.title;

    const res = await fetchWithRetry(
      "deezer",
      `${DEEZER_API_BASE}/search?q=${encodeURIComponent(q)}&limit=5`
    );
    const data = (await res.json()) as { data?: DeezerTrackRaw[] };
    const exactQueryResults = (data.data ?? [])
      .map(mapDeezerTrack)
      .filter((t): t is NormalizedTrack => t !== null);

    if (exactQueryResults.length > 0 || !primaryArtist) {
      return exactQueryResults;
    }

    // Broader fallback query
    const broadRes = await fetchWithRetry(
      "deezer",
      `${DEEZER_API_BASE}/search?q=${encodeURIComponent(
        `${query.title} ${primaryArtist}`
      )}&limit=5`
    );
    const broadData = (await broadRes.json()) as { data?: DeezerTrackRaw[] };
    return (broadData.data ?? [])
      .map(mapDeezerTrack)
      .filter((t): t is NormalizedTrack => t !== null);
  }

  async createPlaylist(
    accessToken: string,
    input: CreatePlaylistInput
  ): Promise<CreatedPlaylistResult> {
    const params = new URLSearchParams({
      access_token: accessToken,
      title: input.name,
    });
    const response = await fetchWithRetry(
      "deezer",
      `${DEEZER_API_BASE}/user/me/playlists?${params.toString()}`,
      { method: "POST" }
    );
    const data = (await response.json()) as {
      id?: number;
      error?: { message?: string };
    };

    if (data.error || !data.id) {
      throw new ProviderApiError(
        "deezer",
        400,
        data.error?.message || "Erro ao criar playlist na Deezer."
      );
    }

    return {
      id: String(data.id),
      name: input.name,
      externalUrl: `https://www.deezer.com/playlist/${data.id}`,
    };
  }

  async addTracksToPlaylist(
    accessToken: string,
    playlistId: string,
    trackIds: string[],
    onProgress?: (addedSoFar: number, total: number, lastTrackId: string) => void
  ): Promise<AddTracksResult> {
    const batchSize = 50;
    let addedCount = 0;
    const failedTrackIds: string[] = [];

    for (let i = 0; i < trackIds.length; i += batchSize) {
      const batch = trackIds.slice(i, i + batchSize);
      const params = new URLSearchParams({
        access_token: accessToken,
        songs: batch.join(","),
      });

      try {
        await fetchWithRetry(
          "deezer",
          `${DEEZER_API_BASE}/playlist/${encodeURIComponent(
            playlistId
          )}/tracks?${params.toString()}`,
          { method: "POST" }
        );
        addedCount += batch.length;
        onProgress?.(addedCount, trackIds.length, batch[batch.length - 1]);
      } catch {
        failedTrackIds.push(...batch);
      }
    }

    return { addedCount, failedTrackIds };
  }
}
