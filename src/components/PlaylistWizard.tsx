"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import type { PreviewMatchResponse } from "@/lib/conversion/engine";
import type { ProviderId } from "@/lib/env";
import type { CreatedPlaylistResult } from "@/lib/providers/types";
import {
  ConversionProgressStep,
  type ConversionProgressState,
} from "./ConversionProgressStep";
import { MatchReviewStep } from "./MatchReviewStep";
import { PlaylistSelectStep } from "./PlaylistSelectStep";
import { ProviderConnectStep } from "./ProviderConnectStep";
import { StepIndicator } from "./StepIndicator";
import type { ProviderStatus, WizardStep } from "./types";

interface PlaylistWizardProps {
  initialProviders: ProviderStatus[];
}

export function PlaylistWizard({ initialProviders }: PlaylistWizardProps) {
  const [providers, setProviders] =
    useState<ProviderStatus[]>(initialProviders);
  const [step, setStep] = useState<WizardStep>(1);
  const [banner, setBanner] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [preview, setPreview] = useState<PreviewMatchResponse | null>(null);
  const [conversionState, setConversionState] =
    useState<ConversionProgressState | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authError = params.get("authError");
    const connected = params.get("connected");

    if (authError) {
      setBanner({ type: "error", message: authError });
      window.history.replaceState({}, "", "/");
    } else if (connected) {
      setBanner({
        type: "success",
        message: `Conta ${connected} conectada com sucesso.`,
      });
      window.history.replaceState({}, "", "/");
    }
  }, []);

  async function refreshStatus() {
    const res = await fetch("/api/auth/status");
    if (res.ok) {
      const data = (await res.json()) as { providers: ProviderStatus[] };
      setProviders(data.providers);
    }
  }

  async function handleDisconnect(providerId: ProviderId) {
    await fetch(`/api/auth/${providerId}/disconnect`, { method: "POST" });
    await refreshStatus();
  }

  async function handleSelectPlaylist(params: {
    sourceProvider: ProviderId;
    targetProvider: ProviderId;
    playlistIdOrUrl: string;
    playlistName: string;
  }) {
    setIsLoadingPreview(true);
    setBanner(null);

    try {
      const res = await fetch("/api/convert/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceProvider: params.sourceProvider,
          targetProvider: params.targetProvider,
          playlistIdOrUrl: params.playlistIdOrUrl,
        }),
      });
      const data = (await res.json()) as PreviewMatchResponse & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Erro ao analisar playlist.");
      }

      setPreview(data);
      setStep(3);
    } catch (err) {
      setBanner({
        type: "error",
        message:
          err instanceof Error ? err.message : "Erro ao gerar prévia.",
      });
    } finally {
      setIsLoadingPreview(false);
    }
  }

  async function handleStartConversion(config: {
    playlistName: string;
    description: string;
    isPublic: boolean;
    selectedTrackIds: string[];
    unmatchedLabels: string[];
  }) {
    if (!preview) return;

    setStep(4);
    setConversionState({
      status: "running",
      statusMessage: "Iniciando transferência...",
      added: 0,
      total: config.selectedTrackIds.length,
      createdPlaylist: null,
      failedCount: 0,
      errorMessage: null,
      unmatchedLabels: config.unmatchedLabels,
    });

    try {
      const response = await fetch("/api/convert/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetProvider: preview.targetProvider,
          playlistName: config.playlistName,
          description: config.description,
          isPublic: config.isPublic,
          trackIds: config.selectedTrackIds,
        }),
      });

      if (!response.ok || !response.body) {
        const errBody = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errBody.error || "Falha ao iniciar conversão.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const rawEvents = buffer.split("\n\n");
        buffer = rawEvents.pop() ?? "";

        for (const rawEvent of rawEvents) {
          const lines = rawEvent.split("\n");
          let eventName = "message";
          let dataStr = "";

          for (const line of lines) {
            if (line.startsWith("event:")) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataStr += line.slice(5).trim();
            }
          }

          if (!dataStr) continue;
          const payload = JSON.parse(dataStr) as Record<string, unknown>;

          if (eventName === "status") {
            setConversionState((prev) =>
              prev
                ? {
                    ...prev,
                    statusMessage: String(payload.message ?? prev.statusMessage),
                  }
                : prev
            );
          } else if (eventName === "playlist_created") {
            setConversionState((prev) =>
              prev
                ? {
                    ...prev,
                    createdPlaylist: payload.playlist as CreatedPlaylistResult,
                    statusMessage: "Playlist criada. Adicionando faixas...",
                  }
                : prev
            );
          } else if (eventName === "progress") {
            setConversionState((prev) =>
              prev
                ? {
                    ...prev,
                    added: Number(payload.added ?? prev.added),
                    total: Number(payload.total ?? prev.total),
                    statusMessage: `Adicionando faixas (${payload.added}/${payload.total})...`,
                  }
                : prev
            );
          } else if (eventName === "complete") {
            const failed = Array.isArray(payload.failedTrackIds)
              ? payload.failedTrackIds.length
              : 0;
            setConversionState((prev) =>
              prev
                ? {
                    ...prev,
                    status: "complete",
                    added: Number(payload.addedCount ?? prev.added),
                    failedCount: failed,
                    createdPlaylist:
                      (payload.playlist as CreatedPlaylistResult) ??
                      prev.createdPlaylist,
                    statusMessage: "Transferência finalizada com sucesso!",
                  }
                : prev
            );
          } else if (eventName === "error") {
            setConversionState((prev) =>
              prev
                ? {
                    ...prev,
                    status: "error",
                    errorMessage: String(
                      payload.message ?? "Erro durante a conversão."
                    ),
                  }
                : prev
            );
          }
        }
      }
    } catch (err) {
      setConversionState((prev) =>
        prev
          ? {
              ...prev,
              status: "error",
              errorMessage:
                err instanceof Error
                  ? err.message
                  : "Erro inesperado durante a conversão.",
            }
          : prev
      );
    }
  }

  return (
    <div className="space-y-6">
      <StepIndicator
        currentStep={step}
        onStepClick={(targetStep) => {
          if (step === 4 && conversionState?.status === "running") return;
          setStep(targetStep);
        }}
      />

      {banner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
            banner.type === "error"
              ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            )}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-zinc-400 hover:text-zinc-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="rounded-3xl border border-zinc-800/80 bg-zinc-900/30 p-5 sm:p-7">
        {step === 1 && (
          <ProviderConnectStep
            providers={providers}
            onDisconnect={handleDisconnect}
            onContinue={() => setStep(2)}
          />
        )}

        {step === 2 && (
          <PlaylistSelectStep
            providers={providers}
            onBack={() => setStep(1)}
            onSelectPlaylist={handleSelectPlaylist}
            isLoadingPreview={isLoadingPreview}
          />
        )}

        {step === 3 && preview && (
          <MatchReviewStep
            preview={preview}
            targetStatus={providers.find(
              (p) => p.id === preview.targetProvider
            )}
            onBack={() => setStep(2)}
            onStartConversion={handleStartConversion}
          />
        )}

        {step === 4 && preview && conversionState && (
          <ConversionProgressStep
            targetProvider={preview.targetProvider}
            state={conversionState}
            onRestart={() => {
              setPreview(null);
              setConversionState(null);
              setStep(2);
            }}
          />
        )}
      </div>
    </div>
  );
}
