export type VerdictType =
  | 'TRUE'
  | 'MISLEADING'
  | 'FALSE'
  | 'INSUFFICIENT_EVIDENCE';

export type StageKey = 'exif' | 'vision' | 'claims' | 'evidence' | 'verdict';

export type StageStatus = 'idle' | 'running' | 'complete' | 'error';

export type DiscrepancyStatus = 'CONSISTENT' | 'PARTIAL' | 'CONTRADICTED' | 'UNVERIFIED';

export type NavSection = 'verify' | 'pipeline' | 'archive' | 'curriculum';

export interface ForensicFlag {
  severity: 'info' | 'warning' | 'critical';
  label: string;
  detail: string;
}

export interface ExifReport {
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  aspectRatio: string;
  sha256: string;
  hasExif: boolean;
  cameraMake: string | null;
  cameraModel: string | null;
  lensModel: string | null;
  software: string | null;
  dateTimeOriginal: string | null;
  modifyDate: string | null;
  iso: number | null;
  exposureTime: string | null;
  fNumber: string | null;
  focalLength: string | null;
  colorSpace: string | null;
  gps: {
    latitude: number;
    longitude: number;
  } | null;
  rawTags: Record<string, string>;
  flags: ForensicFlag[];
  elaMetrics: {
    meanError: number;
    maxError: number;
    hotRegionPercent: number;
    qualityTested: number;
    summary: string;
  };
  durationMs: number;
}

export interface ManipulationSignal {
  signal: string;
  severity: 'low' | 'medium' | 'high';
  observation: string;
}

export interface VisionReport {
  sceneSummary: string;
  estimatedSetting: string;
  estimatedLocationCues: string[];
  estimatedTimeCues: string;
  weatherAndLighting: string;
  detectedObjects: string[];
  ocrText: string[];
  peopleOrEntities: string[];
  authenticityAssessment: 'LIKELY_AUTHENTIC' | 'SUSPICIOUS_EDITING' | 'LIKELY_COMPOSITE_OR_SYNTHETIC' | 'UNCLEAR';
  manipulationSignals: ManipulationSignal[];
  durationMs: number;
}

export interface ExtractedClaim {
  id: string;
  text: string;
  dimension: 'TEMPORAL' | 'GEOGRAPHICAL' | 'CONTEXTUAL' | 'VISUAL';
  checkability: 'HIGH' | 'MEDIUM' | 'LOW';
  searchQuery: string;
  entities: string[];
}

export interface ClaimsReport {
  captionSummary: string;
  extractedClaims: ExtractedClaim[];
  rhetoricalFlags: string[];
  claimedDate: string | null;
  claimedLocation: string | null;
  missingContextWarnings: string[];
  durationMs: number;
}

export interface GroundedSource {
  url: string;
  title: string;
  domain: string;
}

export interface EvidenceReport {
  synthesis: string;
  searchQueriesUsed: string[];
  sources: GroundedSource[];
  corroboratingPoints: string[];
  contradictingPoints: string[];
  durationMs: number;
}

export interface DiscrepancyRow {
  dimension: 'Temporal' | 'Geographical' | 'Contextual' | 'Visual Integrity';
  status: DiscrepancyStatus;
  finding: string;
}

export interface ClaimVerdict {
  claimId: string;
  claimText: string;
  dimension: 'TEMPORAL' | 'GEOGRAPHICAL' | 'CONTEXTUAL' | 'VISUAL';
  status: 'SUPPORTED' | 'CONTRADICTED' | 'PARTIAL' | 'UNVERIFIED';
  rationale: string;
}

export interface VerdictReport {
  verdict: VerdictType;
  confidence: number;
  headline: string;
  executiveSummary: string;
  discrepancies: DiscrepancyRow[];
  claimVerdicts: ClaimVerdict[];
  keyEvidenceBullets: string[];
  limitations: string[];
  recommendedAction: string;
  durationMs: number;
}

export interface VerificationCase {
  id: string;
  createdAt: string;
  imageName: string;
  imagePreviewUrl: string;
  caption: string;
  claimedDateInput: string;
  claimedLocationInput: string;
  exif: ExifReport;
  vision: VisionReport | null;
  claims: ClaimsReport | null;
  evidence: EvidenceReport | null;
  verdict: VerdictReport | null;
  isSample?: boolean;
  sampleLabel?: string;
}

export interface SampleCase {
  id: string;
  label: string;
  category: string;
  expectedFocus: string;
  imagePath: string;
  imageName: string;
  caption: string;
  claimedDate: string;
  claimedLocation: string;
  note: string;
}
