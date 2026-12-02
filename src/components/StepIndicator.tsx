"use client";

import { Check } from "lucide-react";
import type { WizardStep } from "./types";

const STEPS: Array<{ id: WizardStep; label: string }> = [
  { id: 1, label: "Conectar" },
  { id: 2, label: "Origem" },
  { id: 3, label: "Revisar" },
  { id: 4, label: "Converter" },
];

interface StepIndicatorProps {
  currentStep: WizardStep;
  onStepClick?: (step: WizardStep) => void;
}

export function StepIndicator({
  currentStep,
  onStepClick,
}: StepIndicatorProps) {
  return (
    <nav aria-label="Etapas da conversão" className="w-full">
      <ol className="grid grid-cols-4 gap-2 sm:gap-4">
        {STEPS.map((step) => {
          const isCompleted = step.id < currentStep;
          const isCurrent = step.id === currentStep;
          const canClick = isCompleted && Boolean(onStepClick);

          return (
            <li key={step.id}>
              <button
                type="button"
                disabled={!canClick}
                onClick={() => canClick && onStepClick?.(step.id)}
                className={`group flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                  isCurrent
                    ? "border-violet-500/60 bg-violet-500/10 text-zinc-100"
                    : isCompleted
                    ? "border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700 cursor-pointer"
                    : "border-zinc-900 bg-zinc-950/60 text-zinc-500 cursor-default"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    isCompleted
                      ? "bg-emerald-500/20 text-emerald-400"
                      : isCurrent
                      ? "bg-violet-500 text-white"
                      : "bg-zinc-800 text-zinc-500"
                  }`}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" /> : step.id}
                </span>
                <span className="truncate text-xs font-medium sm:text-sm">
                  {step.label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
