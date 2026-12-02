import type { ProviderId } from "@/lib/env";
import type { ProviderUserProfile } from "@/lib/auth/session";

export interface ProviderStatus {
  id: ProviderId;
  displayName: string;
  configured: boolean;
  missingVars: string[];
  supportsPublicUrlImport: boolean;
  connected: boolean;
  user: ProviderUserProfile | null;
}

export type WizardStep = 1 | 2 | 3 | 4;

export const PROVIDER_META: Record<
  ProviderId,
  {
    name: string;
    accentBg: string;
    accentText: string;
    accentBorder: string;
    badgeBg: string;
    tagline: string;
  }
> = {
  spotify: {
    name: "Spotify",
    accentBg: "bg-emerald-500",
    accentText: "text-emerald-400",
    accentBorder: "border-emerald-500/40",
    badgeBg: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    tagline: "Suporta leitura, busca por ISRC e criação de playlists.",
  },
  youtube: {
    name: "YouTube Music",
    accentBg: "bg-rose-500",
    accentText: "text-rose-400",
    accentBorder: "border-rose-500/40",
    badgeBg: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    tagline: "Integração via YouTube Data API v3 (conta Google).",
  },
  deezer: {
    name: "Deezer",
    accentBg: "bg-violet-500",
    accentText: "text-violet-400",
    accentBorder: "border-violet-500/40",
    badgeBg: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    tagline: "Importação pública por URL sem login + OAuth opcional.",
  },
};
