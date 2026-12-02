import { cookies } from "next/headers";
import { decryptPayload, encryptPayload } from "./crypto";
import { getSessionSecret, type ProviderId } from "../env";

export const SESSION_COOKIE_NAME = "pw_session";
export const OAUTH_STATE_COOKIE_NAME = "pw_oauth_state";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days
const OAUTH_STATE_MAX_AGE_SECONDS = 60 * 10; // 10 minutes

export interface ProviderUserProfile {
  id: string;
  displayName: string;
  avatarUrl?: string;
}

export interface ProviderToken {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // epoch ms; 0 means non-expiring
  user: ProviderUserProfile;
}

export interface SessionData {
  spotify?: ProviderToken;
  youtube?: ProviderToken;
  deezer?: ProviderToken;
}

export interface OAuthStateCookie {
  provider: ProviderId;
  state: string;
  codeVerifier?: string;
  createdAt: number;
}

export async function getSession(): Promise<SessionData> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) return {};

  const parsed = decryptPayload<SessionData>(raw, getSessionSecret());
  return parsed ?? {};
}

export async function saveSession(session: SessionData): Promise<void> {
  const cookieStore = await cookies();
  const encrypted = encryptPayload(session, getSessionSecret());

  cookieStore.set(SESSION_COOKIE_NAME, encrypted, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function setProviderToken(
  provider: ProviderId,
  token: ProviderToken
): Promise<void> {
  const session = await getSession();
  session[provider] = token;
  await saveSession(session);
}

export async function clearProviderToken(provider: ProviderId): Promise<void> {
  const session = await getSession();
  delete session[provider];
  await saveSession(session);
}

export async function setOAuthState(payload: OAuthStateCookie): Promise<void> {
  const cookieStore = await cookies();
  const encrypted = encryptPayload(payload, getSessionSecret());

  cookieStore.set(OAUTH_STATE_COOKIE_NAME, encrypted, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: OAUTH_STATE_MAX_AGE_SECONDS,
  });
}

export async function consumeOAuthState(): Promise<OAuthStateCookie | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(OAUTH_STATE_COOKIE_NAME)?.value;
  cookieStore.delete(OAUTH_STATE_COOKIE_NAME);

  if (!raw) return null;
  return decryptPayload<OAuthStateCookie>(raw, getSessionSecret());
}

export function isTokenExpiringSoon(token: ProviderToken): boolean {
  if (!token.expiresAt || token.expiresAt === 0) return false;
  return Date.now() >= token.expiresAt - 60_000;
}
