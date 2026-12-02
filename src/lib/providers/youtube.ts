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

const GOOGLE_OAUTH_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_OAUTH_TOKEN = "https://oauth2.googleapis.com/token";
const YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3";
const YOUTUBE_SCOPES = [
  "https://www.googleapis.com/auth/youtube",
  "https://www.googleapis.com/auth/userinfo.profile",
].join(" ");

// Simple in-memory TTL cache to reduce YouTube search.list quota usage (100 units/call)
const SEARCH_CACHE_TTL_MS = 1000 * 60 * 30;
const searchCache = new Map<
  string,
  { expiresAt: number; results: NormalizedTrack[] }
>();

function parseYouTubeTitleAndArtist(
  rawTitle: string,
  channelTitle?: string
): { title: string; artists: string[] } {
  const cleanedChannel = (channelTitle || "")
    .replace(/\s*-\s*Topic$/i, "")
    .replace(/\s*VEVO$/i, "")
    .trim();

  // Try splitting "Artist - Track Title"
  const dashMatch = rawTitle.match(/^(.+?)\s[-–—]\s(.+)$/);
  if (dashMatch) {
    const artistPart = dashMatch[1].trim();
    const titlePart = dashMatch[2].trim();
    if (artistPart.length > 0 && titlePart.length > 0) {
      return { title: titlePart, artists: [artistPart] };
    }
  }

  return {
    title: rawTitle.trim(),
    artists: cleanedChannel ? [cleanedChannel] : [],
  };
}

export class YouTubeProvider implements StreamingProvider {
  readonly id = "youtube" as const;
  readonly displayName = "YouTube Music";
  readonly supportsPublicUrlImport = false;

  private getCredentials() {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      throw new ProviderApiError(
        "youtube",
        500,
        "GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET não configurados."
      );
    }
    return { clientId, clientSecret };
  }

  getAuthorizeUrl(state: string, redirectUri: string): OAuthAuthorizeResult {
    const { clientId } = this.getCredentials();
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: YOUTUBE_SCOPES,
      access_type: "offline",
      prompt: "consent",
      state,
    });

    return { url: `${GOOGLE_OAUTH_AUTH}?${params.toString()}` };
  }

  async exchangeCodeForToken(
    code: string,
    redirectUri: string
  ): Promise<ProviderToken> {
    const { clientId, clientSecret } = this.getCredentials();
    const body = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });

    const response = await fetchWithRetry("youtube", GOOGLE_OAUTH_TOKEN, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });

    const data = (await response.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in: number;
      scope?: string;
    };

    if (
      data.scope &&
      !data.scope.includes("https://www.googleapis.com/auth/youtube")
    ) {
      throw new ProviderApiError(
        "youtube",
        403,
        "Permissão do YouTube não concedida. Ao conectar com o Google, marque a caixa de acesso ao YouTube."
      );
    }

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
        "youtube",
        401,
        "Sessão YouTube expirada. Reconecte sua conta."
      );
    }

    const { clientId, clientSecret } = this.getCredentials();
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: token.refreshToken,
      grant_type: "refresh_token",
    });

    const response = await fetchWithRetry("youtube", GOOGLE_OAUTH_TOKEN, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });

    const data = (await response.json()) as {
      access_token: string;
      expires_in: number;
    };

    return {
      accessToken: data.access_token,
      refreshToken: token.refreshToken,
      expiresAt: Date.now() + data.expires_in * 1000,
      user: token.user,
    };
  }

  async getCurrentUser(accessToken: string): Promise<ProviderUserProfile> {
    const response = await fetchWithRetry(
      "youtube",
      "https://www.googleapis.com/oauth2/v2/userinfo",
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const data = (await response.json()) as {
      id: string;
      name?: string;
      picture?: string;
    };

    return {
      id: data.id,
      displayName: data.name || "Conta Google",
      avatarUrl: data.picture,
    };
  }

  async listUserPlaylists(accessToken: string): Promise<NormalizedPlaylist[]> {
    const playlists: NormalizedPlaylist[] = [];
    let pageToken: string | undefined;

    do {
      const params = new URLSearchParams({
        part: "snippet,contentDetails,status",
        mine: "true",
        maxResults: "50",
      });
      if (pageToken) params.set("pageToken", pageToken);

      const response = await fetchWithRetry(
        "youtube",
        `${YOUTUBE_API_BASE}/playlists?${params.toString()}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      const data = (await response.json()) as {
        items?: Array<{
          id: string;
          snippet?: {
            title?: string;
            description?: string;
            channelTitle?: string;
            thumbnails?: {
              medium?: { url?: string };
              default?: { url?: string };
            };
          };
          contentDetails?: { itemCount?: number };
          status?: { privacyStatus?: string };
        }>;
        nextPageToken?: string;
      };

      for (const item of data.items ?? []) {
        playlists.push({
          id: item.id,
          provider: "youtube",
          name: item.snippet?.title || "Sem título",
          description: item.snippet?.description || undefined,
          trackCount: item.contentDetails?.itemCount ?? 0,
          coverUrl:
            item.snippet?.thumbnails?.medium?.url ||
            item.snippet?.thumbnails?.default?.url,
          ownerName: item.snippet?.channelTitle,
          externalUrl: `https://music.youtube.com/playlist?list=${item.id}`,
          isPublic: item.status?.privacyStatus === "public",
        });
      }

      pageToken = data.nextPageToken;
    } while (pageToken && playlists.length < 200);

    return playlists;
  }

  async getPlaylistTracks(
    accessToken: string | null,
    playlistId: string
  ): Promise<{ playlist: NormalizedPlaylist; tracks: NormalizedTrack[] }> {
    if (!accessToken) {
      throw new ProviderApiError(
        "youtube",
        401,
        "Conecte sua conta do YouTube Music para ler playlists."
      );
    }

    const metaParams = new URLSearchParams({
      part: "snippet,contentDetails,status",
      id: playlistId,
    });
    const metaRes = await fetchWithRetry(
      "youtube",
      `${YOUTUBE_API_BASE}/playlists?${metaParams.toString()}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const metaData = (await metaRes.json()) as {
      items?: Array<{
        id: string;
        snippet?: {
          title?: string;
          description?: string;
          channelTitle?: string;
          thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
        };
        contentDetails?: { itemCount?: number };
        status?: { privacyStatus?: string };
      }>;
    };
    const metaItem = metaData.items?.[0];

    const tracks: NormalizedTrack[] = [];
    let pageToken: string | undefined;

    do {
      const params = new URLSearchParams({
        part: "snippet,contentDetails",
        playlistId,
        maxResults: "50",
      });
      if (pageToken) params.set("pageToken", pageToken);

      const response = await fetchWithRetry(
        "youtube",
        `${YOUTUBE_API_BASE}/playlistItems?${params.toString()}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      const data = (await response.json()) as {
        items?: Array<{
          snippet?: {
            title?: string;
            videoOwnerChannelTitle?: string;
            resourceId?: { videoId?: string };
            thumbnails?: {
              medium?: { url?: string };
              default?: { url?: string };
            };
          };
        }>;
        nextPageToken?: string;
      };

      for (const item of data.items ?? []) {
        const videoId = item.snippet?.resourceId?.videoId;
        const rawTitle = item.snippet?.title;
        if (
          !videoId ||
          !rawTitle ||
          rawTitle === "Private video" ||
          rawTitle === "Deleted video"
        ) {
          continue;
        }

        const parsed = parseYouTubeTitleAndArtist(
          rawTitle,
          item.snippet?.videoOwnerChannelTitle
        );
        tracks.push({
          id: videoId,
          provider: "youtube",
          title: parsed.title,
          artists: parsed.artists,
          coverUrl:
            item.snippet?.thumbnails?.medium?.url ||
            item.snippet?.thumbnails?.default?.url,
          externalUrl: `https://music.youtube.com/watch?v=${videoId}`,
        });
      }

      pageToken = data.nextPageToken;
    } while (pageToken && tracks.length < 300);

    return {
      playlist: {
        id: playlistId,
        provider: "youtube",
        name: metaItem?.snippet?.title || "Playlist YouTube",
        description: metaItem?.snippet?.description || undefined,
        trackCount: tracks.length,
        coverUrl:
          metaItem?.snippet?.thumbnails?.medium?.url ||
          metaItem?.snippet?.thumbnails?.default?.url,
        ownerName: metaItem?.snippet?.channelTitle,
        externalUrl: `https://music.youtube.com/playlist?list=${playlistId}`,
        isPublic: metaItem?.status?.privacyStatus === "public",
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
        "youtube",
        401,
        "Conecte sua conta do YouTube Music para pesquisar faixas."
      );
    }

    const primaryArtist = query.artists[0] ?? "";
    const q = `${query.title} ${primaryArtist} audio`.trim();
    const cacheKey = q.toLowerCase();

    const cached = searchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.results;
    }

    const params = new URLSearchParams({
      part: "snippet",
      type: "video",
      videoCategoryId: "10", // Music
      maxResults: "5",
      q,
    });

    const response = await fetchWithRetry(
      "youtube",
      `${YOUTUBE_API_BASE}/search?${params.toString()}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const data = (await response.json()) as {
      items?: Array<{
        id?: { videoId?: string };
        snippet?: {
          title?: string;
          channelTitle?: string;
          thumbnails?: {
            medium?: { url?: string };
            default?: { url?: string };
          };
        };
      }>;
    };

    const results: NormalizedTrack[] = [];
    for (const item of data.items ?? []) {
      const videoId = item.id?.videoId;
      const rawTitle = item.snippet?.title;
      if (!videoId || !rawTitle) continue;

      const parsed = parseYouTubeTitleAndArtist(
        rawTitle,
        item.snippet?.channelTitle
      );
      results.push({
        id: videoId,
        provider: "youtube",
        title: parsed.title,
        artists: parsed.artists,
        coverUrl:
          item.snippet?.thumbnails?.medium?.url ||
          item.snippet?.thumbnails?.default?.url,
        externalUrl: `https://music.youtube.com/watch?v=${videoId}`,
      });
    }

    searchCache.set(cacheKey, {
      expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
      results,
    });

    return results;
  }

  async createPlaylist(
    accessToken: string,
    input: CreatePlaylistInput
  ): Promise<CreatedPlaylistResult> {
    const response = await fetchWithRetry(
      "youtube",
      `${YOUTUBE_API_BASE}/playlists?part=snippet,status`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          snippet: {
            title: input.name,
            description: input.description || "Convertida com Playlistwins",
          },
          status: {
            privacyStatus: input.isPublic ? "public" : "private",
          },
        }),
      }
    );

    const data = (await response.json()) as {
      id: string;
      snippet?: { title?: string };
    };

    return {
      id: data.id,
      name: data.snippet?.title || input.name,
      externalUrl: `https://music.youtube.com/playlist?list=${data.id}`,
    };
  }

  async addTracksToPlaylist(
    accessToken: string,
    playlistId: string,
    trackIds: string[],
    onProgress?: (addedSoFar: number, total: number, lastTrackId: string) => void
  ): Promise<AddTracksResult> {
    let addedCount = 0;
    const failedTrackIds: string[] = [];

    for (const videoId of trackIds) {
      try {
        await fetchWithRetry(
          "youtube",
          `${YOUTUBE_API_BASE}/playlistItems?part=snippet`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              snippet: {
                playlistId,
                resourceId: {
                  kind: "youtube#video",
                  videoId,
                },
              },
            }),
          }
        );
        addedCount += 1;
        onProgress?.(addedCount, trackIds.length, videoId);
      } catch (err) {
        failedTrackIds.push(videoId);
        // Stop early on YouTube quota exhaustion to avoid wasting requests
        if (err instanceof ProviderApiError && err.code === "quotaExceeded") {
          const remaining = trackIds.slice(trackIds.indexOf(videoId) + 1);
          failedTrackIds.push(...remaining);
          break;
        }
      }
    }

    return { addedCount, failedTrackIds };
  }
}
