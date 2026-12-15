import React, { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileBadge2,
  FileImage,
  FileText,
  FolderOpen,
  IndianRupee,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import {
  EMPLOYEE_DOCUMENT_CATEGORIES,
  EmployeeDocumentCategory,
  EmployeeDocumentRecord,
  EmployeeRecord,
  PayslipRecord,
  SiteSettings,
} from '../../types/index.ts';
import {
  buildPrintablePayslipHtml,
  detectEmployeeDocumentKind,
  formatFileSizeBytes,
  formatInrCurrency,
  formatMonthKeyLabel,
} from '../../utils/employeePortalLogic.ts';
import { downloadEmployeeDocument } from '../../lib/employeeExtrasService.ts';
import { toFriendlyHrError } from '../../lib/hrService.ts';
import { formatIstShortDate } from '../../utils/hrLogic.ts';
import { HrEmptyState, HrErrorState, HrSkeletonCards } from './EmployeeSharedUi.tsx';
import { ResponsiveTableWrapper } from '../ResponsiveTableWrapper.tsx';
import { toSafeHttpUrl } from '../../utils/securityUtils.ts';

interface EmployeePayslipsDocsViewProps {
  employee: EmployeeRecord;
  siteSettings: SiteSettings;
  payslips: PayslipRecord[];
  documents: EmployeeDocumentRecord[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export const EmployeePayslipsDocsView: React.FC<EmployeePayslipsDocsViewProps> = ({
  employee,
  siteSettings,
  payslips,
  documents,
  loading,
  error,
  onRetry,
}) => {
  const [section, setSection] = useState<'payslips' | 'documents'>('payslips');
  const [selectedPayslipId, setSelectedPayslipId] = useState<string>('');
  const [docFilter, setDocFilter] = useState<'All' | EmployeeDocumentCategory>('All');
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);

  const activePayslip = useMemo(() => {
    if (payslips.length === 0) return null;
    return payslips.find((p) => p.id === selectedPayslipId) || payslips[0];
  }, [payslips, selectedPayslipId]);

  const filteredDocs = useMemo(() => {
    if (docFilter === 'All') return documents;
    return documents.filter((d) => d.category === docFilter);
  }, [documents, docFilter]);

  const handleDownloadDocument = async (docItem: EmployeeDocumentRecord) => {
    setDownloadingDocId(docItem.id);
    setDocError(null);
    try {
      await downloadEmployeeDocument(docItem);
    } catch (err) {
      setDocError(toFriendlyHrError(err, 'Could not download this document right now.'));
    } finally {
      setDownloadingDocId(null);
    }
  };

  const handleDownloadPayslipFile = (slip: PayslipRecord) => {
    const html = buildPrintablePayslipHtml(slip, employee, {
      siteName: siteSettings.siteName,
      address: siteSettings.address,
      email: siteSettings.email,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Dhanexa_Payslip_${slip.employeeId}_${slip.monthKey}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (loading) return <HrSkeletonCards count={3} />;
  if (error) return <HrErrorState message={error} onRetry={onRetry} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">
            Payslips &amp; Documents
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Private salary slips and official HR letters visible only to you and HR.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-1 self-start">
          <button
            type="button"
            onClick={() => setSection('payslips')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              section === 'payslips'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Payslips ({payslips.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('documents')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              section === 'documents'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            My Documents ({documents.length})
          </button>
        </div>
      </div>

      {section === 'payslips' ? (
        payslips.length === 0 ? (
          <HrEmptyState
            icon={IndianRupee}
            title="No payslips published yet"
            hint="Once HR generates your monthly salary slip, you can view the complete breakup and print or download your PDF copy here."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Month List */}
            <div className="lg:col-span-4 min-w-0 space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                Salary Months
              </p>
              {payslips.map((slip) => {
                const selected = activePayslip?.id === slip.id;
                return (
                  <button
                    key={slip.id}
                    type="button"
                    onClick={() => setSelectedPayslipId(slip.id)}
                    className={`w-full text-left rounded-2xl border p-4 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-blue-500/15 border-blue-500/45 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">
                        {formatMonthKeyLabel(slip.monthKey)}
                      </span>
                      <span className="text-xs font-extrabold text-emerald-400 tabular-nums whitespace-nowrap">
                        {formatInrCurrency(slip.netPay)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                      Gross {formatInrCurrency(slip.grossPay)} · Deductions{' '}
                      {formatInrCurrency(slip.totalDeductions)}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Active Payslip Breakdown */}
            {activePayslip && (
              <section className="lg:col-span-8 min-w-0 rounded-2xl bg-slate-900 border border-slate-800 p-5 sm:p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-800">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-400">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Confidential Salary Slip</span>
                    </div>
                    <h2 className="text-xl font-extrabold text-white mt-1">
                      {formatMonthKeyLabel(activePayslip.monthKey)}
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">
                      {activePayslip.employeeName} · ID {activePayslip.employeeId} ·{' '}
                      {activePayslip.designation}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDownloadPayslipFile(activePayslip)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                    {toSafeHttpUrl(activePayslip.pdfUrl) && (
                      <a
                        href={toSafeHttpUrl(activePayslip.pdfUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>HR Attachment</span>
                      </a>
                    )}
                  </div>
                </div>

                {/* Earnings vs Deductions */}
                <ResponsiveTableWrapper
                  ariaLabel="Salary slip earnings and deductions breakdown"
                  className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden"
                >
                  <table className="w-full min-w-[520px] text-left text-xs">
                    <thead className="bg-slate-900/80 border-b border-slate-800 text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="px-4 py-2.5 font-bold text-emerald-400 whitespace-nowrap">
                          Earnings
                        </th>
                        <th className="px-4 py-2.5 text-right font-bold text-emerald-400 whitespace-nowrap border-r border-slate-800">
                          Amount
                        </th>
                        <th className="px-4 py-2.5 font-bold text-rose-400 whitespace-nowrap">
                          Deductions
                        </th>
                        <th className="px-4 py-2.5 text-right font-bold text-rose-400 whitespace-nowrap">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      <tr>
                        <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">Basic Salary</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-white tabular-nums whitespace-nowrap border-r border-slate-800">
                          {formatInrCurrency(activePayslip.basicPay)}
                        </td>
                        <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">
                          Provident Fund (PF)
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-white tabular-nums whitespace-nowrap">
                          {formatInrCurrency(activePayslip.pfDeduction)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">HRA</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-white tabular-nums whitespace-nowrap border-r border-slate-800">
                          {formatInrCurrency(activePayslip.hra)}
                        </td>
                        <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">
                          Professional / Income Tax
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-white tabular-nums whitespace-nowrap">
                          {formatInrCurrency(activePayslip.taxDeduction)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">
                          Special Allowances
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-white tabular-nums whitespace-nowrap border-r border-slate-800">
                          {formatInrCurrency(activePayslip.allowances)}
                        </td>
                        <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">
                          Other Deductions
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-white tabular-nums whitespace-nowrap">
                          {formatInrCurrency(activePayslip.otherDeductions)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">
                          Bonus / Incentives
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-white tabular-nums whitespace-nowrap border-r border-slate-800">
                          {formatInrCurrency(activePayslip.bonus)}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">—</td>
                        <td className="px-4 py-2.5 text-right text-slate-600 tabular-nums whitespace-nowrap">
                          —
                        </td>
                      </tr>
                    </tbody>
                    <tfoot className="bg-slate-900/60 border-t border-slate-800 text-sm">
                      <tr>
                        <td className="px-4 py-3 font-bold text-slate-200 whitespace-nowrap">
                          Gross Earnings
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold text-emerald-400 tabular-nums whitespace-nowrap border-r border-slate-800">
                          {formatInrCurrency(activePayslip.grossPay)}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-200 whitespace-nowrap">
                          Total Deductions
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold text-rose-400 tabular-nums whitespace-nowrap">
                          {formatInrCurrency(activePayslip.totalDeductions)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </ResponsiveTableWrapper>

                {/* Net Pay Highlight */}
                <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                      Net Payable Salary
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5">
                      {activePayslip.paymentDate
                        ? `Paid on ${formatIstShortDate(activePayslip.paymentDate)}`
                        : 'Monthly payroll settlement'}
                      {activePayslip.paymentMode ? ` · ${activePayslip.paymentMode}` : ''}
                    </p>
                    {activePayslip.notes ? (
                      <p className="text-xs text-slate-400 mt-1">{activePayslip.notes}</p>
                    ) : null}
                  </div>
                  <p className="text-2xl sm:text-3xl font-extrabold text-emerald-400 tabular-nums whitespace-nowrap">
                    {formatInrCurrency(activePayslip.netPay)}
                  </p>
                </div>
              </section>
            )}
          </div>
        )
      ) : (
        <div className="space-y-4">
          {/* Category Filter */}
          <div className="flex flex-wrap gap-1.5">
            {(['All', ...EMPLOYEE_DOCUMENT_CATEGORIES] as const).map((cat) => {
              const active = docFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setDocFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {docError && (
            <div className="rounded-xl bg-rose-950/50 border border-rose-500/40 px-4 py-3 text-xs text-rose-200">
              {docError}
            </div>
          )}

          {filteredDocs.length === 0 ? (
            <HrEmptyState
              icon={FolderOpen}
              title={
                documents.length === 0
                  ? 'No HR documents uploaded yet'
                  : 'No documents in this category'
              }
              hint="Your Offer Letter, Appointment Letter, Company ID Card, and Experience Letter uploaded by HR will appear here."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredDocs.map((docItem) => {
                const kind = detectEmployeeDocumentKind(docItem);
                const sizeLabel = formatFileSizeBytes(docItem.fileSize);
                const isDownloading = downloadingDocId === docItem.id;
                return (
                  <article
                    key={docItem.id}
                    className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                          kind === 'pdf'
                            ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                            : 'bg-blue-500/15 border-blue-500/30 text-blue-400'
                        }`}
                      >
                        {kind === 'pdf' ? (
                          <FileBadge2 className="w-5 h-5" />
                        ) : (
                          <FileImage className="w-5 h-5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
                            {docItem.category}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-400">
                            {kind === 'pdf' ? 'PDF' : 'Image'}
                            {sizeLabel ? ` · ${sizeLabel}` : ''}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-white mt-0.5 break-words">
                          {docItem.title}
                        </h3>
                        {docItem.notes ? (
                          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                            {docItem.notes}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800">
                      <span className="text-[11px] text-slate-400 inline-flex items-center gap-1.5 truncate max-w-[180px] sm:max-w-[200px]">
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {docItem.fileName || formatIstShortDate(docItem.uploadedAt.slice(0, 10))}
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={isDownloading}
                        onClick={() => handleDownloadDocument(docItem)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        {isDownloading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isDownloading
                            ? 'Saving...'
                            : kind === 'pdf'
                            ? 'Download PDF'
                            : 'Download'}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
