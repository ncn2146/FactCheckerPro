/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Play,
  Download,
  Printer,
  Bookmark,
  BookmarkCheck,
  RotateCcw,
} from 'lucide-react';
import { ImageForensicsViewer } from './components/ImageForensicsViewer';
import {
  ClaimsStagePanel,
  EvidenceStagePanel,
  ExifStagePanel,
  RawJsonPanel,
  VerdictOverviewPanel,
  VisionStagePanel,
} from './components/StageViews';
import { PipelineLabView } from './components/PipelineLabView';
import { ArchiveView } from './components/ArchiveView';
import { CurriculumView } from './components/CurriculumView';
import {
  runClaimsStage,
  runEvidenceStage,
  runVerdictStage,
  runVisionStage,
} from './lib/api';
import { blobToBase64, createThumbnailDataUrl, runExifForensics } from './lib/forensics';
import { SAMPLE_CASES } from './lib/samples';
import {
  clearArchive,
  deleteCaseFromArchive,
  loadArchive,
  saveCaseToArchive,
  triggerFileDownload,
} from './lib/storage';
import type {
  ClaimsReport,
  EvidenceReport,
  ExifReport,
  NavSection,
  SampleCase,
  StageKey,
  StageStatus,
  VerdictReport,
  VerificationCase,
  VisionReport,
} from './types/verification';

type ResultTab = 'overview' | StageKey | 'json';

const INITIAL_STATUSES: Record<StageKey, StageStatus> = {
  exif: 'idle',
  vision: 'idle',
  claims: 'idle',
  evidence: 'idle',
  verdict: 'idle',
};

const STAGE_META: Array<{ key: StageKey; num: string; label: string }> = [
  { key: 'exif', num: '01', label: 'EXIF & ELA' },
  { key: 'vision', num: '02', label: 'Vision' },
  { key: 'claims', num: '03', label: 'Claims' },
  { key: 'evidence', num: '04', label: 'Evidence' },
  { key: 'verdict', num: '05', label: 'Verdict' },
];

export default function App() {
  const [navSection, setNavSection] = useState<NavSection>('verify');
  const [labFocusStage, setLabFocusStage] = useState<StageKey>('exif');

  // Case input state
  const [activeCaseId, setActiveCaseId] = useState<string>(() => `case-${Date.now()}`);
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [imageName, setImageName] = useState<string>('');
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState<string>('');
  const [claimedDate, setClaimedDate] = useState<string>('');
  const [claimedLocation, setClaimedLocation] = useState<string>('');
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);

  // Pipeline state
  const [stageStatuses, setStageStatuses] = useState<Record<StageKey, StageStatus>>(INITIAL_STATUSES);
  const [stageErrors, setStageErrors] = useState<Partial<Record<StageKey, string>>>({});
  const [exifReport, setExifReport] = useState<ExifReport | null>(null);
  const [visionReport, setVisionReport] = useState<VisionReport | null>(null);
  const [claimsReport, setClaimsReport] = useState<ClaimsReport | null>(null);
  const [evidenceReport, setEvidenceReport] = useState<EvidenceReport | null>(null);
  const [verdictReport, setVerdictReport] = useState<VerdictReport | null>(null);

  const [resultTab, setResultTab] = useState<ResultTab>('exif');
  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);

  // Archive state (persisted in localStorage)
  const [archive, setArchive] = useState<VerificationCase[]>(() => loadArchive());

  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const resetDownstreamReports = useCallback(() => {
    setVisionReport(null);
    setClaimsReport(null);
    setEvidenceReport(null);
    setVerdictReport(null);
    setSavedFlag(false);
    setGlobalError(null);
    setStageErrors({});
    setStageStatuses((prev) => ({
      exif: prev.exif === 'complete' ? 'complete' : 'idle',
      vision: 'idle',
      claims: 'idle',
      evidence: 'idle',
      verdict: 'idle',
    }));
  }, []);

  const handleResetCase = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setActiveCaseId(`case-${Date.now()}`);
    setImageBlob(null);
    setImageName('');
    setImagePreviewUrl(null);
    setCaption('');
    setClaimedDate('');
    setClaimedLocation('');
    setActiveSampleId(null);
    setExifReport(null);
    setVisionReport(null);
    setClaimsReport(null);
    setEvidenceReport(null);
    setVerdictReport(null);
    setStageStatuses(INITIAL_STATUSES);
    setStageErrors({});
    setGlobalError(null);
    setSavedFlag(false);
    setResultTab('exif');
    setNavSection('verify');
  }, []);

  const runStage1ForBlob = useCallback(
    async (blob: Blob, name: string, previewUrl: string, dateClaim: string) => {
      setStageStatuses((prev) => ({ ...prev, exif: 'running' }));
      setStageErrors((prev) => ({ ...prev, exif: undefined }));
      try {
        const report = await runExifForensics(blob, name, previewUrl, dateClaim);
        setExifReport(report);
        setStageStatuses((prev) => ({ ...prev, exif: 'complete' }));
        return report;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to parse image metadata.';
        setStageErrors((prev) => ({ ...prev, exif: msg }));
        setStageStatuses((prev) => ({ ...prev, exif: 'error' }));
        throw err;
      }
    },
    []
  );

  const handleFileSelect = useCallback(
    async (file: File) => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;
      setActiveCaseId(`case-${Date.now()}`);
      setImageBlob(file);
      setImageName(file.name);
      setImagePreviewUrl(url);
      setActiveSampleId(null);
      resetDownstreamReports();
      setResultTab('exif');
      await runStage1ForBlob(file, file.name, url, claimedDate).catch(() => undefined);
    },
    [claimedDate, resetDownstreamReports, runStage1ForBlob]
  );

  const handleLoadSample = useCallback(
    async (sample: SampleCase) => {
      setGlobalError(null);
      try {
        const resp = await fetch(sample.imagePath);
        if (!resp.ok) {
          throw new Error('Could not load sample image asset.');
        }
        const blob = await resp.blob();
        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
          objectUrlRef.current = null;
        }
        setActiveCaseId(`case-${Date.now()}`);
        setImageBlob(blob);
        setImageName(sample.imageName);
        setImagePreviewUrl(sample.imagePath);
        setCaption(sample.caption);
        setClaimedDate(sample.claimedDate);
        setClaimedLocation(sample.claimedLocation);
        setActiveSampleId(sample.id);
        setVisionReport(null);
        setClaimsReport(null);
        setEvidenceReport(null);
        setVerdictReport(null);
        setSavedFlag(false);
        setStageErrors({});
        setStageStatuses(INITIAL_STATUSES);
        setResultTab('exif');
        await runStage1ForBlob(blob, sample.imageName, sample.imagePath, sample.claimedDate);
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : 'Unable to load sample case.');
      }
    },
    [runStage1ForBlob]
  );

  // Load first sample case on initial mount so desktop workbench opens richly populated and ready
  useEffect(() => {
    void handleLoadSample(SAMPLE_CASES[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistCase = useCallback(
    async (
      override: Partial<{
        exif: ExifReport;
        vision: VisionReport | null;
        claims: ClaimsReport | null;
        evidence: EvidenceReport | null;
        verdict: VerdictReport | null;
      }>
    ) => {
      const exif = override.exif ?? exifReport;
      if (!exif) return;
      const thumb = imagePreviewUrl ? await createThumbnailDataUrl(imagePreviewUrl, 320) : '';
      const entry: VerificationCase = {
        id: activeCaseId,
        createdAt: new Date().toISOString(),
        imageName,
        imagePreviewUrl: thumb,
        caption: caption.trim(),
        claimedDateInput: claimedDate.trim(),
        claimedLocationInput: claimedLocation.trim(),
        exif,
        vision: override.vision !== undefined ? override.vision : visionReport,
        claims: override.claims !== undefined ? override.claims : claimsReport,
        evidence: override.evidence !== undefined ? override.evidence : evidenceReport,
        verdict: override.verdict !== undefined ? override.verdict : verdictReport,
        isSample: Boolean(activeSampleId),
      };
      const updated = saveCaseToArchive(entry);
      setArchive(updated);
      setSavedFlag(true);
    },
    [
      activeCaseId,
      activeSampleId,
      caption,
      claimedDate,
      claimedLocation,
      claimsReport,
      evidenceReport,
      exifReport,
      imageName,
      imagePreviewUrl,
      verdictReport,
      visionReport,
    ]
  );

  const executeSingleStage = useCallback(
    async (stage: StageKey) => {
      setGlobalError(null);
      setStageErrors((prev) => ({ ...prev, [stage]: undefined }));

      if (stage === 'exif') {
        if (!imageBlob || !imagePreviewUrl) {
          setGlobalError('Upload an image or select a sample case before running Stage 01.');
          return;
        }
        await runStage1ForBlob(imageBlob, imageName, imagePreviewUrl, claimedDate).catch(
          (err) => setGlobalError(err instanceof Error ? err.message : 'Stage 01 failed.')
        );
        return;
      }

      if (stage === 'vision') {
        if (!imageBlob) {
          setGlobalError('Upload an image or select a sample case first.');
          return;
        }
        setStageStatuses((prev) => ({ ...prev, vision: 'running' }));
        try {
          const base64 = await blobToBase64(imageBlob);
          const result = await runVisionStage({
            imageBase64: base64,
            mimeType: imageBlob.type || 'image/jpeg',
            caption: caption.trim(),
          });
          setVisionReport(result);
          setStageStatuses((prev) => ({ ...prev, vision: 'complete' }));
          setSavedFlag(false);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Stage 02 failed.';
          setStageErrors((prev) => ({ ...prev, vision: msg }));
          setStageStatuses((prev) => ({ ...prev, vision: 'error' }));
        }
        return;
      }

      if (stage === 'claims') {
        if (!caption.trim()) {
          setGlobalError('Enter a caption before running claim extraction.');
          return;
        }
        setStageStatuses((prev) => ({ ...prev, claims: 'running' }));
        try {
          const result = await runClaimsStage({
            caption: caption.trim(),
            claimedDate: claimedDate.trim(),
            claimedLocation: claimedLocation.trim(),
            visionSummary: visionReport,
          });
          setClaimsReport(result);
          setStageStatuses((prev) => ({ ...prev, claims: 'complete' }));
          setSavedFlag(false);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Stage 03 failed.';
          setStageErrors((prev) => ({ ...prev, claims: msg }));
          setStageStatuses((prev) => ({ ...prev, claims: 'error' }));
        }
        return;
      }

      if (stage === 'evidence') {
        if (!caption.trim()) {
          setGlobalError('Enter a caption before running evidence retrieval.');
          return;
        }
        setStageStatuses((prev) => ({ ...prev, evidence: 'running' }));
        try {
          const result = await runEvidenceStage({
            caption: caption.trim(),
            claims: claimsReport?.extractedClaims ?? [],
            visionSummary: visionReport,
          });
          setEvidenceReport(result);
          setStageStatuses((prev) => ({ ...prev, evidence: 'complete' }));
          setSavedFlag(false);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Stage 04 failed.';
          setStageErrors((prev) => ({ ...prev, evidence: msg }));
          setStageStatuses((prev) => ({ ...prev, evidence: 'error' }));
        }
        return;
      }

      if (stage === 'verdict') {
        if (!exifReport) {
          setGlobalError('Run Stage 01 (EXIF & ELA) first.');
          return;
        }
        setStageStatuses((prev) => ({ ...prev, verdict: 'running' }));
        try {
          const { rawTags: _raw, ...exifSummary } = exifReport;
          const result = await runVerdictStage({
            caption: caption.trim(),
            exifSummary,
            vision: visionReport,
            claims: claimsReport,
            evidence: evidenceReport,
          });
          setVerdictReport(result);
          setStageStatuses((prev) => ({ ...prev, verdict: 'complete' }));
          setResultTab('overview');
          await persistCase({ verdict: result });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Stage 05 failed.';
          setStageErrors((prev) => ({ ...prev, verdict: msg }));
          setStageStatuses((prev) => ({ ...prev, verdict: 'error' }));
        }
      }
    },
    [
      caption,
      claimedDate,
      claimedLocation,
      claimsReport,
      evidenceReport,
      exifReport,
      imageBlob,
      imageName,
      imagePreviewUrl,
      persistCase,
      runStage1ForBlob,
      visionReport,
    ]
  );

  const handleRunFullPipeline = useCallback(async () => {
    if (!imageBlob || !imagePreviewUrl) {
      setGlobalError('Please upload an image or select a sample case first.');
      return;
    }
    if (!caption.trim()) {
      setGlobalError('Please enter the caption or claim associated with this image.');
      return;
    }

    setIsPipelineRunning(true);
    setGlobalError(null);
    setSavedFlag(false);
    setStageErrors({});
    setVisionReport(null);
    setClaimsReport(null);
    setEvidenceReport(null);
    setVerdictReport(null);

    const newCaseId = `case-${Date.now()}`;
    setActiveCaseId(newCaseId);

    try {
      // Stage 01: EXIF & ELA Forensics
      setResultTab('exif');
      const exif = await runStage1ForBlob(imageBlob, imageName, imagePreviewUrl, claimedDate);

      // Stage 02: Vision Analysis
      setStageStatuses((prev) => ({ ...prev, vision: 'running' }));
      setResultTab('vision');
      const base64 = await blobToBase64(imageBlob);
      const vision = await runVisionStage({
        imageBase64: base64,
        mimeType: imageBlob.type || 'image/jpeg',
        caption: caption.trim(),
      });
      setVisionReport(vision);
      setStageStatuses((prev) => ({ ...prev, vision: 'complete' }));

      // Stage 03: Claim Extraction
      setStageStatuses((prev) => ({ ...prev, claims: 'running' }));
      setResultTab('claims');
      const claims = await runClaimsStage({
        caption: caption.trim(),
        claimedDate: claimedDate.trim(),
        claimedLocation: claimedLocation.trim(),
        visionSummary: vision,
      });
      setClaimsReport(claims);
      setStageStatuses((prev) => ({ ...prev, claims: 'complete' }));

      // Stage 04: Grounded Web Evidence Retrieval
      setStageStatuses((prev) => ({ ...prev, evidence: 'running' }));
      setResultTab('evidence');
      const evidence = await runEvidenceStage({
        caption: caption.trim(),
        claims: claims.extractedClaims,
        visionSummary: vision,
      });
      setEvidenceReport(evidence);
      setStageStatuses((prev) => ({ ...prev, evidence: 'complete' }));

      // Stage 05: Verdict Synthesis
      setStageStatuses((prev) => ({ ...prev, verdict: 'running' }));
      const { rawTags: _raw, ...exifSummary } = exif;
      const verdict = await runVerdictStage({
        caption: caption.trim(),
        exifSummary,
        vision,
        claims,
        evidence,
      });
      setVerdictReport(verdict);
      setStageStatuses((prev) => ({ ...prev, verdict: 'complete' }));
      setResultTab('overview');

      // Save automatically to localStorage archive
      const thumb = await createThumbnailDataUrl(imagePreviewUrl, 320);
      const completedCase: VerificationCase = {
        id: newCaseId,
        createdAt: new Date().toISOString(),
        imageName,
        imagePreviewUrl: thumb,
        caption: caption.trim(),
        claimedDateInput: claimedDate.trim(),
        claimedLocationInput: claimedLocation.trim(),
        exif,
        vision,
        claims,
        evidence,
        verdict,
        isSample: Boolean(activeSampleId),
      };
      setArchive(saveCaseToArchive(completedCase));
      setSavedFlag(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification pipeline encountered an error.';
      setGlobalError(msg);
      setStageStatuses((prev) => {
        const next = { ...prev };
        for (const k of Object.keys(next) as StageKey[]) {
          if (next[k] === 'running') next[k] = 'error';
        }
        return next;
      });
    } finally {
      setIsPipelineRunning(false);
    }
  }, [
    activeSampleId,
    caption,
    claimedDate,
    claimedLocation,
    imageBlob,
    imageName,
    imagePreviewUrl,
    runStage1ForBlob,
  ]);

  const handleOpenArchivedCase = (item: VerificationCase) => {
    setActiveCaseId(item.id);
    setImageBlob(null);
    setImageName(item.imageName);
    setImagePreviewUrl(item.imagePreviewUrl || null);
    setCaption(item.caption);
    setClaimedDate(item.claimedDateInput);
    setClaimedLocation(item.claimedLocationInput);
    setActiveSampleId(null);
    setExifReport(item.exif);
    setVisionReport(item.vision);
    setClaimsReport(item.claims);
    setEvidenceReport(item.evidence);
    setVerdictReport(item.verdict);
    setStageErrors({});
    setGlobalError(null);
    setSavedFlag(true);
    setStageStatuses({
      exif: item.exif ? 'complete' : 'idle',
      vision: item.vision ? 'complete' : 'idle',
      claims: item.claims ? 'complete' : 'idle',
      evidence: item.evidence ? 'complete' : 'idle',
      verdict: item.verdict ? 'complete' : 'idle',
    });
    setResultTab(item.verdict ? 'overview' : 'exif');
    setNavSection('verify');
  };

  const handleExportDossierJson = () => {
    if (!exifReport) return;
    const payload = {
      id: activeCaseId,
      exportedAt: new Date().toISOString(),
      imageName,
      caption,
      claimedDate,
      claimedLocation,
      exif: exifReport,
      vision: visionReport,
      claims: claimsReport,
      evidence: evidenceReport,
      verdict: verdictReport,
    };
    triggerFileDownload(
      JSON.stringify(payload, null, 2),
      `proofline-dossier-${activeCaseId}.json`,
      'application/json'
    );
  };

  const fullDossierObject = {
    id: activeCaseId,
    imageName,
    caption,
    claimedDate: claimedDate || null,
    claimedLocation: claimedLocation || null,
    exif: exifReport,
    vision: visionReport,
    claims: claimsReport,
    evidence: evidenceReport,
    verdict: verdictReport,
  };

  const anyCompletedStage = Boolean(
    exifReport || visionReport || claimsReport || evidenceReport || verdictReport
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2] text-[#171715]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#E5E2DC] bg-[#F7F6F2]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-8 px-6">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setNavSection('verify')}
            className="cursor-pointer font-editorial text-xl font-semibold tracking-tight text-[#171715] whitespace-nowrap shrink-0"
          >
            Proofline
          </button>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav className="hidden items-center gap-7 md:flex" aria-label="Primary navigation">
            {(
              [
                { key: 'verify', label: 'Verify' },
                { key: 'pipeline', label: 'Pipeline' },
                { key: 'archive', label: 'Archive' },
                { key: 'curriculum', label: 'Curriculum' },
              ] as Array<{ key: NavSection; label: string }>
            ).map((item) => {
              const active = navSection === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setNavSection(item.key)}
                  className={`cursor-pointer border-b-2 py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#171715] text-[#171715]'
                      : 'border-transparent text-[#5C5A54] hover:border-[#CBC6BC] hover:text-[#171715]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <button
            type="button"
            onClick={handleResetCase}
            className="cursor-pointer rounded bg-[#171715] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2F2E2A] whitespace-nowrap shrink-0"
          >
            New Check
          </button>
        </div>
      </header>

      {/* Mobile Compact Section Tabs */}
      <div className="flex items-center justify-around border-b border-[#E5E2DC] bg-white px-2 py-2 md:hidden no-print">
        {(
          [
            { key: 'verify', label: 'Verify' },
            { key: 'pipeline', label: 'Pipeline' },
            { key: 'archive', label: 'Archive' },
            { key: 'curriculum', label: 'Curriculum' },
          ] as Array<{ key: NavSection; label: string }>
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setNavSection(item.key)}
            className={`cursor-pointer rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              navSection === item.key
                ? 'bg-[#171715] text-white'
                : 'text-[#5C5A54] hover:text-[#171715]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Main Content */}
      <main className="flex-1">
        {navSection === 'verify' && (
          <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-6 py-7">
            {/* Compact Editorial Title Header */}
            <div className="flex flex-col justify-between gap-2 border-b border-[#E5E2DC] pb-5 md:flex-row md:items-end">
              <div>
                <h1 className="font-editorial text-3xl font-semibold tracking-tight text-[#171715] md:text-[38px] leading-tight [text-wrap:balance]">
                  Verify images against their captions.
                </h1>
                <p className="mt-1.5 text-[14.5px] text-[#5C5A54]">
                  Five-stage multimodal pipeline combining EXIF &amp; ELA forensics, vision
                  analysis, claim extraction, and live web evidence retrieval.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNavSection('curriculum')}
                className="cursor-pointer self-start text-xs font-medium text-[#1D4ED8] hover:underline md:self-auto whitespace-nowrap shrink-0"
              >
                Explore the 5-stage curriculum
              </button>
            </div>

            {globalError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-4 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
              >
                <span>{globalError}</span>
                <button
                  type="button"
                  onClick={() => setGlobalError(null)}
                  className="cursor-pointer text-xs font-semibold underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Two-Column Balanced Workbench */}
            <div className="grid grid-cols-1 gap-7 lg:grid-cols-12 items-start">
              {/* Left Column: Evidence Intake */}
              <section className="flex flex-col gap-5 rounded-md border border-[#E5E2DC] bg-white p-5 lg:col-span-5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-xs font-semibold tracking-wide text-[#5C5A54]">
                    01. Evidence Input
                  </h2>
                  {imagePreviewUrl && (
                    <button
                      type="button"
                      onClick={handleResetCase}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs text-[#6B6860] hover:text-[#171715]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Clear
                    </button>
                  )}
                </div>

                <ImageForensicsViewer
                  previewUrl={imagePreviewUrl}
                  exif={exifReport}
                  onSelectFile={handleFileSelect}
                  isLoadingExif={stageStatuses.exif === 'running'}
                />

                {/* Caption Form */}
                <div className="flex flex-col gap-4 border-t border-[#E5E2DC] pt-4">
                  <div>
                    <label
                      htmlFor="caption-input"
                      className="block text-xs font-semibold text-[#171715]"
                    >
                      Caption or Claim to Verify
                    </label>
                    <textarea
                      id="caption-input"
                      rows={3}
                      value={caption}
                      onChange={(e) => {
                        setCaption(e.target.value);
                        setSavedFlag(false);
                      }}
                      placeholder="Paste the social post caption, headline, or claim accompanying this image..."
                      className="mt-1.5 w-full resize-y rounded border border-[#D4D0C8] bg-[#FAFAF8] px-3 py-2.5 text-sm leading-relaxed text-[#171715] placeholder:text-[#8C887E] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="claimed-date-input"
                        className="block text-[11px] font-medium text-[#5C5A54]"
                      >
                        Claimed Date (optional)
                      </label>
                      <input
                        id="claimed-date-input"
                        type="date"
                        value={claimedDate}
                        onChange={(e) => setClaimedDate(e.target.value)}
                        className="mt-1 w-full rounded border border-[#D4D0C8] bg-[#FAFAF8] px-2.5 py-1.5 font-mono-data text-xs text-[#171715] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="claimed-location-input"
                        className="block text-[11px] font-medium text-[#5C5A54]"
                      >
                        Claimed Location (optional)
                      </label>
                      <input
                        id="claimed-location-input"
                        type="text"
                        value={claimedLocation}
                        onChange={(e) => setClaimedLocation(e.target.value)}
                        placeholder="e.g., Chicago, IL"
                        className="mt-1 w-full rounded border border-[#D4D0C8] bg-[#FAFAF8] px-2.5 py-1.5 text-xs text-[#171715] placeholder:text-[#8C887E] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={handleRunFullPipeline}
                      disabled={isPipelineRunning || !imageBlob || !caption.trim()}
                      className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded bg-[#1D4ED8] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap"
                    >
                      {isPipelineRunning ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                      {isPipelineRunning ? 'Verifying Across 5 Stages...' : 'Run Full Verification'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setLabFocusStage('vision');
                        setNavSection('pipeline');
                      }}
                      className="cursor-pointer rounded border border-[#D4D0C8] bg-white px-3.5 py-2.5 text-xs font-medium text-[#171715] transition-colors hover:bg-[#F2F0EA] whitespace-nowrap"
                    >
                      Step-by-Step
                    </button>
                  </div>

                  {!imageBlob && imagePreviewUrl && (
                    <p className="text-[11px] text-[#6B6860]">
                      Viewing an archived dossier. Upload an image or pick a sample case below to
                      re-run live verification.
                    </p>
                  )}
                </div>

                {/* Sample Benchmark Cases */}
                <div className="border-t border-[#E5E2DC] pt-4">
                  <p className="text-xs font-semibold tracking-wide text-[#5C5A54]">
                    Sample Benchmark Cases
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {SAMPLE_CASES.map((sample) => {
                      const active = activeSampleId === sample.id;
                      return (
                        <button
                          key={sample.id}
                          type="button"
                          onClick={() => handleLoadSample(sample)}
                          disabled={isPipelineRunning}
                          className={`group flex cursor-pointer items-center gap-2.5 rounded border p-2 text-left transition-colors disabled:opacity-50 ${
                            active
                              ? 'border-[#1D4ED8] bg-[#1D4ED8]/[0.04]'
                              : 'border-[#E5E2DC] bg-[#FAFAF8] hover:border-[#CBC6BC] hover:bg-white'
                          }`}
                        >
                          <img
                            src={sample.imagePath}
                            alt={sample.label}
                            referrerPolicy="no-referrer"
                            className="h-10 w-14 shrink-0 rounded-sm object-cover bg-[#EFECE6]"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#171715]">
                              {sample.label}
                            </p>
                            <p className="truncate text-[11px] text-[#6B6860]">
                              {sample.category}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* Right Column: Live Pipeline & Explainable Dossier */}
              <section className="flex flex-col rounded-md border border-[#E5E2DC] bg-white lg:col-span-7">
                {/* 5-Stage Horizontal Progress Strip */}
                <div
                  className="grid grid-cols-5 divide-x divide-[#E5E2DC] border-b border-[#E5E2DC]"
                  role="tablist"
                  aria-label="Verification pipeline stages"
                >
                  {STAGE_META.map((stage) => {
                    const st = stageStatuses[stage.key];
                    const targetTab: ResultTab =
                      stage.key === 'verdict' && verdictReport ? 'overview' : stage.key;
                    const isActive =
                      resultTab === stage.key || (stage.key === 'verdict' && resultTab === 'overview');
                    return (
                      <button
                        key={stage.key}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setResultTab(targetTab)}
                        className={`flex cursor-pointer flex-col items-start gap-1 px-3 py-3 text-left transition-colors ${
                          isActive ? 'bg-[#FAFAF8]' : 'hover:bg-[#FAFAF8]/60'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span
                            className={`font-mono-data text-[11px] font-medium ${
                              isActive ? 'text-[#1D4ED8]' : 'text-[#6B6860]'
                            }`}
                          >
                            {stage.num}
                          </span>
                          {st === 'running' && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1D4ED8]" />
                          )}
                          {st === 'complete' && (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" />
                          )}
                          {st === 'error' && (
                            <AlertCircle className="h-3.5 w-3.5 text-[#B91C1C]" />
                          )}
                        </div>
                        <span
                          className={`truncate w-full text-xs font-medium ${
                            isActive ? 'text-[#171715]' : 'text-[#5C5A54]'
                          }`}
                        >
                          {stage.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Secondary Dossier Actions Bar */}
                {anyCompletedStage && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E2DC] bg-[#FAFAF8] px-5 py-2.5 no-print">
                    <div className="flex items-center gap-1">
                      {verdictReport && (
                        <button
                          type="button"
                          onClick={() => setResultTab('overview')}
                          className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            resultTab === 'overview'
                              ? 'bg-white text-[#171715] shadow-xs'
                              : 'text-[#5C5A54] hover:text-[#171715]'
                          }`}
                        >
                          Summary Report
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setResultTab('json')}
                        className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          resultTab === 'json'
                            ? 'bg-white text-[#171715] shadow-xs'
                            : 'text-[#5C5A54] hover:text-[#171715]'
                        }`}
                      >
                        JSON Dossier
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void persistCase({})}
                        disabled={!exifReport}
                        className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#4A4842] hover:bg-[#EFECE6] hover:text-[#171715] whitespace-nowrap"
                      >
                        {savedFlag ? (
                          <BookmarkCheck className="h-3.5 w-3.5 text-[#15803D]" />
                        ) : (
                          <Bookmark className="h-3.5 w-3.5" />
                        )}
                        {savedFlag ? 'Saved' : 'Save'}
                      </button>
                      <button
                        type="button"
                        onClick={handleExportDossierJson}
                        className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#4A4842] hover:bg-[#EFECE6] hover:text-[#171715] whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#4A4842] hover:bg-[#EFECE6] hover:text-[#171715] whitespace-nowrap"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Print
                      </button>
                    </div>
                  </div>
                )}

                {/* Active Stage Body */}
                <div className="p-6">
                  {resultTab === 'overview' && verdictReport && (
                    <VerdictOverviewPanel
                      verdict={verdictReport}
                      evidence={evidenceReport}
                      onJumpToStage={(stage) => setResultTab(stage)}
                    />
                  )}

                  {resultTab === 'exif' &&
                    (exifReport ? (
                      <div className="flex flex-col gap-5">
                        {!verdictReport && !isPipelineRunning && (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E5E2DC] bg-[#FAFAF8] px-4 py-3">
                            <p className="text-xs leading-relaxed text-[#4A4842]">
                              Stage 01 completed locally. Click{' '}
                              <span className="font-semibold text-[#171715]">
                                Run Full Verification
                              </span>{' '}
                              to execute vision analysis, claim extraction, live web search
                              grounding, and explainable verdict synthesis.
                            </p>
                          </div>
                        )}
                        <ExifStagePanel exif={exifReport} />
                      </div>
                    ) : (
                      <StagePlaceholder
                        stage="Stage 01 — EXIF & ELA Forensics"
                        description="Upload an image or pick a sample case on the left to inspect camera metadata, cryptographic hash, and Error Level Analysis metrics."
                      />
                    ))}

                  {resultTab === 'vision' &&
                    (stageStatuses.vision === 'running' ? (
                      <StageRunning label="Running Stage 02: Computer Vision & Manipulation Analysis..." />
                    ) : stageErrors.vision ? (
                      <StageErrorBox message={stageErrors.vision} />
                    ) : visionReport ? (
                      <VisionStagePanel vision={visionReport} />
                    ) : (
                      <StagePlaceholder
                        stage="Stage 02 — Computer Vision Analysis"
                        description="Inspects landmarks, architecture, signage (OCR), shadows, weather, and potential digital manipulation signals independently of the caption."
                        onRun={() => void executeSingleStage('vision')}
                        canRun={Boolean(imageBlob)}
                      />
                    ))}

                  {resultTab === 'claims' &&
                    (stageStatuses.claims === 'running' ? (
                      <StageRunning label="Running Stage 03: NLP Claim Extraction & Decomposition..." />
                    ) : stageErrors.claims ? (
                      <StageErrorBox message={stageErrors.claims} />
                    ) : claimsReport ? (
                      <ClaimsStagePanel claims={claimsReport} />
                    ) : (
                      <StagePlaceholder
                        stage="Stage 03 — NLP Claim Extraction"
                        description="Decomposes the caption into atomic Temporal, Geographical, Contextual, and Visual claims with targeted verification search queries."
                        onRun={() => void executeSingleStage('claims')}
                        canRun={Boolean(caption.trim())}
                      />
                    ))}

                  {resultTab === 'evidence' &&
                    (stageStatuses.evidence === 'running' ? (
                      <StageRunning label="Running Stage 04: Live Web Evidence Retrieval..." />
                    ) : stageErrors.evidence ? (
                      <StageErrorBox message={stageErrors.evidence} />
                    ) : evidenceReport ? (
                      <EvidenceStagePanel evidence={evidenceReport} caption={caption} />
                    ) : (
                      <StagePlaceholder
                        stage="Stage 04 — Grounded Web Evidence Retrieval"
                        description="Searches live web sources via Google Search grounding to corroborate or refute each extracted claim with clickable source citations."
                        onRun={() => void executeSingleStage('evidence')}
                        canRun={Boolean(caption.trim())}
                      />
                    ))}

                  {resultTab === 'verdict' &&
                    (stageStatuses.verdict === 'running' ? (
                      <StageRunning label="Running Stage 05: Cross-Reference Verdict Synthesis..." />
                    ) : stageErrors.verdict ? (
                      <StageErrorBox message={stageErrors.verdict} />
                    ) : verdictReport ? (
                      <VerdictOverviewPanel
                        verdict={verdictReport}
                        evidence={evidenceReport}
                        onJumpToStage={(stage) => setResultTab(stage)}
                      />
                    ) : (
                      <StagePlaceholder
                        stage="Stage 05 — Explainable Verdict Synthesis"
                        description="Synthesizes EXIF forensics, vision analysis, claims, and web evidence into TRUE, MISLEADING, FALSE, or INSUFFICIENT_EVIDENCE with calibrated confidence."
                        onRun={() => void executeSingleStage('verdict')}
                        canRun={Boolean(exifReport && (visionReport || claimsReport || evidenceReport))}
                      />
                    ))}

                  {resultTab === 'json' && <RawJsonPanel data={fullDossierObject} />}
                </div>
              </section>
            </div>
          </div>
        )}

        {navSection === 'pipeline' && (
          <PipelineLabView
            hasImage={Boolean(imageBlob)}
            caption={caption}
            imageName={imageName}
            stageStatuses={stageStatuses}
            stageErrors={stageErrors}
            exif={exifReport}
            vision={visionReport}
            claims={claimsReport}
            evidence={evidenceReport}
            verdict={verdictReport}
            initialFocusStage={labFocusStage}
            onRunSingleStage={executeSingleStage}
            onRunAllStages={handleRunFullPipeline}
            onGoToVerify={() => setNavSection('verify')}
          />
        )}

        {navSection === 'archive' && (
          <ArchiveView
            items={archive}
            onOpenCase={handleOpenArchivedCase}
            onDeleteCase={(id) => setArchive(deleteCaseFromArchive(id))}
            onClearAll={() => setArchive(clearArchive())}
            onStartNewCheck={handleResetCase}
          />
        )}

        {navSection === 'curriculum' && (
          <CurriculumView
            onOpenStageInLab={(stage) => {
              setLabFocusStage(stage);
              setNavSection('pipeline');
            }}
            onStartVerify={() => setNavSection('verify')}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="mt-12 border-t border-[#E5E2DC] bg-[#F7F6F2] no-print">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-6 py-5 text-xs text-[#6B6860]">
          <span>Proofline · Multimodal Fact-Check Workstation</span>
          <span>EXIF &amp; ELA computed locally · Archive stored in browser storage</span>
        </div>
      </footer>
    </div>
  );
}

function StageRunning({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <Loader2 className="h-6 w-6 animate-spin text-[#1D4ED8]" />
      <p className="text-sm font-medium text-[#171715]">{label}</p>
      <p className="text-xs text-[#6B6860]">Awaiting structured output from the verification pipeline.</p>
    </div>
  );
}

function StageErrorBox({ message }: { message: string }) {
  return (
    <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#B91C1C]">
      {message}
    </div>
  );
}

function StagePlaceholder({
  stage,
  description,
  onRun,
  canRun = false,
}: {
  stage: string;
  description: string;
  onRun?: () => void;
  canRun?: boolean;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[#D4D0C8] bg-[#FAFAF8] px-6 py-14 text-center">
      <p className="font-editorial text-lg font-semibold text-[#171715]">{stage}</p>
      <p className="mt-2 max-w-md text-xs leading-relaxed text-[#5C5A54]">{description}</p>
      {onRun && (
        <button
          type="button"
          onClick={onRun}
          disabled={!canRun}
          className="mt-5 cursor-pointer rounded bg-[#171715] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2F2E2A] disabled:opacity-45"
        >
          Run This Stage Only
        </button>
      )}
    </div>
  );
}
