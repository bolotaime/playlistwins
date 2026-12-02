import type { ProviderId } from "../env";
import type { ProviderToken, ProviderUserProfile } from "../auth/session";

export type { ProviderId };

export interface NormalizedTrack {
  /** Provider-specific ID or URI (e.g., spotify:track:..., videoId, deezer track id) */
  id: string;
  provider: ProviderId;
  title: string;
  artists: string[];
  album?: string;
  durationMs?: number;
  isrc?: string;
  coverUrl?: string;
  externalUrl?: string;
}

export interface NormalizedPlaylist {
  id: string;
  provider: ProviderId;
  name: string;
  description?: string;
  trackCount: number;
  coverUrl?: string;
  ownerName?: string;
  externalUrl?: string;
  isPublic?: boolean;
}

export interface CreatePlaylistInput {
  name: string;
  description?: string;
  isPublic: boolean;
}

export interface CreatedPlaylistResult {
  id: string;
  name: string;
  externalUrl: string;
}

export interface AddTracksResult {
  addedCount: number;
  failedTrackIds: string[];
}

export interface OAuthAuthorizeResult {
  url: string;
  codeVerifier?: string;
}

export interface StreamingProvider {
  readonly id: ProviderId;
  readonly displayName: string;
  readonly supportsPublicUrlImport: boolean;

  getAuthorizeUrl(state: string, redirectUri: string): OAuthAuthorizeResult;
  exchangeCodeForToken(
    code: string,
    redirectUri: string,
    codeVerifier?: string
  ): Promise<ProviderToken>;
  refreshToken?(token: ProviderToken): Promise<ProviderToken>;
  getCurrentUser(accessToken: string): Promise<ProviderUserProfile>;

  listUserPlaylists(accessToken: string): Promise<NormalizedPlaylist[]>;
  getPlaylistTracks(
    accessToken: string | null,
    playlistId: string
  ): Promise<{ playlist: NormalizedPlaylist; tracks: NormalizedTrack[] }>;

  searchTrack(
    accessToken: string | null,
    query: { title: string; artists: string[]; isrc?: string }
  ): Promise<NormalizedTrack[]>;

  createPlaylist(
    accessToken: string,
    input: CreatePlaylistInput
  ): Promise<CreatedPlaylistResult>;

  addTracksToPlaylist(
    accessToken: string,
    playlistId: string,
    trackIds: string[],
    onProgress?: (addedSoFar: number, total: number, lastTrackId: string) => void
  ): Promise<AddTracksResult>;
}
