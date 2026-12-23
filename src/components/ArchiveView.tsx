import React, { useMemo, useState } from 'react';
import { Download, Search, Trash2, ArrowUpRight, Image as ImageIcon } from 'lucide-react';
import { exportArchiveAsCsv, triggerFileDownload } from '../lib/storage';
import { getVerdictStyle } from './StageViews';
import type { VerdictType, VerificationCase } from '../types/verification';

interface ArchiveViewProps {
  items: VerificationCase[];
  onOpenCase: (item: VerificationCase) => void;
  onDeleteCase: (id: string) => void;
  onClearAll: () => void;
  onStartNewCheck: () => void;
}

type VerdictFilter = 'ALL' | VerdictType;

export const ArchiveView: React.FC<ArchiveViewProps> = ({
  items,
  onOpenCase,
  onDeleteCase,
  onClearAll,
  onStartNewCheck,
}) => {
  const [filter, setFilter] = useState<VerdictFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const verdictMatch = filter === 'ALL' || item.verdict?.verdict === filter;
      const textMatch =
        !q ||
        item.caption.toLowerCase().includes(q) ||
        item.imageName.toLowerCase().includes(q) ||
        (item.verdict?.headline ?? '').toLowerCase().includes(q);
      return verdictMatch && textMatch;
    });
  }, [items, filter, searchQuery]);

  const counts = useMemo(() => {
    const c = { ALL: items.length, TRUE: 0, MISLEADING: 0, FALSE: 0, INSUFFICIENT_EVIDENCE: 0 };
    for (const item of items) {
      const v = item.verdict?.verdict;
      if (v) c[v] += 1;
    }
    return c;
  }, [items]);

  const handleExportCsv = () => {
    const csv = exportArchiveAsCsv(filtered);
    triggerFileDownload(
      csv,
      `proofline-archive-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8'
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-6 py-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E2DC] pb-6 md:flex-row md:items-end">
        <div>
          <h1 className="font-editorial text-3xl font-semibold tracking-tight text-[#171715] md:text-4xl">
            Verification Archive
          </h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[#5C5A54]">
            Saved fact-check dossiers stored locally in this browser for review, comparison, and
            CSV export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#D4D0C8] bg-white px-3.5 py-2 text-xs font-medium text-[#171715] transition-colors hover:bg-[#F2F0EA] disabled:opacity-45 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          {items.length > 0 &&
            (confirmClear ? (
              <div className="inline-flex items-center gap-1.5 rounded border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 text-xs">
                <span className="font-medium text-[#B91C1C]">Clear all?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="cursor-pointer font-semibold text-[#B91C1C] underline"
                >
                  Yes
                </button>
                <span aria-hidden="true" className="text-[#D4D0C8]">
                  /
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="cursor-pointer text-[#5C5A54] hover:text-[#171715]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="cursor-pointer rounded border border-[#E5E2DC] bg-transparent px-3.5 py-2 text-xs font-medium text-[#5C5A54] transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C] whitespace-nowrap"
              >
                Clear Archive
              </button>
            ))}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-md border border-[#E5E2DC] bg-[#EFECE6] p-1"
          role="group"
          aria-label="Filter archive by verdict"
        >
          {(
            [
              { key: 'ALL', label: `All (${counts.ALL})` },
              { key: 'TRUE', label: `True (${counts.TRUE})` },
              { key: 'MISLEADING', label: `Misleading (${counts.MISLEADING})` },
              { key: 'FALSE', label: `False (${counts.FALSE})` },
              { key: 'INSUFFICIENT_EVIDENCE', label: `Insufficient (${counts.INSUFFICIENT_EVIDENCE})` },
            ] as Array<{ key: VerdictFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`cursor-pointer rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.key
                  ? 'bg-white text-[#171715] shadow-xs'
                  : 'text-[#5C5A54] hover:text-[#171715]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6860]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search captions or files..."
            aria-label="Search archive"
            className="w-full rounded-md border border-[#D4D0C8] bg-white py-2 pl-9 pr-3 text-sm text-[#171715] placeholder:text-[#8C887E] focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>
      </div>

      {/* Empty State or Data Table */}
      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[#CBC6BC] bg-white px-6 py-20 text-center">
          <p className="font-editorial text-xl font-semibold text-[#171715]">
            No saved verifications yet
          </p>
          <p className="mt-2 max-w-md text-sm text-[#5C5A54]">
            Run the verification pipeline on an uploaded image or one of the four sample cases,
            and it will be stored here for review.
          </p>
          <button
            type="button"
            onClick={onStartNewCheck}
            className="mt-5 cursor-pointer rounded bg-[#1D4ED8] px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF]"
          >
            Start First Verification
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-md border border-[#E5E2DC] bg-white px-6 py-12 text-center text-sm text-[#5C5A54]">
          No archived records match the current filter and search term.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-[#E5E2DC] bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E2DC] bg-[#FAFAF8] text-[11px] font-semibold tracking-wide text-[#5C5A54]">
                <th className="px-4 py-3">Case</th>
                <th className="px-4 py-3">Verdict</th>
                <th className="px-4 py-3 text-right">Confidence</th>
                <th className="px-4 py-3 text-right">Sources</th>
                <th className="px-4 py-3">Verified</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E2DC]">
              {filtered.map((item) => {
                const verdictStyle = item.verdict
                  ? getVerdictStyle(item.verdict.verdict)
                  : null;
                return (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-[#FAFAF8]"
                  >
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onOpenCase(item)}
                        className="flex cursor-pointer items-center gap-3 text-left"
                      >
                        <div className="flex h-11 w-16 shrink-0 items-center justify-center overflow-hidden rounded border border-[#E5E2DC] bg-[#EFECE6]">
                          {item.imagePreviewUrl ? (
                            <img
                              src={item.imagePreviewUrl}
                              alt={item.imageName}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="h-4 w-4 text-[#8C887E]" />
                          )}
                        </div>
                        <div className="min-w-0 max-w-md">
                          <p className="truncate font-medium text-[#171715]">
                            {item.verdict?.headline || item.caption}
                          </p>
                          <p className="truncate text-xs text-[#6B6860]">{item.caption}</p>
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {verdictStyle ? (
                        <span className={`text-xs font-semibold ${verdictStyle.textClass}`}>
                          {verdictStyle.label}
                        </span>
                      ) : (
                        <span className="text-xs text-[#6B6860]">Partial</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-data text-xs text-[#171715] whitespace-nowrap">
                      {item.verdict ? `${item.verdict.confidence}%` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-data text-xs text-[#5C5A54] whitespace-nowrap">
                      {item.evidence?.sources.length ?? 0}
                    </td>
                    <td className="px-4 py-3 font-mono-data text-xs text-[#6B6860] whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenCase(item)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#1D4ED8] hover:bg-[#1D4ED8]/5"
                        >
                          Open
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCase(item.id)}
                          aria-label={`Delete ${item.imageName}`}
                          className="cursor-pointer rounded p-1.5 text-[#6B6860] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
