import React from 'react';
import { ArrowRight } from 'lucide-react';
import { CURRICULUM_MODULES } from '../lib/samples';
import type { StageKey } from '../types/verification';

interface CurriculumViewProps {
  onOpenStageInLab: (stage: StageKey) => void;
  onStartVerify: () => void;
}

export const CurriculumView: React.FC<CurriculumViewProps> = ({
  onOpenStageInLab,
  onStartVerify,
}) => (
  <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-10 px-6 py-8">
    {/* Editorial Header */}
    <div className="border-b border-[#E5E2DC] pb-8">
      <p className="text-xs font-medium tracking-wide text-[#5C5A54]">
        Course Architecture · 5 Sequential Modules
      </p>
      <h1 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-[#171715] md:text-5xl [text-wrap:balance]">
        Fact-Check Multimodal AI Curriculum
      </h1>
      <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-[#4A4842]">
        This application follows a five-stage verification curriculum addressing image-based
        misinformation—combining metadata forensics, computer vision, claim decomposition,
        grounded web retrieval, and explainable verdict synthesis.
      </p>

      {/* Pipeline Overview Ribbon */}
      <div className="mt-8 grid grid-cols-2 gap-3 border-t border-[#E5E2DC] pt-6 sm:grid-cols-5">
        {CURRICULUM_MODULES.map((mod) => (
          <button
            key={mod.number}
            type="button"
            onClick={() => onOpenStageInLab(mod.stageKey)}
            className="group cursor-pointer text-left transition-colors"
          >
            <p className="font-mono-data text-xs text-[#6B6860] group-hover:text-[#1D4ED8]">
              {mod.number}
            </p>
            <p className="mt-1 text-sm font-semibold text-[#171715] group-hover:text-[#1D4ED8]">
              {mod.shortTitle}
            </p>
            <p className="mt-0.5 text-[11px] text-[#6B6860]">Open stage</p>
          </button>
        ))}
      </div>
    </div>

    {/* Module Breakdown Sections */}
    <div className="divide-y divide-[#E5E2DC]">
      {CURRICULUM_MODULES.map((mod) => (
        <article
          key={mod.number}
          className="grid grid-cols-1 gap-6 py-9 lg:grid-cols-12"
        >
          <div className="lg:col-span-4">
            <p className="font-mono-data text-xs text-[#6B6860]">Module {mod.number}</p>
            <h2 className="mt-1 font-editorial text-2xl font-semibold leading-snug text-[#171715]">
              {mod.title}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#5C5A54]">{mod.objective}</p>
            <button
              type="button"
              onClick={() => onOpenStageInLab(mod.stageKey)}
              className="mt-5 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline"
            >
              Inspect Stage {mod.number} in Pipeline Lab
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:col-span-8">
            <div className="rounded-md border border-[#E5E2DC] bg-white p-5">
              <h3 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
                Inputs &amp; Outputs
              </h3>
              <p className="mt-3 text-[11px] font-semibold text-[#171715]">Inputs</p>
              <ul className="mt-1 space-y-1 text-xs leading-relaxed text-[#4A4842]">
                {mod.inputs.map((item) => (
                  <li key={item}>— {item}</li>
                ))}
              </ul>
              <p className="mt-4 text-[11px] font-semibold text-[#171715]">Outputs</p>
              <ul className="mt-1 space-y-1 text-xs leading-relaxed text-[#4A4842]">
                {mod.outputs.map((item) => (
                  <li key={item}>— {item}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-md border border-[#E5E2DC] bg-white p-5">
              <h3 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
                Implementation Methodology
              </h3>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#2F2D29]">
                {mod.methodology.map((step, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="font-mono-data text-[#6B6860]">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="sm:col-span-2 rounded-md border border-[#E5E2DC] bg-[#FAFAF8] px-5 py-4">
              <h3 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
                Known Failure Modes &amp; Editorial Safeguards
              </h3>
              <ul className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1.5 text-xs leading-relaxed text-[#5C5A54] md:grid-cols-2">
                {mod.failureModes.map((fm, i) => (
                  <li key={i}>— {fm}</li>
                ))}
              </ul>
            </div>
          </div>
        </article>
      ))}
    </div>

    {/* Verdict Taxonomy Reference */}
    <section className="rounded-md border border-[#E5E2DC] bg-white p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#E5E2DC] pb-4">
        <h2 className="font-editorial text-2xl font-semibold text-[#171715]">
          Standard Verdict Taxonomy
        </h2>
        <button
          type="button"
          onClick={onStartVerify}
          className="cursor-pointer rounded bg-[#171715] px-4 py-2 text-xs font-medium text-white hover:bg-[#2F2E2A]"
        >
          Open Verification Workbench
        </button>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: 'TRUE',
            color: 'text-[#15803D]',
            desc: 'Visual content, metadata, and independent web evidence consistently support the caption claims.',
          },
          {
            label: 'MISLEADING',
            color: 'text-[#B45309]',
            desc: 'Real photo or partial fact framed with inaccurate dates, locations, or missing critical context.',
          },
          {
            label: 'FALSE',
            color: 'text-[#B91C1C]',
            desc: 'Central assertion is refuted by clear visual contradiction, digital manipulation, or authoritative sources.',
          },
          {
            label: 'INSUFFICIENT EVIDENCE',
            color: 'text-[#475569]',
            desc: 'Neither the visual evidence nor open web sources can substantiate or refute the stated claim.',
          },
        ].map((v) => (
          <div key={v.label}>
            <p className={`text-xs font-semibold tracking-wider ${v.color}`}>{v.label}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4A4842]">{v.desc}</p>
          </div>
        ))}
      </div>
    </section>
  </div>
);
