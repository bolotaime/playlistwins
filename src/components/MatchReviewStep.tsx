"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Play,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { PreviewMatchResponse } from "@/lib/conversion/engine";
import type { MatchConfidence } from "@/lib/matching/matcher";
import { PROVIDER_META, type ProviderStatus } from "./types";

interface MatchReviewStepProps {
  preview: PreviewMatchResponse;
  targetStatus?: ProviderStatus;
  onBack: () => void;
  onStartConversion: (config: {
    playlistName: string;
    description: string;
    isPublic: boolean;
    selectedTrackIds: string[];
    unmatchedLabels: string[];
  }) => void;
}

const CONFIDENCE_BADGE: Record<
  MatchConfidence,
  { label: string; className: string }
> = {
  exact: {
    label: "Exata",
    className: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
  },
  high: {
    label: "Alta",
    className: "border-sky-500/30 bg-sky-500/15 text-sky-300",
  },
  medium: {
    label: "Revisar",
    className: "border-amber-500/30 bg-amber-500/15 text-amber-300",
  },
  unmatched: {
    label: "Não encontrada",
    className: "border-rose-500/30 bg-rose-500/15 text-rose-300",
  },
};

export function MatchReviewStep({
  preview,
  targetStatus,
  onBack,
  onStartConversion,
}: MatchReviewStepProps) {
  const [playlistName, setPlaylistName] = useState(preview.sourcePlaylist.name);
  const [description, setDescription] = useState(
    preview.sourcePlaylist.description || "Convertida com Playlistwins"
  );
  const [isPublic, setIsPublic] = useState(false);

  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(() => {
    const initial = new Set<number>();
    preview.matches.forEach((m, idx) => {
      if (m.matchedTrack && m.confidence !== "unmatched") {
        initial.add(idx);
      }
    });
    return initial;
  });

  const selectedTrackIds = useMemo(() => {
    const ids: string[] = [];
    preview.matches.forEach((m, idx) => {
      if (selectedIndices.has(idx) && m.matchedTrack) {
        ids.push(m.matchedTrack.id);
      }
    });
    return ids;
  }, [preview.matches, selectedIndices]);

  const unmatchedLabels = useMemo(() => {
    return preview.matches
      .filter((m, idx) => !m.matchedTrack || !selectedIndices.has(idx))
      .map(
        (m) =>
          `${m.sourceTrack.title} — ${m.sourceTrack.artists.join(", ") || "Artista desconhecido"}`
      );
  }, [preview.matches, selectedIndices]);

  function toggleIndex(idx: number) {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }

  const targetMeta = PROVIDER_META[preview.targetProvider];
  const showYouTubeQuotaWarning =
    preview.targetProvider === "youtube" && selectedTrackIds.length > 50;
  const canExecute =
    Boolean(targetStatus?.connected) &&
    selectedTrackIds.length > 0 &&
    playlistName.trim().length > 0;

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h2 className="text-xl font-semibold text-zinc-100">
          3. Revise as correspondências e configure o destino
        </h2>
        <p className="text-sm text-zinc-400">
          Origem:{" "}
          <span className="font-medium text-zinc-200">
            {preview.sourcePlaylist.name}
          </span>{" "}
          → Destino:{" "}
          <span className={`font-medium ${targetMeta.accentText}`}>
            {targetMeta.name}
          </span>
        </p>
      </div>

      {/* Summary pills */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
          <p className="text-xs text-zinc-400">Total</p>
          <p className="mt-1 text-2xl font-bold text-zinc-100">
            {preview.summary.total}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
          <p className="text-xs text-emerald-400">Exatas / Alta</p>
          <p className="mt-1 text-2xl font-bold text-emerald-300">
            {preview.summary.exact + preview.summary.high}
          </p>
        </div>
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
          <p className="text-xs text-amber-400">Revisar</p>
          <p className="mt-1 text-2xl font-bold text-amber-300">
            {preview.summary.medium}
          </p>
        </div>
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3">
          <p className="text-xs text-rose-400">Não encontradas</p>
          <p className="mt-1 text-2xl font-bold text-rose-300">
            {preview.summary.unmatched}
          </p>
        </div>
      </div>

      {/* Destination playlist settings */}
      <div className="grid gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-400">
            Nome da nova playlist
          </label>
          <input
            type="text"
            value={playlistName}
            onChange={(e) => setPlaylistName(e.target.value)}
            maxLength={150}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-400">
            Descrição (opcional)
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={300}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
          />
        </div>
        <label className="flex items-center gap-2.5 text-xs text-zinc-300 sm:col-span-2 cursor-pointer">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
            className="h-4 w-4 rounded border-zinc-700 bg-zinc-950 accent-violet-500"
          />
          Tornar playlist pública no {targetMeta.name}
        </label>
      </div>

      {showYouTubeQuotaWarning && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p>
            Atenção: a YouTube Data API v3 possui cota padrão de 10.000
            unidades/dia (~50 unidades por faixa adicionada). Com{" "}
            {selectedTrackIds.length} faixas selecionadas, a cota diária pode
            ser atingida parcialmente.
          </p>
        </div>
      )}

      {!targetStatus?.connected && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p>
            Você ainda não conectou sua conta do {targetMeta.name} via OAuth.
            Conecte na etapa 1 para criar a playlist automaticamente.
          </p>
        </div>
      )}

      {/* Track matching list */}
      <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/60">
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5 text-xs text-zinc-400">
          <span>
            {selectedTrackIds.length} de {preview.matches.length} faixas
            selecionadas para envio
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
            <Sparkles className="h-3 w-3" />
            Matching por ISRC + similaridade
          </span>
        </div>

        <div className="max-h-96 divide-y divide-zinc-900 overflow-y-auto">
          {preview.matches.map((item, idx) => {
            const badge = CONFIDENCE_BADGE[item.confidence];
            const isChecked = selectedIndices.has(idx);
            const hasMatch = Boolean(item.matchedTrack);

            return (
              <div
                key={`${item.sourceTrack.id}-${idx}`}
                className="flex items-center gap-3 px-4 py-3 text-xs transition hover:bg-zinc-900/40"
              >
                <button
                  type="button"
                  disabled={!hasMatch}
                  onClick={() => hasMatch && toggleIndex(idx)}
                  aria-label={`Selecionar ${item.sourceTrack.title}`}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition ${
                    !hasMatch
                      ? "border-zinc-800 bg-zinc-900/40 text-zinc-700 cursor-not-allowed"
                      : isChecked
                      ? "border-violet-500 bg-violet-600 text-white cursor-pointer"
                      : "border-zinc-700 bg-zinc-900 text-transparent hover:border-zinc-500 cursor-pointer"
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                </button>

                <div className="min-w-0 flex-1 grid gap-1 sm:grid-cols-2 sm:gap-4">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-zinc-200">
                      {item.sourceTrack.title}
                    </p>
                    <p className="truncate text-[11px] text-zinc-500">
                      {item.sourceTrack.artists.join(", ") || "—"}
                    </p>
                  </div>

                  <div className="min-w-0 flex items-center gap-2">
                    {item.matchedTrack ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <div className="min-w-0">
                          <p className="truncate text-zinc-300">
                            {item.matchedTrack.title}
                          </p>
                          <p className="truncate text-[11px] text-zinc-500">
                            {item.matchedTrack.artists.join(", ") || "—"}
                            {item.matchedBy === "isrc" ? " • ISRC" : ""}
                          </p>
                        </div>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-rose-400">
                        <XCircle className="h-3.5 w-3.5 shrink-0" />
                        Sem correspondência no destino
                      </span>
                    )}
                  </div>
                </div>

                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${badge.className}`}
                >
                  {badge.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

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
          disabled={!canExecute}
          onClick={() =>
            onStartConversion({
              playlistName: playlistName.trim(),
              description: description.trim(),
              isPublic,
              selectedTrackIds,
              unmatchedLabels,
            })
          }
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <Play className="h-4 w-4" />
          Criar playlist ({selectedTrackIds.length} faixas)
        </button>
      </div>
    </section>
  );
}
