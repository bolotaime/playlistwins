export type ProviderId = "spotify" | "youtube" | "deezer";

export interface ProviderCredentialsStatus {
  configured: boolean;
  missingVars: string[];
}

export function getAppUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://127.0.0.1:3000").replace(
    /\/+$/,
    ""
  );
}

export function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 32) {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET deve estar definido com pelo menos 32 caracteres em produção."
    );
  }
  return "playlistwins-dev-fallback-secret-change-in-production-32chars";
}

export function getProviderCredentialsStatus(
  provider: ProviderId
): ProviderCredentialsStatus {
  switch (provider) {
    case "spotify": {
      const missing: string[] = [];
      if (!process.env.SPOTIFY_CLIENT_ID) missing.push("SPOTIFY_CLIENT_ID");
      if (!process.env.SPOTIFY_CLIENT_SECRET)
        missing.push("SPOTIFY_CLIENT_SECRET");
      return { configured: missing.length === 0, missingVars: missing };
    }
    case "youtube": {
      const missing: string[] = [];
      if (!process.env.GOOGLE_CLIENT_ID) missing.push("GOOGLE_CLIENT_ID");
      if (!process.env.GOOGLE_CLIENT_SECRET)
        missing.push("GOOGLE_CLIENT_SECRET");
      return { configured: missing.length === 0, missingVars: missing };
    }
    case "deezer": {
      const missing: string[] = [];
      if (!process.env.DEEZER_APP_ID) missing.push("DEEZER_APP_ID");
      if (!process.env.DEEZER_APP_SECRET) missing.push("DEEZER_APP_SECRET");
      return { configured: missing.length === 0, missingVars: missing };
    }
  }
}
