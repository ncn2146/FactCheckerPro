import type {
  ClaimsReport,
  EvidenceReport,
  ExifReport,
  VerdictReport,
  VisionReport,
} from '../types/verification';

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof data?.error === 'string' && data.error.trim()
        ? data.error
        : `Request failed with status ${response.status}.`;
    throw new Error(message);
  }
  return data as T;
}

export function runVisionStage(payload: {
  imageBase64: string;
  mimeType: string;
  caption: string;
}): Promise<VisionReport> {
  return postJson<VisionReport>('/api/pipeline/stage-vision', payload);
}

export function runClaimsStage(payload: {
  caption: string;
  claimedDate: string;
  claimedLocation: string;
  visionSummary: VisionReport | null;
}): Promise<ClaimsReport> {
  return postJson<ClaimsReport>('/api/pipeline/stage-claims', payload);
}

export function runEvidenceStage(payload: {
  caption: string;
  claims: ClaimsReport['extractedClaims'];
  visionSummary: VisionReport | null;
}): Promise<EvidenceReport> {
  return postJson<EvidenceReport>('/api/pipeline/stage-evidence', payload);
}

export function runVerdictStage(payload: {
  caption: string;
  exifSummary: Omit<ExifReport, 'rawTags'>;
  vision: VisionReport | null;
  claims: ClaimsReport | null;
  evidence: EvidenceReport | null;
}): Promise<VerdictReport> {
  return postJson<VerdictReport>('/api/pipeline/stage-verdict', payload);
}

export interface InspectUrlResult {
  url: string;
  domain: string;
  analysis: string;
  durationMs: number;
}

export function inspectSourceUrl(payload: {
  url: string;
  caption: string;
}): Promise<InspectUrlResult> {
  return postJson<InspectUrlResult>('/api/pipeline/inspect-url', payload);
}
