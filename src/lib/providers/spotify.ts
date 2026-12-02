import { generatePkceChallenge, generateRandomToken } from "../auth/crypto";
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

const SPOTIFY_ACCOUNTS_BASE = "https://accounts.spotify.com";
const SPOTIFY_API_BASE = "https://api.spotify.com/v1";
const SPOTIFY_SCOPES = [
  "playlist-read-private",
  "playlist-read-collaborative",
  "playlist-modify-public",
  "playlist-modify-private",
].join(" ");

interface SpotifyImage {
  url: string;
}

interface SpotifyTrackObject {
  id?: string | null;
  uri?: string;
  name?: string;
  duration_ms?: number;
  artists?: Array<{ name: string }>;
  album?: { name?: string; images?: SpotifyImage[] };
  external_ids?: { isrc?: string };
  external_urls?: { spotify?: string };
}

interface SpotifyPlaylistItem {
  track?: SpotifyTrackObject | null;
  item?: SpotifyTrackObject | null;
}

function mapSpotifyTrack(raw: SpotifyTrackObject): NormalizedTrack | null {
  if (!raw.id || !raw.name) return null;
  return {
    id: raw.uri || `spotify:track:${raw.id}`,
    provider: "spotify",
    title: raw.name,
    artists: (raw.artists ?? []).map((a) => a.name).filter(Boolean),
    album: raw.album?.name,
    durationMs: raw.duration_ms,
    isrc: raw.external_ids?.isrc,
    coverUrl: raw.album?.images?.[0]?.url,
    externalUrl: raw.external_urls?.spotify,
  };
}

export class SpotifyProvider implements StreamingProvider {
  readonly id = "spotify" as const;
  readonly displayName = "Spotify";
  readonly supportsPublicUrlImport = false;

  private getCredentials() {
    const clientId = process.env.SPOTIFY_CLIENT_ID;
    const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      throw new ProviderApiError(
        "spotify",
        500,
        "SPOTIFY_CLIENT_ID e SPOTIFY_CLIENT_SECRET não configurados."
      );
    }
    return { clientId, clientSecret };
  }

  getAuthorizeUrl(state: string, redirectUri: string): OAuthAuthorizeResult {
    const { clientId } = this.getCredentials();
    const codeVerifier = generateRandomToken(48);
    const codeChallenge = generatePkceChallenge(codeVerifier);

    const params = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      scope: SPOTIFY_SCOPES,
      redirect_uri: redirectUri,
      state,
      code_challenge_method: "S256",
      code_challenge: codeChallenge,
    });

    return {
      url: `${SPOTIFY_ACCOUNTS_BASE}/authorize?${params.toString()}`,
      codeVerifier,
    };
  }

  async exchangeCodeForToken(
    code: string,
    redirectUri: string,
    codeVerifier?: string
  ): Promise<ProviderToken> {
    const { clientId, clientSecret } = this.getCredentials();
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
    });
    if (codeVerifier) {
      body.set("code_verifier", codeVerifier);
    }

    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const response = await fetchWithRetry(
      "spotify",
      `${SPOTIFY_ACCOUNTS_BASE}/api/token`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Basic ${basic}`,
        },
        body: body.toString(),
      }
    );

    const data = (await response.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in: number;
    };

    const user = await this.getCurrentUser(data.access_token);
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + data.expires_in * 1000,
      user,
    };
  }

  async refreshToken(token: ProviderToken): Promise<ProviderToken> {
    if (!token.refreshToken) {
      throw new ProviderApiError(
        "spotify",
        401,
        "Sessão Spotify expirada. Reconecte sua conta."
      );
    }

    const { clientId, clientSecret } = this.getCredentials();
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: token.refreshToken,
      client_id: clientId,
    });

    const response = await fetchWithRetry(
      "spotify",
      `${SPOTIFY_ACCOUNTS_BASE}/api/token`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Basic ${basic}`,
        },
        body: body.toString(),
      }
    );

    const data = (await response.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in: number;
    };

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || token.refreshToken,
      expiresAt: Date.now() + data.expires_in * 1000,
      user: token.user,
    };
  }

  async getCurrentUser(accessToken: string): Promise<ProviderUserProfile> {
    const response = await fetchWithRetry("spotify", `${SPOTIFY_API_BASE}/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = (await response.json()) as {
      id: string;
      display_name?: string;
      images?: SpotifyImage[];
    };

    return {
      id: data.id,
      displayName: data.display_name || data.id,
      avatarUrl: data.images?.[0]?.url,
    };
  }

  async listUserPlaylists(accessToken: string): Promise<NormalizedPlaylist[]> {
    const playlists: NormalizedPlaylist[] = [];
    let nextUrl: string | null = `${SPOTIFY_API_BASE}/me/playlists?limit=50`;

    while (nextUrl && playlists.length < 200) {
      const response = await fetchWithRetry("spotify", nextUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = (await response.json()) as {
        items: Array<{
          id: string;
          name: string;
          description?: string;
          images?: SpotifyImage[];
          tracks?: { total?: number };
          items?: { total?: number };
          owner?: { display_name?: string };
          external_urls?: { spotify?: string };
          public?: boolean;
        }>;
        next: string | null;
      };

      for (const item of data.items) {
        playlists.push({
          id: item.id,
          provider: "spotify",
          name: item.name,
          description: item.description || undefined,
          trackCount: item.items?.total ?? item.tracks?.total ?? 0,
          coverUrl: item.images?.[0]?.url,
          ownerName: item.owner?.display_name,
          externalUrl: item.external_urls?.spotify,
          isPublic: item.public,
        });
      }

      nextUrl = data.next;
    }

    return playlists;
  }

  async getPlaylistTracks(
    accessToken: string | null,
    playlistId: string
  ): Promise<{ playlist: NormalizedPlaylist; tracks: NormalizedTrack[] }> {
    if (!accessToken) {
      throw new ProviderApiError(
        "spotify",
        401,
        "Conecte sua conta do Spotify para ler playlists."
      );
    }

    const metaRes = await fetchWithRetry(
      "spotify",
      `${SPOTIFY_API_BASE}/playlists/${encodeURIComponent(playlistId)}?fields=id,name,description,images,owner(display_name),external_urls,public,tracks(total)`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const meta = (await metaRes.json()) as {
      id: string;
      name: string;
      description?: string;
      images?: SpotifyImage[];
      owner?: { display_name?: string };
      external_urls?: { spotify?: string };
      public?: boolean;
      tracks?: { total?: number };
    };

    const tracks: NormalizedTrack[] = [];
    // Uses the updated /items endpoint (falling back gracefully if item or track key is returned)
    let nextUrl: string | null = `${SPOTIFY_API_BASE}/playlists/${encodeURIComponent(
      playlistId
    )}/items?limit=100`;

    while (nextUrl && tracks.length < 500) {
      const response = await fetchWithRetry("spotify", nextUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = (await response.json()) as {
        items: SpotifyPlaylistItem[];
        next: string | null;
      };

      for (const entry of data.items) {
        const rawTrack = entry.item ?? entry.track;
        if (!rawTrack) continue;
        const mapped = mapSpotifyTrack(rawTrack);
        if (mapped) tracks.push(mapped);
      }

      nextUrl = data.next;
    }

    return {
      playlist: {
        id: meta.id,
        provider: "spotify",
        name: meta.name,
        description: meta.description || undefined,
        trackCount: tracks.length || meta.tracks?.total || 0,
        coverUrl: meta.images?.[0]?.url,
        ownerName: meta.owner?.display_name,
        externalUrl: meta.external_urls?.spotify,
        isPublic: meta.public,
      },
      tracks,
    };
  }

  async searchTrack(
    accessToken: string | null,
    query: { title: string; artists: string[]; isrc?: string }
  ): Promise<NormalizedTrack[]> {
    if (!accessToken) {
      throw new ProviderApiError(
        "spotify",
        401,
        "Conecte sua conta do Spotify para pesquisar faixas."
      );
    }

    // 1. Try exact ISRC first
    if (query.isrc) {
      const isrcUrl = `${SPOTIFY_API_BASE}/search?q=${encodeURIComponent(
        `isrc:${query.isrc}`
      )}&type=track&limit=3`;
      const isrcRes = await fetchWithRetry("spotify", isrcUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const isrcData = (await isrcRes.json()) as {
        tracks?: { items?: SpotifyTrackObject[] };
      };
      const isrcTracks = (isrcData.tracks?.items ?? [])
        .map(mapSpotifyTrack)
        .filter((t): t is NormalizedTrack => t !== null);

      if (isrcTracks.length > 0) {
        return isrcTracks;
      }
    }

    // 2. Fallback to title + primary artist search
    const primaryArtist = query.artists[0] ?? "";
    const q = primaryArtist
      ? `${query.title} ${primaryArtist}`
      : query.title;

    const searchUrl = `${SPOTIFY_API_BASE}/search?q=${encodeURIComponent(
      q
    )}&type=track&limit=5`;
    const res = await fetchWithRetry("spotify", searchUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = (await res.json()) as {
      tracks?: { items?: SpotifyTrackObject[] };
    };

    return (data.tracks?.items ?? [])
      .map(mapSpotifyTrack)
      .filter((t): t is NormalizedTrack => t !== null);
  }

  async createPlaylist(
    accessToken: string,
    input: CreatePlaylistInput
  ): Promise<CreatedPlaylistResult> {
    // Updated Spotify Web API endpoint: POST /v1/me/playlists
    const response = await fetchWithRetry(
      "spotify",
      `${SPOTIFY_API_BASE}/me/playlists`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: input.name,
          description: input.description || "Convertida com Playlistwins",
          public: input.isPublic,
        }),
      }
    );

    const data = (await response.json()) as {
      id: string;
      name: string;
      external_urls?: { spotify?: string };
    };

    return {
      id: data.id,
      name: data.name,
      externalUrl:
        data.external_urls?.spotify ||
        `https://open.spotify.com/playlist/${data.id}`,
    };
  }

  async addTracksToPlaylist(
    accessToken: string,
    playlistId: string,
    trackIds: string[],
    onProgress?: (addedSoFar: number, total: number, lastTrackId: string) => void
  ): Promise<AddTracksResult> {
    const batchSize = 100;
    let addedCount = 0;
    const failedTrackIds: string[] = [];

    for (let i = 0; i < trackIds.length; i += batchSize) {
      const batch = trackIds.slice(i, i + batchSize).map((id) =>
        id.startsWith("spotify:track:") ? id : `spotify:track:${id}`
      );

      try {
        // Updated Spotify Web API endpoint: POST /v1/playlists/{id}/items
        await fetchWithRetry(
          "spotify",
          `${SPOTIFY_API_BASE}/playlists/${encodeURIComponent(playlistId)}/items`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ uris: batch }),
          }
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
