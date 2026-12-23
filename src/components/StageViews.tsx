import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  ExternalLink,
  HelpCircle,
  Search,
  XCircle,
  Loader2,
} from 'lucide-react';
import { formatBytes } from '../lib/forensics';
import { inspectSourceUrl, type InspectUrlResult } from '../lib/api';
import type {
  ClaimsReport,
  DiscrepancyStatus,
  EvidenceReport,
  ExifReport,
  VerdictReport,
  VerdictType,
  VisionReport,
} from '../types/verification';

export function getVerdictStyle(verdict: VerdictType): {
  label: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
  barClass: string;
  icon: React.ReactNode;
} {
  switch (verdict) {
    case 'TRUE':
      return {
        label: 'TRUE',
        textClass: 'text-[#15803D]',
        bgClass: 'bg-[#F0FDF4]',
        borderClass: 'border-[#BBF7D0]',
        barClass: 'bg-[#15803D]',
        icon: <CheckCircle2 className="h-6 w-6 text-[#15803D]" strokeWidth={1.8} />,
      };
    case 'MISLEADING':
      return {
        label: 'MISLEADING',
        textClass: 'text-[#B45309]',
        bgClass: 'bg-[#FFFBEB]',
        borderClass: 'border-[#FDE68A]',
        barClass: 'bg-[#B45309]',
        icon: <AlertTriangle className="h-6 w-6 text-[#B45309]" strokeWidth={1.8} />,
      };
    case 'FALSE':
      return {
        label: 'FALSE',
        textClass: 'text-[#B91C1C]',
        bgClass: 'bg-[#FEF2F2]',
        borderClass: 'border-[#FECACA]',
        barClass: 'bg-[#B91C1C]',
        icon: <XCircle className="h-6 w-6 text-[#B91C1C]" strokeWidth={1.8} />,
      };
    case 'INSUFFICIENT_EVIDENCE':
    default:
      return {
        label: 'INSUFFICIENT EVIDENCE',
        textClass: 'text-[#475569]',
        bgClass: 'bg-[#F1F5F9]',
        borderClass: 'border-[#CBD5E1]',
        barClass: 'bg-[#475569]',
        icon: <HelpCircle className="h-6 w-6 text-[#475569]" strokeWidth={1.8} />,
      };
  }
}

function getDiscrepancyLabel(status: DiscrepancyStatus | string): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'CONSISTENT':
    case 'SUPPORTED':
      return { label: status === 'SUPPORTED' ? 'Supported' : 'Consistent', className: 'text-[#15803D]' };
    case 'PARTIAL':
      return { label: 'Partial Match', className: 'text-[#B45309]' };
    case 'CONTRADICTED':
      return { label: 'Contradicted', className: 'text-[#B91C1C]' };
    default:
      return { label: 'Unverified', className: 'text-[#5C5A54]' };
  }
}

function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export const VerdictOverviewPanel: React.FC<{
  verdict: VerdictReport;
  evidence: EvidenceReport | null;
  onJumpToStage: (stage: 'exif' | 'vision' | 'claims' | 'evidence') => void;
}> = ({ verdict, evidence, onJumpToStage }) => {
  const style = getVerdictStyle(verdict.verdict);

  return (
    <div className="flex flex-col gap-6">
      {/* Verdict Summary Box */}
      <div className={`rounded-md border p-5 ${style.bgClass} ${style.borderClass}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 shrink-0">{style.icon}</div>
            <div>
              <p className={`text-xs font-semibold tracking-wider ${style.textClass}`}>
                Verdict · {style.label}
              </p>
              <h2 className="mt-1 font-editorial text-2xl font-semibold leading-tight text-[#171715] [text-wrap:balance]">
                {verdict.headline}
              </h2>
            </div>
          </div>

          <div className="text-right shrink-0">
            <p className="text-[11px] font-medium text-[#5C5A54]">Confidence</p>
            <p className="font-mono-data text-2xl font-semibold text-[#171715]">
              {verdict.confidence}%
            </p>
          </div>
        </div>

        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-black/10">
          <div
            className={`h-full transition-transform duration-300 origin-left ${style.barClass}`}
            style={{ transform: `scaleX(${Math.max(0, Math.min(100, verdict.confidence)) / 100})` }}
          />
        </div>

        <p className="mt-4 text-[14.5px] leading-relaxed text-[#292724]">
          {verdict.executiveSummary}
        </p>
      </div>

      {/* Discrepancy Matrix */}
      <div>
        <h3 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
          Cross-Dimension Discrepancy Analysis
        </h3>
        <div className="mt-2.5 divide-y divide-[#E5E2DC] border-y border-[#E5E2DC]">
          {verdict.discrepancies.map((row) => {
            const st = getDiscrepancyLabel(row.status);
            return (
              <div
                key={row.dimension}
                className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-[150px_115px_1fr] sm:items-baseline sm:gap-4"
              >
                <span className="text-sm font-medium text-[#171715]">{row.dimension}</span>
                <span className={`text-xs font-semibold ${st.className}`}>{st.label}</span>
                <p className="text-sm leading-relaxed text-[#4A4842]">{row.finding}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Claim-by-claim table */}
      {verdict.claimVerdicts.length > 0 && (
        <div>
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
              Claim-by-Claim Breakdown
            </h3>
            <button
              type="button"
              onClick={() => onJumpToStage('claims')}
              className="cursor-pointer text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              Inspect Stage 03 Claims
            </button>
          </div>
          <div className="mt-2.5 divide-y divide-[#E5E2DC] border-y border-[#E5E2DC]">
            {verdict.claimVerdicts.map((cv) => {
              const st = getDiscrepancyLabel(cv.status);
              return (
                <div key={cv.claimId + cv.claimText} className="py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-medium text-[#171715]">{cv.claimText}</p>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-[#6B6860] capitalize">
                        {cv.dimension.toLowerCase()}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${st.className}`}>{st.label}</span>
                    </div>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#5C5A54]">{cv.rationale}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Key Evidence & Limitations side-by-side */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div>
          <h3 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
            Key Evidence Supporting Verdict
          </h3>
          <ul className="mt-2.5 space-y-2 text-sm leading-relaxed text-[#2F2D29]">
            {verdict.keyEvidenceBullets.map((item, idx) => (
              <li key={idx} className="flex gap-2">
                <span className="font-mono-data text-xs text-[#6B6860] pt-0.5">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
            Limitations &amp; Uncertainty
          </h3>
          <ul className="mt-2.5 space-y-2 text-sm leading-relaxed text-[#5C5A54]">
            {verdict.limitations.map((item, idx) => (
              <li key={idx} className="flex gap-2">
                <span aria-hidden="true" className="text-[#9E9A90]">
                  —
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Grounded Source Links Summary */}
      {evidence && evidence.sources.length > 0 && (
        <div className="border-t border-[#E5E2DC] pt-4">
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
              Web Sources Cited ({evidence.sources.length})
            </h3>
            <button
              type="button"
              onClick={() => onJumpToStage('evidence')}
              className="cursor-pointer text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              Open Evidence Stage
            </button>
          </div>
          <ul className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {evidence.sources.slice(0, 6).map((source) => {
              const href = safeHref(source.url);
              if (!href) return null;
              return (
                <li key={source.url}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-start justify-between gap-2 rounded border border-[#E5E2DC] bg-[#FAFAF8] px-3 py-2 transition-colors hover:border-[#1D4ED8]/40 hover:bg-white"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[#171715] group-hover:text-[#1D4ED8]">
                        {source.title}
                      </p>
                      <p className="truncate font-mono-data text-[11px] text-[#6B6860]">
                        {source.domain}
                      </p>
                    </div>
                    <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6B6860] group-hover:text-[#1D4ED8]" />
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Recommended Action */}
      <div className="rounded-md border border-[#E5E2DC] bg-[#FAFAF8] px-4 py-3">
        <p className="text-xs font-semibold tracking-wide text-[#5C5A54]">
          Recommended Editorial Action
        </p>
        <p className="mt-1 text-sm text-[#171715]">{verdict.recommendedAction}</p>
      </div>
    </div>
  );
};

export const ExifStagePanel: React.FC<{ exif: ExifReport }> = ({ exif }) => {
  const [showRaw, setShowRaw] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  const rawEntries = Object.entries(exif.rawTags);

  const copyHash = () => {
    navigator.clipboard?.writeText(exif.sha256).then(() => {
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Forensic Flags */}
      <div>
        <h3 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
          Automated Forensics Signals
        </h3>
        <div className="mt-2.5 divide-y divide-[#E5E2DC] border-y border-[#E5E2DC]">
          {exif.flags.map((flag, i) => {
            const color =
              flag.severity === 'critical'
                ? 'text-[#B91C1C]'
                : flag.severity === 'warning'
                  ? 'text-[#B45309]'
                  : 'text-[#15803D]';
            const label =
              flag.severity === 'critical'
                ? 'Alert'
                : flag.severity === 'warning'
                  ? 'Notice'
                  : 'Observed';
            return (
              <div key={i} className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-[88px_1fr] sm:gap-3">
                <span className={`text-xs font-semibold ${color}`}>{label}</span>
                <div>
                  <p className="text-sm font-medium text-[#171715]">{flag.label}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#5C5A54]">{flag.detail}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Key Metadata Definition List */}
      <div className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
        {[
          { label: 'Dimensions', value: `${exif.width} × ${exif.height} px (${exif.aspectRatio})` },
          { label: 'File Size / Type', value: `${formatBytes(exif.fileSizeBytes)} · ${exif.mimeType}` },
          {
            label: 'Camera Body',
            value: [exif.cameraMake, exif.cameraModel].filter(Boolean).join(' ') || 'Not embedded',
          },
          { label: 'Lens', value: exif.lensModel || 'Not embedded' },
          { label: 'Software Header', value: exif.software || 'Not embedded' },
          { label: 'Original Timestamp', value: exif.dateTimeOriginal || 'Not embedded' },
          { label: 'Modify Timestamp', value: exif.modifyDate || 'Not embedded' },
          {
            label: 'Exposure Settings',
            value:
              [
                exif.fNumber,
                exif.exposureTime,
                exif.iso ? `ISO ${exif.iso}` : null,
                exif.focalLength,
              ]
                .filter(Boolean)
                .join(' · ') || 'Not embedded',
          },
        ].map((item) => (
          <div key={item.label} className="border-b border-[#E5E2DC] pb-2">
            <dt className="text-[11px] font-medium text-[#6B6860]">{item.label}</dt>
            <dd className="mt-0.5 font-mono-data text-xs text-[#171715] break-all">
              {item.value}
            </dd>
          </div>
        ))}
      </div>

      {/* GPS Coordinates if present */}
      {exif.gps && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E5E2DC] bg-[#FAFAF8] px-4 py-3">
          <div>
            <p className="text-xs font-medium text-[#5C5A54]">Embedded GPS Coordinates</p>
            <p className="mt-0.5 font-mono-data text-sm text-[#171715]">
              {exif.gps.latitude}, {exif.gps.longitude}
            </p>
          </div>
          <a
            href={`https://www.openstreetmap.org/?mlat=${exif.gps.latitude}&mlon=${exif.gps.longitude}#map=14/${exif.gps.latitude}/${exif.gps.longitude}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:underline"
          >
            View Coordinates on Map
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      {/* ELA Summary Metrics */}
      <div>
        <h3 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
          Error Level Analysis Summary (JPEG Quality {exif.elaMetrics.qualityTested}%)
        </h3>
        <div className="mt-2.5 grid grid-cols-3 gap-4 border-y border-[#E5E2DC] py-3">
          <div>
            <p className="text-[11px] text-[#6B6860]">Mean Pixel Error</p>
            <p className="mt-0.5 font-mono-data text-lg font-semibold text-[#171715]">
              {exif.elaMetrics.meanError}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#6B6860]">Max Pixel Error</p>
            <p className="mt-0.5 font-mono-data text-lg font-semibold text-[#171715]">
              {exif.elaMetrics.maxError}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#6B6860]">High-Delta Area</p>
            <p className="mt-0.5 font-mono-data text-lg font-semibold text-[#171715]">
              {exif.elaMetrics.hotRegionPercent}%
            </p>
          </div>
        </div>
        <p className="mt-2.5 text-xs leading-relaxed text-[#5C5A54]">{exif.elaMetrics.summary}</p>
      </div>

      {/* SHA-256 Hash */}
      <div className="flex items-center justify-between gap-3 border-t border-[#E5E2DC] pt-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-[#6B6860]">SHA-256 Content Fingerprint</p>
          <p className="mt-0.5 truncate font-mono-data text-xs text-[#171715]">{exif.sha256}</p>
        </div>
        <button
          type="button"
          onClick={copyHash}
          className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#E5E2DC] bg-white px-2.5 py-1.5 text-xs font-medium text-[#171715] hover:bg-[#F2F0EA] shrink-0"
        >
          {copiedHash ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Copy className="h-3.5 w-3.5" />}
          {copiedHash ? 'Copied' : 'Copy'}
        </button>
      </div>

      {/* Expandable raw EXIF tags */}
      {rawEntries.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowRaw((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:underline"
          >
            {showRaw ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {showRaw ? 'Hide' : 'Show'} Raw Metadata Dictionary ({rawEntries.length} tags)
          </button>
          {showRaw && (
            <div className="mt-3 max-h-60 overflow-auto rounded-md border border-[#E5E2DC] bg-[#FAFAF8] p-3">
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-[#E5E2DC]">
                  {rawEntries.map(([k, v]) => (
                    <tr key={k}>
                      <td className="py-1.5 pr-4 font-mono-data text-[#5C5A54] align-top">{k}</td>
                      <td className="py-1.5 font-mono-data text-[#171715] break-all">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const VisionStagePanel: React.FC<{ vision: VisionReport }> = ({ vision }) => {
  const assessmentLabel =
    vision.authenticityAssessment === 'LIKELY_AUTHENTIC'
      ? { text: 'Likely Authentic Scene', className: 'text-[#15803D]' }
      : vision.authenticityAssessment === 'SUSPICIOUS_EDITING'
        ? { text: 'Suspicious Editing Signs', className: 'text-[#B45309]' }
        : vision.authenticityAssessment === 'LIKELY_COMPOSITE_OR_SYNTHETIC'
          ? { text: 'Likely Composite or Synthetic', className: 'text-[#B91C1C]' }
          : { text: 'Visual Authenticity Unclear', className: 'text-[#475569]' };

  return (
    <div className="flex flex-col gap-5">
      <div className="border-b border-[#E5E2DC] pb-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
            Visual Assessment
          </h3>
          <span className={`text-xs font-semibold ${assessmentLabel.className}`}>
            {assessmentLabel.text}
          </span>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-[#171715]">{vision.sceneSummary}</p>
      </div>

      <div className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
        <div className="border-b border-[#E5E2DC] pb-2">
          <p className="text-[11px] font-medium text-[#6B6860]">Estimated Setting</p>
          <p className="mt-0.5 text-sm text-[#171715]">{vision.estimatedSetting}</p>
        </div>
        <div className="border-b border-[#E5E2DC] pb-2">
          <p className="text-[11px] font-medium text-[#6B6860]">Time / Era Cues</p>
          <p className="mt-0.5 text-sm text-[#171715]">{vision.estimatedTimeCues}</p>
        </div>
        <div className="border-b border-[#E5E2DC] pb-2 sm:col-span-2">
          <p className="text-[11px] font-medium text-[#6B6860]">Weather &amp; Lighting</p>
          <p className="mt-0.5 text-sm text-[#171715]">{vision.weatherAndLighting}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold tracking-wide text-[#5C5A54]">Location Cues</p>
          <p className="mt-1.5 text-sm leading-relaxed text-[#2F2D29]">
            {vision.estimatedLocationCues.length > 0
              ? vision.estimatedLocationCues.join(' · ')
              : 'No decisive geographic markers identified.'}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold tracking-wide text-[#5C5A54]">Detected Text (OCR)</p>
          <p className="mt-1.5 font-mono-data text-xs leading-relaxed text-[#2F2D29]">
            {vision.ocrText.length > 0 ? vision.ocrText.join(' · ') : 'No legible text detected.'}
          </p>
        </div>
        <div className="sm:col-span-2">
          <p className="text-xs font-semibold tracking-wide text-[#5C5A54]">Detected Elements</p>
          <p className="mt-1.5 text-sm leading-relaxed text-[#2F2D29]">
            {vision.detectedObjects.join(' · ')}
          </p>
        </div>
      </div>

      {/* Manipulation Signals */}
      <div>
        <h3 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
          Manipulation &amp; Integrity Observations
        </h3>
        {vision.manipulationSignals.length === 0 ? (
          <p className="mt-2 text-sm text-[#5C5A54]">
            No visual manipulation anomalies flagged during computer vision inspection.
          </p>
        ) : (
          <div className="mt-2 divide-y divide-[#E5E2DC] border-y border-[#E5E2DC]">
            {vision.manipulationSignals.map((sig, i) => {
              const sevColor =
                sig.severity === 'high'
                  ? 'text-[#B91C1C]'
                  : sig.severity === 'medium'
                    ? 'text-[#B45309]'
                    : 'text-[#5C5A54]';
              return (
                <div
                  key={i}
                  className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-[80px_1fr] sm:gap-3"
                >
                  <span className={`text-xs font-semibold capitalize ${sevColor}`}>
                    {sig.severity} risk
                  </span>
                  <div>
                    <p className="text-sm font-medium text-[#171715]">{sig.signal}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#5C5A54]">
                      {sig.observation}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export const ClaimsStagePanel: React.FC<{ claims: ClaimsReport }> = ({ claims }) => (
  <div className="flex flex-col gap-5">
    <div className="border-b border-[#E5E2DC] pb-4">
      <h3 className="text-xs font-semibold tracking-wide text-[#5C5A54]">Caption Summary</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-[#171715]">{claims.captionSummary}</p>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#6B6860]">
        <span>Claimed date: {claims.claimedDate || 'Unspecified'}</span>
        <span aria-hidden="true">·</span>
        <span>Claimed location: {claims.claimedLocation || 'Unspecified'}</span>
      </div>
    </div>

    <div>
      <h3 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
        Extracted Atomic Claims ({claims.extractedClaims.length})
      </h3>
      <div className="mt-2 divide-y divide-[#E5E2DC] border-y border-[#E5E2DC]">
        {claims.extractedClaims.map((claim) => (
          <div key={claim.id} className="py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-[#5C5A54]">
                <span className="font-mono-data font-medium text-[#171715]">{claim.id}</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{claim.dimension.toLowerCase()}</span>
                <span aria-hidden="true">·</span>
                <span>Checkability: {claim.checkability.toLowerCase()}</span>
              </div>
            </div>
            <p className="mt-1 text-sm font-medium text-[#171715]">{claim.text}</p>
            <p className="mt-1 font-mono-data text-[11px] text-[#6B6860]">
              Query: {claim.searchQuery}
            </p>
          </div>
        ))}
      </div>
    </div>

    {(claims.rhetoricalFlags.length > 0 || claims.missingContextWarnings.length > 0) && (
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {claims.rhetoricalFlags.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
              Framing &amp; Language Signals
            </h4>
            <ul className="mt-2 space-y-1.5 text-sm text-[#4A4842]">
              {claims.rhetoricalFlags.map((flag, i) => (
                <li key={i}>— {flag}</li>
              ))}
            </ul>
          </div>
        )}
        {claims.missingContextWarnings.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
              Missing Context Warnings
            </h4>
            <ul className="mt-2 space-y-1.5 text-sm text-[#4A4842]">
              {claims.missingContextWarnings.map((warn, i) => (
                <li key={i}>— {warn}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    )}
  </div>
);

export const EvidenceStagePanel: React.FC<{
  evidence: EvidenceReport;
  caption: string;
}> = ({ evidence, caption }) => {
  const [urlInput, setUrlInput] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [inspectResult, setInspectResult] = useState<InspectUrlResult | null>(null);

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setInspecting(true);
    setInspectError(null);
    setInspectResult(null);
    try {
      const result = await inspectSourceUrl({ url: urlInput.trim(), caption });
      setInspectResult(result);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Unable to inspect URL.');
    } finally {
      setInspecting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-[#E5E2DC] pb-4">
        <h3 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
          Web Evidence Synthesis
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-[#171715] whitespace-pre-line">
          {evidence.synthesis}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div>
          <h4 className="text-xs font-semibold tracking-wide text-[#15803D]">
            Corroborating Findings
          </h4>
          {evidence.corroboratingPoints.length === 0 ? (
            <p className="mt-2 text-xs text-[#6B6860]">No strong corroborating points found.</p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm leading-relaxed text-[#2F2D29]">
              {evidence.corroboratingPoints.map((pt, i) => (
                <li key={i}>— {pt}</li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h4 className="text-xs font-semibold tracking-wide text-[#B91C1C]">
            Contradicting Findings
          </h4>
          {evidence.contradictingPoints.length === 0 ? (
            <p className="mt-2 text-xs text-[#6B6860]">No direct contradicting points found.</p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm leading-relaxed text-[#2F2D29]">
              {evidence.contradictingPoints.map((pt, i) => (
                <li key={i}>— {pt}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Citations */}
      <div>
        <h4 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
          Retrieved Source Citations ({evidence.sources.length})
        </h4>
        {evidence.sources.length === 0 ? (
          <p className="mt-2 text-xs text-[#6B6860]">
            No external citation URLs were returned for this query set.
          </p>
        ) : (
          <div className="mt-2 divide-y divide-[#E5E2DC] border-y border-[#E5E2DC]">
            {evidence.sources.map((src) => {
              const href = safeHref(src.url);
              if (!href) return null;
              return (
                <a
                  key={src.url}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between gap-4 py-2.5 transition-colors hover:bg-[#FAFAF8]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#171715] group-hover:text-[#1D4ED8]">
                      {src.title}
                    </p>
                    <p className="truncate font-mono-data text-[11px] text-[#6B6860]">
                      {src.domain}
                    </p>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-[#6B6860] group-hover:text-[#1D4ED8]" />
                </a>
              );
            })}
          </div>
        )}
      </div>

      {/* Manual URL Context Inspector */}
      <div className="rounded-md border border-[#E5E2DC] bg-[#FAFAF8] p-4">
        <h4 className="text-xs font-semibold tracking-wide text-[#171715]">
          Inspect a Specific Source URL
        </h4>
        <p className="mt-1 text-xs text-[#5C5A54]">
          Cross-check an external article directly against the current caption using live URL context retrieval.
        </p>
        <form onSubmit={handleInspect} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://example.org/news-report"
            required
            className="flex-1 rounded border border-[#D4D0C8] bg-white px-3 py-2 text-sm text-[#171715] placeholder:text-[#8C887E] focus:border-[#1D4ED8] focus:outline-none"
          />
          <button
            type="submit"
            disabled={inspecting || !urlInput.trim()}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded bg-[#171715] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2E2D2A] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {inspecting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Search className="h-3.5 w-3.5" />
            )}
            {inspecting ? 'Checking...' : 'Check URL'}
          </button>
        </form>
        {inspectError && <p className="mt-2 text-xs text-[#B91C1C]">{inspectError}</p>}
        {inspectResult && (
          <div className="mt-3 border-t border-[#E5E2DC] pt-3">
            <div className="flex items-center justify-between gap-2 text-xs text-[#6B6860]">
              <span className="font-mono-data">{inspectResult.domain}</span>
              <span className="font-mono-data">{inspectResult.durationMs} ms</span>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-[#171715]">
              {inspectResult.analysis}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export const RawJsonPanel: React.FC<{ data: unknown }> = ({ data }) => {
  const [copied, setCopied] = useState(false);
  const formatted = JSON.stringify(data, null, 2);

  const handleCopy = () => {
    navigator.clipboard?.writeText(formatted).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-[#5C5A54]">
          Structured Pipeline Dossier (JSON)
        </p>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#E5E2DC] bg-white px-2.5 py-1 text-xs font-medium text-[#171715] hover:bg-[#F2F0EA]"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy JSON'}
        </button>
      </div>
      <pre className="max-h-[480px] overflow-auto rounded-md border border-[#E5E2DC] bg-[#1C1B18] p-4 font-mono-data text-xs leading-relaxed text-[#E8E6E0]">
        {formatted}
      </pre>
    </div>
  );
};
