"use client";

import {
  ArrowRight,
  CheckCircle2,
  Globe,
  Link2,
  LogOut,
  Settings2,
} from "lucide-react";
import type { ProviderId } from "@/lib/env";
import { PROVIDER_META, type ProviderStatus } from "./types";

interface ProviderConnectStepProps {
  providers: ProviderStatus[];
  onDisconnect: (provider: ProviderId) => Promise<void>;
  onContinue: () => void;
}

export function ProviderConnectStep({
  providers,
  onDisconnect,
  onContinue,
}: ProviderConnectStepProps) {
  const connectedCount = providers.filter((p) => p.connected).length;
  const hasPublicImport = providers.some((p) => p.supportsPublicUrlImport);
  const canContinue = connectedCount >= 1 || hasPublicImport;

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h2 className="text-xl font-semibold text-zinc-100">
          1. Conecte suas contas de streaming
        </h2>
        <p className="text-sm text-zinc-400">
          Nenhum cadastro é necessário. Seus tokens ficam armazenados apenas em
          um cookie criptografado na sua sessão local e podem ser removidos a
          qualquer momento.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {providers.map((provider) => {
          const meta = PROVIDER_META[provider.id];

          return (
            <div
              key={provider.id}
              className={`flex flex-col justify-between rounded-2xl border p-5 transition ${
                provider.connected
                  ? `${meta.accentBorder} bg-zinc-900/90`
                  : "border-zinc-800 bg-zinc-900/50"
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`h-3 w-3 rounded-full ${meta.accentBg}`}
                    />
                    <h3 className="font-semibold text-zinc-100">
                      {meta.name}
                    </h3>
                  </div>

                  {provider.connected ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Conectado
                    </span>
                  ) : provider.supportsPublicUrlImport &&
                    !provider.configured ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/30 bg-violet-500/15 px-2.5 py-0.5 text-xs font-medium text-violet-300">
                      <Globe className="h-3 w-3" />
                      URL Pública
                    </span>
                  ) : !provider.configured ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                      <Settings2 className="h-3 w-3" />
                      Sem chaves
                    </span>
                  ) : null}
                </div>

                <p className="text-xs leading-relaxed text-zinc-400">
                  {meta.tagline}
                </p>

                {provider.connected && provider.user && (
                  <div className="flex items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    {provider.user.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={provider.user.avatarUrl}
                        alt={provider.user.displayName}
                        className="h-8 w-8 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-800 text-xs font-bold text-zinc-300">
                        {provider.user.displayName.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-zinc-200">
                        {provider.user.displayName}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        Sessão ativa
                      </p>
                    </div>
                  </div>
                )}

                {!provider.configured && (
                  <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-2.5 text-[11px] text-zinc-400">
                    {provider.supportsPublicUrlImport ? (
                      <>
                        Você já pode importar playlists públicas da Deezer por
                        URL na próxima etapa. Para criar playlists na Deezer,
                        configure{" "}
                        <code className="text-zinc-300">
                          {provider.missingVars.join(", ")}
                        </code>
                        .
                      </>
                    ) : (
                      <>
                        Configure{" "}
                        <code className="text-zinc-300">
                          {provider.missingVars.join(", ")}
                        </code>{" "}
                        no <code className="text-zinc-300">.env.local</code>{" "}
                        para habilitar o OAuth.
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-5">
                {provider.connected ? (
                  <button
                    type="button"
                    onClick={() => onDisconnect(provider.id)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 px-4 py-2.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Desconectar
                  </button>
                ) : (
                  <a
                    href={
                      provider.configured
                        ? `/api/auth/${provider.id}/login`
                        : undefined
                    }
                    aria-disabled={!provider.configured}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                      provider.configured
                        ? "bg-zinc-100 text-zinc-950 hover:bg-white"
                        : "pointer-events-none bg-zinc-800/60 text-zinc-500"
                    }`}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    {provider.configured
                      ? `Conectar ${meta.name}`
                      : "Aguardando credenciais"}
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-4 sm:flex-row sm:items-center">
        <p className="text-xs text-zinc-400">
          {connectedCount >= 2
            ? `${connectedCount} plataformas conectadas. Tudo pronto para escolher sua playlist.`
            : connectedCount === 1
            ? "Você tem 1 conta conectada. Pode avançar para importar uma playlist pública da Deezer ou testar a listagem."
            : "Mesmo sem chaves OAuth configuradas ainda, você pode avançar para testar a importação de playlists públicas da Deezer por URL."}
        </p>
        <button
          type="button"
          disabled={!canContinue}
          onClick={onContinue}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          Escolher playlist
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
