import React, { useState } from 'react';
import { Play, Loader2, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { CURRICULUM_MODULES } from '../lib/samples';
import {
  ClaimsStagePanel,
  EvidenceStagePanel,
  ExifStagePanel,
  VerdictOverviewPanel,
  VisionStagePanel,
} from './StageViews';
import type {
  ClaimsReport,
  EvidenceReport,
  ExifReport,
  StageKey,
  StageStatus,
  VerdictReport,
  VisionReport,
} from '../types/verification';

interface PipelineLabViewProps {
  hasImage: boolean;
  caption: string;
  imageName: string;
  stageStatuses: Record<StageKey, StageStatus>;
  stageErrors: Partial<Record<StageKey, string>>;
  exif: ExifReport | null;
  vision: VisionReport | null;
  claims: ClaimsReport | null;
  evidence: EvidenceReport | null;
  verdict: VerdictReport | null;
  initialFocusStage?: StageKey;
  onRunSingleStage: (stage: StageKey) => Promise<void>;
  onRunAllStages: () => Promise<void>;
  onGoToVerify: () => void;
}

export const PipelineLabView: React.FC<PipelineLabViewProps> = ({
  hasImage,
  caption,
  imageName,
  stageStatuses,
  stageErrors,
  exif,
  vision,
  claims,
  evidence,
  verdict,
  initialFocusStage = 'exif',
  onRunSingleStage,
  onRunAllStages,
  onGoToVerify,
}) => {
  const [selectedStage, setSelectedStage] = useState<StageKey>(initialFocusStage);

  React.useEffect(() => {
    setSelectedStage(initialFocusStage);
  }, [initialFocusStage]);

  const activeModule =
    CURRICULUM_MODULES.find((m) => m.stageKey === selectedStage) ?? CURRICULUM_MODULES[0];

  const getStageDuration = (key: StageKey): number | null => {
    if (key === 'exif') return exif?.durationMs ?? null;
    if (key === 'vision') return vision?.durationMs ?? null;
    if (key === 'claims') return claims?.durationMs ?? null;
    if (key === 'evidence') return evidence?.durationMs ?? null;
    return verdict?.durationMs ?? null;
  };

  const canRunStage = (key: StageKey): boolean => {
    if (key === 'exif') return hasImage;
    if (key === 'vision') return hasImage;
    if (key === 'claims') return caption.trim().length > 0;
    if (key === 'evidence') return caption.trim().length > 0;
    return Boolean(exif && (vision || claims || evidence));
  };

  const getStagePrerequisiteHint = (key: StageKey): string | null => {
    if ((key === 'exif' || key === 'vision') && !hasImage) {
      return 'Load an image in Verify first.';
    }
    if ((key === 'claims' || key === 'evidence') && !caption.trim()) {
      return 'Enter a caption in Verify first.';
    }
    if (key === 'verdict' && (!exif || (!vision && !claims && !evidence))) {
      return 'Run at least one upstream stage (Vision, Claims, or Evidence) before synthesizing a verdict.';
    }
    return null;
  };

  const isRunningAny = Object.values(stageStatuses).some((s) => s === 'running');
  const activeStatus = stageStatuses[selectedStage];
  const activeError = stageErrors[selectedStage];
  const prerequisiteHint = getStagePrerequisiteHint(selectedStage);

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-6 py-8">
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E2DC] pb-6 md:flex-row md:items-end">
        <div>
          <h1 className="font-editorial text-3xl font-semibold tracking-tight text-[#171715] md:text-4xl [text-wrap:balance]">
            Interactive Pipeline Lab
          </h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[#5C5A54]">
            Execute and inspect each stage of the multimodal verification pipeline independently
            against the currently loaded case.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onGoToVerify}
            className="cursor-pointer rounded border border-[#D4D0C8] bg-white px-4 py-2 text-xs font-medium text-[#171715] transition-colors hover:bg-[#F2F0EA] whitespace-nowrap"
          >
            Edit Case Input
          </button>
          <button
            type="button"
            onClick={onRunAllStages}
            disabled={!hasImage || !caption.trim() || isRunningAny}
            className="inline-flex cursor-pointer items-center gap-2 rounded bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap"
          >
            {isRunningAny ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            Run Full Pipeline
          </button>
        </div>
      </div>

      {/* Active Case Context Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E5E2DC] bg-white px-4 py-3 text-xs">
        <div className="min-w-0 truncate text-[#4A4842]">
          <span className="font-semibold text-[#171715]">Active case:</span>{' '}
          <span className="font-mono-data">{hasImage ? imageName : 'No image loaded'}</span>
          <span aria-hidden="true" className="mx-2 text-[#C4C0B6]">
            ·
          </span>
          <span>
            {caption.trim() ? `"${caption.trim().slice(0, 96)}${caption.trim().length > 96 ? '…' : ''}"` : 'No caption entered'}
          </span>
        </div>
        {!hasImage && (
          <button
            type="button"
            onClick={onGoToVerify}
            className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
          >
            Load Sample or Upload
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Two-Column Lab Layout */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Stage Selector List */}
        <aside className="flex flex-col divide-y divide-[#E5E2DC] border-y border-[#E5E2DC] lg:col-span-4 lg:self-start">
          {CURRICULUM_MODULES.map((mod) => {
            const st = stageStatuses[mod.stageKey];
            const dur = getStageDuration(mod.stageKey);
            const selected = mod.stageKey === selectedStage;
            return (
              <button
                key={mod.stageKey}
                type="button"
                onClick={() => setSelectedStage(mod.stageKey)}
                className={`flex cursor-pointer flex-col gap-1 px-4 py-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                  selected ? 'bg-white' : 'bg-transparent hover:bg-white/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-mono-data text-xs font-medium ${
                      selected ? 'text-[#1D4ED8]' : 'text-[#6B6860]'
                    }`}
                  >
                    Stage {mod.number}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono-data text-[11px] text-[#6B6860]">
                    {st === 'running' && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1D4ED8]" />}
                    {st === 'complete' && <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" />}
                    {st === 'error' && <AlertCircle className="h-3.5 w-3.5 text-[#B91C1C]" />}
                    {st === 'complete' && dur !== null
                      ? `${dur} ms`
                      : st === 'running'
                        ? 'Running'
                        : st === 'error'
                          ? 'Error'
                          : 'Ready'}
                  </span>
                </div>
                <p className={`text-sm font-semibold ${selected ? 'text-[#171715]' : 'text-[#3F3D38]'}`}>
                  {mod.title}
                </p>
                <p className="text-xs leading-relaxed text-[#6B6860]">{mod.shortTitle}</p>
              </button>
            );
          })}
        </aside>

        {/* Right Stage Inspector Surface */}
        <section className="flex flex-col gap-6 rounded-md border border-[#E5E2DC] bg-white p-6 lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E2DC] pb-5">
            <div>
              <p className="font-mono-data text-xs text-[#6B6860]">
                Stage {activeModule.number} of 05
              </p>
              <h2 className="mt-1 font-editorial text-2xl font-semibold text-[#171715]">
                {activeModule.title}
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#5C5A54]">
                {activeModule.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onRunSingleStage(selectedStage)}
              disabled={!canRunStage(selectedStage) || activeStatus === 'running'}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#171715] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2F2E2A] disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              {activeStatus === 'running' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {activeStatus === 'complete'
                ? 'Re-run Stage'
                : `Run Stage ${activeModule.number}`}
            </button>
          </div>

          {/* Input / Output Contract Summary */}
          <div className="grid grid-cols-1 gap-4 border-b border-[#E5E2DC] pb-5 sm:grid-cols-2">
            <div>
              <h3 className="text-[11px] font-semibold tracking-wide text-[#6B6860]">
                Stage Inputs
              </h3>
              <ul className="mt-1.5 space-y-1 text-xs text-[#3F3D38]">
                {activeModule.inputs.map((inp) => (
                  <li key={inp}>— {inp}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-[11px] font-semibold tracking-wide text-[#6B6860]">
                Expected Outputs
              </h3>
              <ul className="mt-1.5 space-y-1 text-xs text-[#3F3D38]">
                {activeModule.outputs.map((out) => (
                  <li key={out}>— {out}</li>
                ))}
              </ul>
            </div>
          </div>

          {prerequisiteHint && (
            <p className="rounded border border-[#E5E2DC] bg-[#FAFAF8] px-3.5 py-2.5 text-xs text-[#5C5A54]">
              {prerequisiteHint}
            </p>
          )}

          {activeError && (
            <div className="rounded border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C]">
              {activeError}
            </div>
          )}

          {activeStatus === 'running' ? (
            <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#1D4ED8]" />
              <p className="text-sm font-medium text-[#171715]">
                Executing {activeModule.title}...
              </p>
              <p className="text-xs text-[#6B6860]">
                Streaming structured analysis from the verification pipeline.
              </p>
            </div>
          ) : (
            <div>
              {selectedStage === 'exif' &&
                (exif ? (
                  <ExifStagePanel exif={exif} />
                ) : (
                  <EmptyStagePrompt stageTitle={activeModule.title} />
                ))}
              {selectedStage === 'vision' &&
                (vision ? (
                  <VisionStagePanel vision={vision} />
                ) : (
                  <EmptyStagePrompt stageTitle={activeModule.title} />
                ))}
              {selectedStage === 'claims' &&
                (claims ? (
                  <ClaimsStagePanel claims={claims} />
                ) : (
                  <EmptyStagePrompt stageTitle={activeModule.title} />
                ))}
              {selectedStage === 'evidence' &&
                (evidence ? (
                  <EvidenceStagePanel evidence={evidence} caption={caption} />
                ) : (
                  <EmptyStagePrompt stageTitle={activeModule.title} />
                ))}
              {selectedStage === 'verdict' &&
                (verdict ? (
                  <VerdictOverviewPanel
                    verdict={verdict}
                    evidence={evidence}
                    onJumpToStage={(st) => setSelectedStage(st)}
                  />
                ) : (
                  <EmptyStagePrompt stageTitle={activeModule.title} />
                ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

const EmptyStagePrompt: React.FC<{ stageTitle: string }> = ({ stageTitle }) => (
  <div className="flex flex-col items-center justify-center rounded border border-dashed border-[#D4D0C8] bg-[#FAFAF8] px-6 py-12 text-center">
    <p className="text-sm font-medium text-[#171715]">No output recorded yet for {stageTitle}</p>
    <p className="mt-1 text-xs text-[#6B6860]">
      Use the Run button above to execute this stage and inspect its live structured output.
    </p>
  </div>
);
