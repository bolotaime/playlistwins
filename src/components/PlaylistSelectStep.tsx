"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Disc3,
  Globe,
  Loader2,
  Music2,
  Search,
} from "lucide-react";
import type { ProviderId } from "@/lib/env";
import type { NormalizedPlaylist, NormalizedTrack } from "@/lib/providers/types";
import { PROVIDER_META, type ProviderStatus } from "./types";

interface PlaylistSelectStepProps {
  providers: ProviderStatus[];
  onBack: () => void;
  onSelectPlaylist: (params: {
    sourceProvider: ProviderId;
    targetProvider: ProviderId;
    playlistIdOrUrl: string;
    playlistName: string;
  }) => Promise<void>;
  isLoadingPreview: boolean;
}

export function PlaylistSelectStep({
  providers,
  onBack,
  onSelectPlaylist,
  isLoadingPreview,
}: PlaylistSelectStepProps) {
  const defaultSource: ProviderId =
    providers.find((p) => p.connected)?.id ?? "deezer";
  const defaultTarget: ProviderId =
    providers.find((p) => p.id !== defaultSource && p.connected)?.id ??
    (defaultSource === "spotify" ? "youtube" : "spotify");

  const [sourceProvider, setSourceProvider] =
    useState<ProviderId>(defaultSource);
  const [targetProvider, setTargetProvider] =
    useState<ProviderId>(defaultTarget);

  const [playlists, setPlaylists] = useState<NormalizedPlaylist[]>([]);
  const [loadingPlaylists, setLoadingPlaylists] = useState(false);
  const [playlistsError, setPlaylistsError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedPlaylist, setSelectedPlaylist] =
    useState<NormalizedPlaylist | null>(null);

  // Public URL import state (Deezer)
  const [publicUrl, setPublicUrl] = useState("");
  const [importedPublic, setImportedPublic] = useState<{
    playlist: NormalizedPlaylist;
    tracks: NormalizedTrack[];
  } | null>(null);
  const [loadingPublic, setLoadingPublic] = useState(false);

  const sourceStatus = providers.find((p) => p.id === sourceProvider);
  const targetStatus = providers.find((p) => p.id === targetProvider);

  useEffect(() => {
    if (sourceProvider === targetProvider) {
      const alt = providers.find((p) => p.id !== sourceProvider)?.id;
      if (alt) setTargetProvider(alt);
    }
  }, [sourceProvider, targetProvider, providers]);

  useEffect(() => {
    setSelectedPlaylist(null);
    setImportedPublic(null);
    setPlaylistsError(null);

    if (!sourceStatus?.connected) {
      setPlaylists([]);
      return;
    }

    let cancelled = false;
    setLoadingPlaylists(true);

    fetch(`/api/playlists?provider=${sourceProvider}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          playlists?: NormalizedPlaylist[];
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || "Erro ao carregar playlists.");
        return data.playlists ?? [];
      })
      .then((items) => {
        if (!cancelled) setPlaylists(items);
      })
      .catch((err: Error) => {
        if (!cancelled) setPlaylistsError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingPlaylists(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sourceProvider, sourceStatus?.connected]);

  async function handleImportPublicUrl(e: React.FormEvent) {
    e.preventDefault();
    if (!publicUrl.trim()) return;

    setLoadingPublic(true);
    setPlaylistsError(null);
    setImportedPublic(null);

    try {
      const res = await fetch(
        `/api/playlists?provider=${sourceProvider}&url=${encodeURIComponent(
          publicUrl.trim()
        )}`
      );
      const data = (await res.json()) as {
        playlist?: NormalizedPlaylist;
        tracks?: NormalizedTrack[];
        error?: string;
      };
      if (!res.ok || !data.playlist) {
        throw new Error(data.error || "Não foi possível importar essa URL.");
      }
      setImportedPublic({
        playlist: data.playlist,
        tracks: data.tracks ?? [],
      });
      setSelectedPlaylist(data.playlist);
    } catch (err) {
      setPlaylistsError(
        err instanceof Error ? err.message : "Erro ao importar playlist."
      );
    } finally {
      setLoadingPublic(false);
    }
  }

  const filteredPlaylists = playlists.filter((pl) =>
    pl.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  const canProceed =
    Boolean(selectedPlaylist) &&
    sourceProvider !== targetProvider &&
    !isLoadingPreview &&
    (targetProvider === "deezer" || Boolean(targetStatus?.connected));

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h2 className="text-xl font-semibold text-zinc-100">
          2. Escolha a playlist de origem e o destino
        </h2>
        <p className="text-sm text-zinc-400">
          Selecione de onde a playlist vai sair e para qual serviço deseja
          transferir.
        </p>
      </div>

      {/* Source & Target selectors */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-2.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Origem
          </label>
          <div className="grid grid-cols-3 gap-2">
            {providers.map((p) => {
              const active = p.id === sourceProvider;
              const disabled = !p.connected && !p.supportsPublicUrlImport;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setSourceProvider(p.id)}
                  className={`rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                    active
                      ? `${PROVIDER_META[p.id].badgeBg}`
                      : disabled
                      ? "border-zinc-900 bg-zinc-950/40 text-zinc-600 cursor-not-allowed"
                      : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700 cursor-pointer"
                  }`}
                >
                  {PROVIDER_META[p.id].name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-2.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Destino
          </label>
          <div className="grid grid-cols-3 gap-2">
            {providers.map((p) => {
              const active = p.id === targetProvider;
              const isSameAsSource = p.id === sourceProvider;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={isSameAsSource}
                  onClick={() => setTargetProvider(p.id)}
                  className={`rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                    active
                      ? `${PROVIDER_META[p.id].badgeBg}`
                      : isSameAsSource
                      ? "border-zinc-900 bg-zinc-950/40 text-zinc-600 cursor-not-allowed"
                      : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700 cursor-pointer"
                  }`}
                >
                  {PROVIDER_META[p.id].name}
                </button>
              );
            })}
          </div>
          {!targetStatus?.connected && (
            <p className="text-[11px] text-amber-400">
              {targetProvider === "deezer"
                ? "Deezer sem OAuth permite pré-visualizar o matching, mas exige OAuth para criar a playlist na sua conta."
                : `Conecte sua conta do ${PROVIDER_META[targetProvider].name} na etapa 1 para buscar e criar playlists lá.`}
            </p>
          )}
        </div>
      </div>

      {/* Public URL Import for Deezer */}
      {sourceStatus?.supportsPublicUrlImport && (
        <form
          onSubmit={handleImportPublicUrl}
          className="rounded-2xl border border-violet-500/25 bg-violet-500/5 p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-violet-300">
            <Globe className="h-4 w-4" />
            Importar playlist pública da {PROVIDER_META[sourceProvider].name}{" "}
            por URL ou ID (não requer login)
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={publicUrl}
              onChange={(e) => setPublicUrl(e.target.value)}
              placeholder="Ex.: https://www.deezer.com/br/playlist/908622995"
              className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loadingPublic || !publicUrl.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-40 cursor-pointer"
            >
              {loadingPublic ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              Carregar playlist
            </button>
          </div>
        </form>
      )}

      {playlistsError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {playlistsError}
        </div>
      )}

      {/* Imported public playlist preview */}
      {importedPublic && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
          <div className="flex items-center gap-3.5">
            {importedPublic.playlist.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={importedPublic.playlist.coverUrl}
                alt={importedPublic.playlist.name}
                className="h-14 w-14 rounded-xl object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-zinc-800">
                <Disc3 className="h-6 w-6 text-zinc-400" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-zinc-100">
                {importedPublic.playlist.name}
              </p>
              <p className="text-xs text-zinc-400">
                {importedPublic.tracks.length} faixas carregadas
                {importedPublic.playlist.ownerName
                  ? ` • por ${importedPublic.playlist.ownerName}`
                  : ""}
              </p>
            </div>
          </div>
          {importedPublic.tracks.length > 0 && (
            <div className="max-h-44 overflow-y-auto rounded-xl border border-zinc-800/80 bg-zinc-950/70 divide-y divide-zinc-900">
              {importedPublic.tracks.slice(0, 15).map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <span className="truncate text-zinc-200">{t.title}</span>
                  <span className="truncate text-zinc-500">
                    {t.artists.join(", ")}
                  </span>
                </div>
              ))}
              {importedPublic.tracks.length > 15 && (
                <div className="px-3 py-2 text-center text-[11px] text-zinc-500">
                  + {importedPublic.tracks.length - 15} faixas
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Authenticated user playlists */}
      {sourceStatus?.connected && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`Filtrar suas playlists do ${PROVIDER_META[sourceProvider].name}...`}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 py-2.5 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          {loadingPlaylists ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              Carregando playlists...
            </div>
          ) : filteredPlaylists.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 py-10 text-center text-sm text-zinc-500">
              Nenhuma playlist encontrada.
            </div>
          ) : (
            <div className="grid max-h-80 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
              {filteredPlaylists.map((pl) => {
                const isSelected = selectedPlaylist?.id === pl.id;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => setSelectedPlaylist(pl)}
                    className={`flex items-center gap-3 rounded-xl border p-3 text-left transition cursor-pointer ${
                      isSelected
                        ? "border-violet-500 bg-violet-500/10"
                        : "border-zinc-800/80 bg-zinc-900/40 hover:border-zinc-700"
                    }`}
                  >
                    {pl.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={pl.coverUrl}
                        alt={pl.name}
                        className="h-12 w-12 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-zinc-800">
                        <Music2 className="h-5 w-5 text-zinc-500" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-zinc-100">
                        {pl.name}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {pl.trackCount} faixas
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Footer actions */}
      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </button>

        <button
          type="button"
          disabled={!canProceed}
          onClick={() => {
            if (!selectedPlaylist) return;
            onSelectPlaylist({
              sourceProvider,
              targetProvider,
              playlistIdOrUrl: selectedPlaylist.id,
              playlistName: selectedPlaylist.name,
            });
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          {isLoadingPreview ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Buscando correspondências...
            </>
          ) : (
            <>
              Analisar faixas
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
    </section>
  );
}
