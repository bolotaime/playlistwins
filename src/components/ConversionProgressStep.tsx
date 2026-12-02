"use client";

import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  RotateCcw,
  XCircle,
} from "lucide-react";
import type { CreatedPlaylistResult } from "@/lib/providers/types";
import type { ProviderId } from "@/lib/env";
import { PROVIDER_META } from "./types";

export interface ConversionProgressState {
  status: "running" | "complete" | "error";
  statusMessage: string;
  added: number;
  total: number;
  createdPlaylist: CreatedPlaylistResult | null;
  failedCount: number;
  errorMessage: string | null;
  unmatchedLabels: string[];
}

interface ConversionProgressStepProps {
  targetProvider: ProviderId;
  state: ConversionProgressState;
  onRestart: () => void;
}

export function ConversionProgressStep({
  targetProvider,
  state,
  onRestart,
}: ConversionProgressStepProps) {
  const meta = PROVIDER_META[targetProvider];
  const percent =
    state.total > 0 ? Math.min(100, Math.round((state.added / state.total) * 100)) : 0;

  function handleDownloadUnmatched() {
    const content = [
      `Faixas não transferidas (${state.unmatchedLabels.length}):`,
      "",
      ...state.unmatchedLabels,
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "playlistwins-nao-encontradas.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-5">
        <div className="flex items-center gap-3">
          {state.status === "running" && (
            <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
          )}
          {state.status === "complete" && (
            <CheckCircle2 className="h-6 w-6 text-emerald-400" />
          )}
          {state.status === "error" && (
            <XCircle className="h-6 w-6 text-rose-400" />
          )}

          <div>
            <h2 className="text-lg font-semibold text-zinc-100">
              {state.status === "running"
                ? `Convertendo para ${meta.name}...`
                : state.status === "complete"
                ? "Conversão concluída!"
                : "Erro durante a conversão"}
            </h2>
            <p className="text-xs text-zinc-400">
              {state.errorMessage || state.statusMessage}
            </p>
          </div>
        </div>

        {/* Progress bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>
              {state.added} de {state.total} faixas adicionadas
            </span>
            <span className="font-mono text-zinc-200">{percent}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                state.status === "error"
                  ? "bg-rose-500"
                  : state.status === "complete"
                  ? "bg-emerald-500"
                  : "bg-violet-500"
              }`}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>

        {/* Final result card */}
        {state.status === "complete" && state.createdPlaylist && (
          <div className="flex flex-col gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-emerald-200">
                {state.createdPlaylist.name}
              </p>
              <p className="text-xs text-emerald-300/80">
                {state.added} faixas adicionadas com sucesso
                {state.failedCount > 0
                  ? ` • ${state.failedCount} falharam`
                  : ""}
              </p>
            </div>
            <a
              href={state.createdPlaylist.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
            >
              Abrir no {meta.name}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        {/* Unmatched export */}
        {state.status !== "running" && state.unmatchedLabels.length > 0 && (
          <div className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-zinc-400">
              {state.unmatchedLabels.length} faixas não foram incluídas ou não
              foram encontradas no destino.
            </p>
            <button
              type="button"
              onClick={handleDownloadUnmatched}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Baixar lista (.txt)
            </button>
          </div>
        )}
      </div>

      {state.status !== "running" && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Converter outra playlist
          </button>
        </div>
      )}
    </section>
  );
}
