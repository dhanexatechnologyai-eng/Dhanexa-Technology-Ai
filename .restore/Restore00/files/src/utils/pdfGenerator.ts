import { jsPDF } from 'jspdf';
import { EnquirySubmission, PartnerSubmission, SiteSettings } from '../types/index.ts';
import { UserActivityItem } from './userHistory.ts';
import { cleanPhoneNumber } from './leadValidation.ts';

const DEFAULT_HQ = {
  companyName: 'Dhanexa Technologies Pvt. Ltd.',
  address: '3rd Floor, O-Hub, Chandaka Industrial Estate, SEZ, Patia, Bhubaneswar, Odisha - 751024',
  primaryPhone: '+91 82801 16812',
  secondaryPhone: '',
  email: 'info@dhanexatechnologies.site',
};

/**
 * Normalizes text so standard PDF Helvetica font renders clean ASCII/Latin-1 without garbled symbols.
 */
export function sanitizePdfText(value?: string | null): string {
  if (!value) return '';
  return String(value)
    .replace(/\r\n/g, '\n')
    .replace(/₹/g, 'Rs. ')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/•|·/g, '|')
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g, ' ')
    .trim();
}

function formatReadableTimestamp(iso?: string): string {
  if (!iso) return new Date().toLocaleString('en-IN');
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return sanitizePdfText(iso);
  return d.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function resolveHqInfo(siteSettings?: SiteSettings) {
  const rawSecondary = sanitizePdfText(siteSettings?.secondaryPhone);
  const secondaryDigits = rawSecondary.replace(/\D/g, '');
  const safeSecondary =
    secondaryDigits.endsWith('8117820550') ? '' : rawSecondary || DEFAULT_HQ.secondaryPhone;
  return {
    companyName: sanitizePdfText(siteSettings?.siteName) || DEFAULT_HQ.companyName,
    address: sanitizePdfText(siteSettings?.address) || DEFAULT_HQ.address,
    primaryPhone: sanitizePdfText(siteSettings?.primaryPhone) || DEFAULT_HQ.primaryPhone,
    secondaryPhone: safeSecondary,
    email: sanitizePdfText(siteSettings?.email) || DEFAULT_HQ.email,
  };
}

function drawDocumentHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  referenceId: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();

  // Top Navy Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 38, 'F');

  // Emerald Accent Bar
  doc.setFillColor(16, 185, 129); // emerald-500
  doc.rect(0, 38, pageWidth, 2.2, 'F');

  // Brand Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text('DHANEXA TECHNOLOGIES PVT. LTD.', 16, 15);

  // Document Subtitle
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(148, 163, 184);
  doc.text(sanitizePdfText(subtitle), 16, 22);

  // Main Document Type Label
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(52, 211, 153);
  doc.text(sanitizePdfText(title), 16, 31);

  // Reference Badge on Right
  if (referenceId) {
    const badgeText = sanitizePdfText(referenceId);
    doc.setFont('courier', 'bold');
    doc.setFontSize(9.5);
    const badgeWidth = Math.max(46, doc.getTextWidth(badgeText) + 10);
    const badgeX = pageWidth - 16 - badgeWidth;
    doc.setFillColor(30, 41, 59);
    doc.setDrawColor(16, 185, 129);
    doc.roundedRect(badgeX, 11, badgeWidth, 14, 2.5, 2.5, 'FD');
    doc.setTextColor(110, 231, 183);
    doc.text(badgeText, badgeX + badgeWidth / 2, 19.5, { align: 'center' });
  }

  return 50;
}

function drawSectionHeading(doc: jsPDF, heading: string, y: number): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  if (y > 260) {
    doc.addPage();
    y = 20;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(5, 150, 105); // emerald-600
  doc.text(sanitizePdfText(heading).toUpperCase(), 16, y);

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(16, y + 2.5, pageWidth - 16, y + 2.5);
  return y + 9;
}

function drawKeyValueRows(
  doc: jsPDF,
  rows: Array<{ label: string; value?: string | null }>,
  startY: number
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const labelWidth = 46;
  const valueX = 16 + labelWidth;
  const maxValueWidth = pageWidth - valueX - 16;
  let y = startY;

  for (const row of rows) {
    const cleanVal = sanitizePdfText(row.value);
    if (!cleanVal) continue;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const wrapped = doc.splitTextToSize(cleanVal, maxValueWidth) as string[];
    const rowHeight = Math.max(6.5, wrapped.length * 4.8 + 2);

    if (y + rowHeight > 266) {
      doc.addPage();
      y = 20;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105); // slate-600
    doc.text(`${sanitizePdfText(row.label)}:`, 16, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42); // slate-900
    doc.text(wrapped, valueX, y);

    y += rowHeight;
  }

  return y + 3;
}

function drawNotesBox(doc: jsPDF, title: string, content: string, startY: number): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = drawSectionHeading(doc, title, startY);
  const cleanText = sanitizePdfText(content) || 'No additional notes provided.';
  const boxWidth = pageWidth - 32;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const lines = doc.splitTextToSize(cleanText, boxWidth - 10) as string[];
  const boxHeight = Math.max(16, lines.length * 5 + 10);

  if (y + boxHeight > 264) {
    doc.addPage();
    y = 20;
  }

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(16, y - 3, boxWidth, boxHeight, 2.5, 2.5, 'FD');

  doc.setTextColor(30, 41, 59);
  doc.text(lines, 21, y + 3);

  return y + boxHeight + 6;
}

function drawFooterOnAllPages(doc: jsPDF, siteSettings?: SiteSettings): void {
  const hq = resolveHqInfo(siteSettings);
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    const footerY = pageHeight - 22;

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.line(16, footerY - 3, pageWidth - 16, footerY - 3);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(`OFFICIAL HEADQUARTERS - ${hq.companyName.toUpperCase()}`, 16, footerY + 1);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(hq.address, 16, footerY + 6);

    const helpline = hq.secondaryPhone
      ? `${hq.primaryPhone} / ${hq.secondaryPhone}`
      : hq.primaryPhone;
    doc.text(`Direct Helpline: ${helpline}  |  Email: ${hq.email}`, 16, footerY + 10.8);

    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 16, footerY + 10.8, { align: 'right' });
  }
}

export function buildProjectBriefPdfDoc(
  submission: EnquirySubmission,
  siteSettings?: SiteSettings
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const isDemo = submission.type === 'demo_request';
  const docTitle = isDemo
    ? 'Live Demo & Consultation Brief'
    : 'Project Consultation & Discovery Brief';

  let y = drawDocumentHeader(
    doc,
    docTitle,
    'Official Client Submission Summary - Bhubaneswar, Odisha',
    submission.id
  );

  y = drawSectionHeading(doc, 'Submission Summary', y);
  y = drawKeyValueRows(
    doc,
    [
      { label: 'Reference ID', value: submission.id },
      { label: 'Submitted On', value: formatReadableTimestamp(submission.createdAt) },
      {
        label: 'Request Type',
        value: submission.caseStudyTitle
          ? 'Case Study Consultation'
          : isDemo
          ? 'Live Product Demo Request'
          : 'Service Consultation Enquiry',
      },
      { label: 'Current Status', value: (submission.status || 'new').replace(/_/g, ' ').toUpperCase() },
    ],
    y
  );

  y = drawSectionHeading(doc, 'Contact Information', y);
  y = drawKeyValueRows(
    doc,
    [
      { label: 'Full Name', value: submission.name },
      { label: 'WhatsApp / Phone', value: cleanPhoneNumber(submission.phone) },
      { label: 'Email Address', value: submission.email },
      { label: 'Organization', value: submission.organization },
    ],
    y
  );

  y = drawSectionHeading(doc, 'Project / Service Scope', y);
  y = drawKeyValueRows(
    doc,
    [
      { label: 'Target Service', value: submission.serviceName || submission.serviceId },
      { label: 'Case Reference', value: submission.caseStudyTitle },
      { label: 'Institution / Type', value: submission.institutionType },
      { label: 'Project Scale', value: submission.projectScale },
      { label: 'Preferred Date', value: submission.preferredDate },
      { label: 'Preferred Slot', value: submission.preferredTime },
    ],
    y
  );

  drawNotesBox(
    doc,
    'Requirements & Specific Goals',
    submission.message || 'No additional requirements provided.',
    y
  );

  drawFooterOnAllPages(doc, siteSettings);
  return doc;
}

export function buildPartnershipReceiptPdfDoc(
  partner: PartnerSubmission,
  siteSettings?: SiteSettings
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  let y = drawDocumentHeader(
    doc,
    'Strategic Partnership Application Receipt',
    'Dhanexa Strategic Ecosystem Portal - Official Confirmation',
    partner.id
  );

  y = drawSectionHeading(doc, 'Application Details', y);
  y = drawKeyValueRows(
    doc,
    [
      { label: 'Reference ID', value: partner.id },
      { label: 'Date Submitted', value: formatReadableTimestamp(partner.createdAt) },
      { label: 'Category', value: partner.category.replace(/_/g, ' ').toUpperCase() },
      { label: 'Timeline', value: partner.timeline.replace(/_/g, ' ') },
      { label: 'Current Status', value: (partner.status || 'new').toUpperCase() },
    ],
    y
  );

  y = drawSectionHeading(doc, 'Applicant & Organization Details', y);
  y = drawKeyValueRows(
    doc,
    [
      {
        label: 'Applicant Name',
        value: partner.designation
          ? `${partner.fullName} (${partner.designation})`
          : partner.fullName,
      },
      { label: 'Organization', value: partner.organization },
      { label: 'Official Email', value: partner.email },
      { label: 'Phone / WhatsApp', value: cleanPhoneNumber(partner.phone) },
      { label: 'City & State', value: partner.city },
      { label: 'Website / URL', value: partner.website || 'N/A' },
    ],
    y
  );

  drawNotesBox(
    doc,
    'Collaboration Proposal',
    partner.collaborationProposal || 'No proposal text provided.',
    y
  );

  drawFooterOnAllPages(doc, siteSettings);
  return doc;
}

export function buildUserHistoryPdfDoc(
  items: UserActivityItem[],
  filterLabel = 'All Records',
  userEmail?: string | null,
  siteSettings?: SiteSettings
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  let y = drawDocumentHeader(
    doc,
    'My Submissions & Consultation History',
    userEmail ? `Account Report for ${userEmail}` : 'Client Activity & Consultation Report',
    `${items.length} ${items.length === 1 ? 'RECORD' : 'RECORDS'}`
  );

  y = drawSectionHeading(doc, `Export Overview (${filterLabel})`, y);
  y = drawKeyValueRows(
    doc,
    [
      { label: 'Generated On', value: formatReadableTimestamp(new Date().toISOString()) },
      { label: 'Account Email', value: userEmail || 'Browser Session Guest' },
      { label: 'Filter Applied', value: filterLabel },
      { label: 'Total Records', value: String(items.length) },
    ],
    y
  );

  items.forEach((item, index) => {
    if (y > 225) {
      doc.addPage();
      y = 20;
    }

    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(16, y - 4, pageWidth - 32, 9, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `${index + 1}. ${sanitizePdfText(item.title)} (${sanitizePdfText(item.id)})`,
      19,
      y + 1.5
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(5, 150, 105);
    doc.text(
      sanitizePdfText(`${item.kindLabel} | ${item.status.replace(/_/g, ' ').toUpperCase()}`),
      pageWidth - 19,
      y + 1.5,
      { align: 'right' }
    );

    y += 11;

    y = drawKeyValueRows(
      doc,
      [
        { label: 'Submitted On', value: formatReadableTimestamp(item.createdAt) },
        { label: 'Organization', value: item.organization },
        { label: 'Contact', value: `${item.email || 'N/A'} | ${cleanPhoneNumber(item.phone)}` },
        { label: 'Scope', value: item.scope },
        {
          label: 'Preferred Slot',
          value: item.preferredDate
            ? `${item.preferredDate}${item.preferredTime ? ` (${item.preferredTime})` : ''}`
            : undefined,
        },
        { label: 'Notes', value: item.message },
      ],
      y
    );

    y += 2;
  });

  drawFooterOnAllPages(doc, siteSettings);
  return doc;
}

export function downloadProjectBriefPdf(
  submission: EnquirySubmission,
  siteSettings?: SiteSettings
): void {
  const doc = buildProjectBriefPdfDoc(submission, siteSettings);
  doc.save(`Dhanexa_Project_Brief_${submission.id}.pdf`);
}

export function downloadPartnershipReceiptPdf(
  partner: PartnerSubmission,
  siteSettings?: SiteSettings
): void {
  const doc = buildPartnershipReceiptPdfDoc(partner, siteSettings);
  doc.save(`Dhanexa_Partnership_Receipt_${partner.id}.pdf`);
}

export function downloadUserHistoryPdf(
  items: UserActivityItem[],
  filename: string,
  filterLabel = 'All Records',
  userEmail?: string | null,
  siteSettings?: SiteSettings
): void {
  if (items.length === 0) return;
  const doc = buildUserHistoryPdfDoc(items, filterLabel, userEmail, siteSettings);
  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
