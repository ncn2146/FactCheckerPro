import type { VerificationCase } from '../types/verification';

const ARCHIVE_KEY = 'proofline_verification_archive_v1';
const MAX_ITEMS = 40;

export function loadArchive(): VerificationCase[] {
  try {
    const raw = localStorage.getItem(ARCHIVE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as VerificationCase[]) : [];
  } catch {
    return [];
  }
}

export function saveCaseToArchive(entry: VerificationCase): VerificationCase[] {
  const existing = loadArchive().filter((item) => item.id !== entry.id);
  // Strip rawTags bloat beyond 40 entries if very large while keeping full explainable dossier
  const trimmedEntry: VerificationCase = {
    ...entry,
    exif: {
      ...entry.exif,
      rawTags: Object.fromEntries(Object.entries(entry.exif.rawTags).slice(0, 60)),
    },
  };
  const updated = [trimmedEntry, ...existing].slice(0, MAX_ITEMS);
  try {
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(updated));
  } catch {
    // If storage quota is tight, drop thumbnails to preserve textual reports
    const compact = updated.slice(0, 20).map((item, idx) =>
      idx > 5 ? { ...item, imagePreviewUrl: '' } : item
    );
    try {
      localStorage.setItem(ARCHIVE_KEY, JSON.stringify(compact));
      return compact;
    } catch {
      return existing;
    }
  }
  return updated;
}

export function deleteCaseFromArchive(id: string): VerificationCase[] {
  const updated = loadArchive().filter((item) => item.id !== id);
  try {
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage error on delete
  }
  return updated;
}

export function clearArchive(): VerificationCase[] {
  try {
    localStorage.removeItem(ARCHIVE_KEY);
  } catch {
    // Ignore storage error on clear
  }
  return [];
}

export function exportArchiveAsCsv(items: VerificationCase[]): string {
  const escape = (val: string | number | null | undefined) => {
    const str = String(val ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  };
  const headers = [
    'ID',
    'Created At',
    'Image Name',
    'Caption',
    'Verdict',
    'Confidence (%)',
    'Sources Count',
    'Headline',
  ];
  const rows = items.map((item) => [
    escape(item.id),
    escape(item.createdAt),
    escape(item.imageName),
    escape(item.caption),
    escape(item.verdict?.verdict ?? 'INCOMPLETE'),
    escape(item.verdict?.confidence ?? ''),
    escape(item.evidence?.sources.length ?? 0),
    escape(item.verdict?.headline ?? ''),
  ]);
  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function triggerFileDownload(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
