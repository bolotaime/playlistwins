import {
  getSession,
  isTokenExpiringSoon,
  setProviderToken,
} from "../auth/session";
import { getProviderCredentialsStatus, type ProviderId } from "../env";
import { DeezerProvider } from "./deezer";
import { ProviderApiError } from "./http";
import { SpotifyProvider } from "./spotify";
import type { StreamingProvider } from "./types";
import { YouTubeProvider } from "./youtube";

const providers: Record<ProviderId, StreamingProvider> = {
  spotify: new SpotifyProvider(),
  youtube: new YouTubeProvider(),
  deezer: new DeezerProvider(),
};

export const ALL_PROVIDER_IDS: ProviderId[] = ["spotify", "youtube", "deezer"];

export function isValidProviderId(value: string): value is ProviderId {
  return value === "spotify" || value === "youtube" || value === "deezer";
}

export function getProvider(id: ProviderId): StreamingProvider {
  return providers[id];
}

export async function getValidAccessToken(
  providerId: ProviderId
): Promise<string | null> {
  const session = await getSession();
  const token = session[providerId];
  if (!token) return null;

  if (!isTokenExpiringSoon(token)) {
    return token.accessToken;
  }

  const provider = getProvider(providerId);
  if (!provider.refreshToken) {
    return token.accessToken;
  }

  try {
    const refreshed = await provider.refreshToken(token);
    await setProviderToken(providerId, refreshed);
    return refreshed.accessToken;
  } catch (err) {
    if (err instanceof ProviderApiError && err.status === 401) {
      return null;
    }
    throw err;
  }
}

export async function getAllProvidersStatus() {
  const session = await getSession();

  return ALL_PROVIDER_IDS.map((id) => {
    const provider = providers[id];
    const creds = getProviderCredentialsStatus(id);
    const token = session[id];

    return {
      id,
      displayName: provider.displayName,
      configured: creds.configured,
      missingVars: creds.missingVars,
      supportsPublicUrlImport: provider.supportsPublicUrlImport,
      connected: Boolean(token),
      user: token?.user ?? null,
    };
  });
}
