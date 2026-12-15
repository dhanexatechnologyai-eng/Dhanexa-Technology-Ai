import React, { useEffect, useState } from 'react';
import {
  Download,
  FileImage,
  FileText,
  Loader2,
  Maximize2,
  X,
} from 'lucide-react';
import { CompanyNotice } from '../../types/index.ts';
import {
  detectNoticeAttachmentKind,
  formatFileSizeBytes,
  resolveNoticeDownloadFilename,
} from '../../utils/employeePortalLogic.ts';
import {
  downloadNoticeAttachment,
  fetchNoticeAttachmentBlob,
} from '../../lib/employeeExtrasService.ts';
import { toFriendlyHrError } from '../../lib/hrService.ts';
import { toSafeHttpUrl } from '../../utils/securityUtils.ts';

interface NoticeAttachmentPreviewProps {
  notice: CompanyNotice;
  compact?: boolean;
  onNotify?: (
    title: string,
    variant?: 'success' | 'error' | 'info',
    description?: string
  ) => void;
}

export const NoticeAttachmentPreview: React.FC<NoticeAttachmentPreviewProps> = ({
  notice,
  compact = false,
  onNotify,
}) => {
  const hasAttachment = Boolean(notice.attachmentId || notice.attachmentUrl);
  const kind = detectNoticeAttachmentKind(notice);
  const resolvedName = resolveNoticeDownloadFilename({
    attachmentName: notice.attachmentName,
    attachmentMimeType: notice.attachmentMimeType,
    attachmentKind: kind,
    attachmentUrl: notice.attachmentUrl,
    noticeTitle: notice.title,
  });
  const sizeLabel = formatFileSizeBytes(notice.attachmentSize);

  const safeDirectAttachmentUrl = toSafeHttpUrl(notice.attachmentUrl);
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    kind === 'image' && safeDirectAttachmentUrl && !notice.attachmentId
      ? safeDirectAttachmentUrl
      : null
  );
  const [previewLoading, setPreviewLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    if (!hasAttachment || kind !== 'image') {
      setPreviewUrl(null);
      return;
    }

    if (!notice.attachmentId) {
      setPreviewUrl(safeDirectAttachmentUrl);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    setPreviewLoading(true);

    fetchNoticeAttachmentBlob(notice)
      .then((res) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(res.blob);
        setPreviewUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setPreviewUrl(null);
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [hasAttachment, kind, notice.attachmentId, notice.attachmentUrl, notice.attachmentMimeType, notice.attachmentName, notice.title]);

  if (!hasAttachment) return null;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const result = await downloadNoticeAttachment(notice);
      onNotify?.(
        result.kind === 'pdf' ? 'PDF downloaded' : 'Image downloaded',
        'success',
        result.fileName
      );
    } catch (err) {
      onNotify?.(
        'Could not download attachment',
        'error',
        toFriendlyHrError(err, 'Please try again shortly.')
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      data-testid={`notice-attachment-${notice.id}`}
      className="rounded-xl bg-slate-950/90 border border-slate-800 overflow-hidden"
    >
      {kind === 'image' && (
        <div className="relative bg-slate-950 border-b border-slate-800">
          {previewLoading ? (
            <div className="h-36 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
              <span>Loading image preview...</span>
            </div>
          ) : previewUrl ? (
            <div className="relative group">
              <img
                src={previewUrl}
                alt={resolvedName}
                className={`w-full object-contain bg-slate-950 ${
                  compact ? 'max-h-44' : 'max-h-72'
                }`}
              />
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                aria-label={`View full image ${resolvedName}`}
                className="absolute top-2.5 right-2.5 px-2.5 py-1.5 rounded-lg bg-slate-950/85 hover:bg-slate-900 border border-slate-700 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5 text-blue-400" />
                <span>View</span>
              </button>
            </div>
          ) : null}
        </div>
      )}

      <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
              kind === 'pdf'
                ? 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                : 'bg-blue-500/15 border-blue-500/35 text-blue-400'
            }`}
          >
            {kind === 'pdf' ? (
              <FileText className="w-4 h-4" />
            ) : (
              <FileImage className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">{resolvedName}</p>
            <p className="text-[11px] text-slate-400">
              {kind === 'pdf' ? 'PDF Document' : 'Image Attachment'}
              {sizeLabel ? ` · ${sizeLabel}` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={downloading}
          onClick={handleDownload}
          className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          {downloading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
          <span>
            {downloading
              ? 'Downloading...'
              : kind === 'pdf'
              ? 'Download PDF'
              : 'Download Image'}
          </span>
        </button>
      </div>

      {/* In-app Image Lightbox (never uses window.open) */}
      {lightboxOpen && previewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Notice attachment preview: ${resolvedName}`}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative max-w-4xl w-full max-h-[90dvh] rounded-2xl bg-slate-900 border border-slate-700 overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <span className="text-xs font-bold text-white truncate">{resolvedName}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={downloading}
                  onClick={handleDownload}
                  className="px-3 min-h-[38px] rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Download Image</span>
                  <span className="sm:hidden">Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  aria-label="Close image preview"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-950 flex items-center justify-center flex-1 overflow-auto overscroll-contain">
              <img
                src={previewUrl}
                alt={resolvedName}
                className="max-w-full max-h-[70dvh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
