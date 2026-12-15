import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Database,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { CaseStudy, ServiceDetail } from '../../types/index.ts';
import { toSafeMediaUrl } from '../../utils/securityUtils.ts';

interface ServicesAdminProps {
  services: ServiceDetail[];
  onSeedCatalog?: () => Promise<void>;
  onSaveService?: (svc: ServiceDetail, isNew: boolean) => Promise<void>;
  onSwapOrder?: (a: ServiceDetail, b: ServiceDetail) => Promise<void>;
  onDeleteService?: (svc: ServiceDetail) => Promise<void>;
}

const EMPTY_SERVICE: ServiceDetail = {
  id: '',
  title: '',
  tagline: '',
  category: 'Core Engineering',
  audience: '',
  overview: '',
  benefits: [],
  keyFeatures: [],
  process: [],
  recommendedFor: [],
  iconName: 'Cpu',
  order: 9,
  published: true,
};

export const AdminServicesView: React.FC<ServicesAdminProps> = ({
  services,
  onSeedCatalog,
  onSaveService,
  onSwapOrder,
  onDeleteService,
}) => {
  const [editing, setEditing] = useState<ServiceDetail | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [benefitsText, setBenefitsText] = useState('');
  const [processText, setProcessText] = useState('');
  const [recText, setRecText] = useState('');
  const [featuresText, setFeaturesText] = useState('');
  const [saving, setSaving] = useState(false);

  const canEdit = Boolean(onSaveService && onSwapOrder);
  const sorted = [...services].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

  const openEditor = (svc: ServiceDetail, createNew: boolean) => {
    setIsNew(createNew);
    setEditing({ ...svc });
    setBenefitsText((svc.benefits || []).join('\n'));
    setProcessText((svc.process || []).join('\n'));
    setRecText((svc.recommendedFor || []).join(', '));
    setFeaturesText(
      (svc.keyFeatures || []).map((f) => `${f.title} | ${f.desc}`).join('\n')
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.title.trim() || !onSaveService) return;
    setSaving(true);
    try {
      const slug =
        editing.id.trim() ||
        editing.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
      const parsedFeatures = featuresText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [t, ...rest] = line.split('|');
          return { title: (t || '').trim(), desc: rest.join('|').trim() || 'Enterprise feature' };
        });

      await onSaveService(
        {
          ...editing,
          id: slug,
          benefits: benefitsText.split('\n').map((s) => s.trim()).filter(Boolean),
          process: processText.split('\n').map((s) => s.trim()).filter(Boolean),
          recommendedFor: recText.split(',').map((s) => s.trim()).filter(Boolean),
          keyFeatures: parsedFeatures,
        },
        isNew
      );
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white">Services Catalog (Firestore)</h3>
          <p className="text-xs text-slate-400">
            Manage published verticals, display order, features, and roadmaps.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!canEdit && (
            <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-300">
              Read-Only View
            </span>
          )}
          {canEdit && onSeedCatalog && (
            <button
              type="button"
              onClick={onSeedCatalog}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 text-indigo-400" />
              <span>Seed 8 Default Services</span>
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => openEditor({ ...EMPTY_SERVICE, order: sorted.length + 1 }, true)}
              className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Service</span>
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2.5">
        {sorted.map((svc, idx) => (
          <div
            key={svc.id}
            className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-slate-500 tabular-nums">
                  #{svc.order ?? idx + 1}
                </span>
                <span className="font-bold text-sm text-white">{svc.title}</span>
                <span className="text-slate-400">· {svc.category}</span>
                <span
                  className={`font-semibold ${
                    svc.published !== false ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {svc.published !== false ? 'Published' : 'Draft'}
                </span>
              </div>
              <p className="text-slate-400 line-clamp-1">{svc.tagline}</p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {canEdit && onSwapOrder && (
                <>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onSwapOrder(svc, sorted[idx - 1])}
                    aria-label={`Move ${svc.title} up`}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sorted.length - 1}
                    onClick={() => onSwapOrder(svc, sorted[idx + 1])}
                    aria-label={`Move ${svc.title} down`}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              {canEdit && onSaveService && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveService({ ...svc, published: svc.published === false }, false)
                    }
                    aria-label={`${svc.published !== false ? 'Unpublish' : 'Publish'} ${svc.title}`}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  >
                    {svc.published !== false ? (
                      <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                    ) : (
                      <Eye className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditor(svc, false)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold cursor-pointer"
                  >
                    Edit
                  </button>
                </>
              )}
              {onDeleteService && (
                <button
                  type="button"
                  onClick={() => onDeleteService(svc)}
                  aria-label={`Delete service ${svc.title}`}
                  className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-500/30 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <form
            onSubmit={handleSave}
            className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-slate-700 p-4 sm:p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-white truncate">
                {isNew ? 'Create New Service' : `Edit Service · ${editing.title}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Service ID (slug)</label>
                <input
                  type="text"
                  disabled={!isNew}
                  value={editing.id}
                  onChange={(e) => setEditing({ ...editing, id: e.target.value })}
                  placeholder="e.g. cloud-devops"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Category</label>
                <select
                  value={editing.category}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      category: e.target.value as ServiceDetail['category'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="Educational Technology">Educational Technology</option>
                  <option value="Artificial Intelligence">Artificial Intelligence</option>
                  <option value="Core Engineering">Core Engineering</option>
                  <option value="Growth & Marketing">Growth &amp; Marketing</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Icon</label>
                  <select
                    value={editing.iconName}
                    onChange={(e) => setEditing({ ...editing, iconName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    {['GraduationCap', 'Bot', 'Cpu', 'Globe', 'Smartphone', 'Share2', 'Search', 'TrendingUp'].map(
                      (ic) => (
                        <option key={ic} value={ic}>
                          {ic}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Order</label>
                  <input
                    type="number"
                    value={editing.order ?? 1}
                    onChange={(e) => setEditing({ ...editing, order: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">Tagline *</label>
              <input
                type="text"
                required
                value={editing.tagline}
                onChange={(e) => setEditing({ ...editing, tagline: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">Overview *</label>
              <textarea
                rows={3}
                required
                value={editing.overview}
                onChange={(e) => setEditing({ ...editing, overview: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Target Audience
                </label>
                <input
                  type="text"
                  value={editing.audience}
                  onChange={(e) => setEditing({ ...editing, audience: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Recommended For (comma separated)
                </label>
                <input
                  type="text"
                  value={recText}
                  onChange={(e) => setRecText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Benefits (one per line)
                </label>
                <textarea
                  rows={4}
                  value={benefitsText}
                  onChange={(e) => setBenefitsText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Rollout Process (one step per line)
                </label>
                <textarea
                  rows={4}
                  value={processText}
                  onChange={(e) => setProcessText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">
                Key Features (`Title | Description` per line)
              </label>
              <textarea
                rows={3}
                value={featuresText}
                onChange={(e) => setFeaturesText(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.published !== false}
                  onChange={(e) => setEditing({ ...editing, published: e.target.checked })}
                />
                <span>Published on Public Site</span>
              </label>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Service'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

interface PortfolioAdminProps {
  studies: CaseStudy[];
  onSaveStudy?: (study: CaseStudy, isNew: boolean) => Promise<void>;
  onDeleteStudy?: (study: CaseStudy) => Promise<void>;
  onUploadBanner?: (file: File, caseId: string) => Promise<string>;
}

const EMPTY_STUDY: CaseStudy = {
  id: '',
  serviceId: 'college-erp',
  title: '',
  client: '',
  location: 'Bhubaneswar, Odisha',
  category: 'Educational Technology',
  summary: '',
  metrics: [{ label: 'Efficiency Gain', value: '95%' }],
  technologies: ['React', 'Firebase'],
  image: '',
  order: 5,
  published: true,
};

export const AdminPortfolioView: React.FC<PortfolioAdminProps> = ({
  studies,
  onSaveStudy,
  onDeleteStudy,
  onUploadBanner,
}) => {
  const [editing, setEditing] = useState<CaseStudy | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [metricsText, setMetricsText] = useState('');
  const [techText, setTechText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const canEdit = Boolean(onSaveStudy);
  const sorted = [...studies].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

  const openEditor = (study: CaseStudy, createNew: boolean) => {
    setIsNew(createNew);
    setEditing({ ...study });
    setUploadError('');
    setMetricsText((study.metrics || []).map((m) => `${m.label} | ${m.value}`).join('\n'));
    setTechText((study.technologies || []).join(', '));
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing || !onUploadBanner) return;
    setUploading(true);
    setUploadError('');
    try {
      const targetId = editing.id.trim() || `case-${Date.now()}`;
      const url = await onUploadBanner(file, targetId);
      setEditing({ ...editing, id: editing.id || targetId, image: url });
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !onSaveStudy) return;
    setSaving(true);
    try {
      const id = editing.id.trim() || `case-${Date.now()}`;
      const parsedMetrics = metricsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const [label, value] = l.split('|');
          return { label: (label || '').trim(), value: (value || '').trim() };
        });

      await onSaveStudy(
        {
          ...editing,
          id,
          metrics: parsedMetrics,
          technologies: techText.split(',').map((t) => t.trim()).filter(Boolean),
        },
        isNew
      );
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white">Portfolio &amp; Case Studies (Media + Firestore)</h3>
          <p className="text-xs text-slate-400">
            Upload project banners to Secure Media Storage and publish client impact metrics.
          </p>
        </div>
        {canEdit ? (
          <button
            type="button"
            onClick={() => openEditor({ ...EMPTY_STUDY, order: sorted.length + 1 }, true)}
            className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Case Study</span>
          </button>
        ) : (
          <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-300">
            Read-Only View
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sorted.map((study) => {
          const safeImageUrl = toSafeMediaUrl(study.image);
          return (
            <div
              key={study.id}
              className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden flex flex-col justify-between text-xs"
            >
              <div>
                <div className="h-36 bg-slate-950 relative overflow-hidden">
                  {safeImageUrl && (
                    <img
                      src={safeImageUrl}
                      alt={study.title}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  )}
                </div>
                <div className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>{study.category} · {study.location}</span>
                    <span className={study.published !== false ? 'text-emerald-400 font-semibold' : 'text-amber-400'}>
                      {study.published !== false ? 'Published' : 'Draft'}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-white">{study.title}</div>
                  <div className="text-slate-400">{study.client}</div>
                </div>
              </div>
              <div className="px-4 pb-4 flex items-center justify-end gap-2">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openEditor(study, false)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold cursor-pointer"
                  >
                    Edit
                  </button>
                )}
                {onDeleteStudy && (
                  <button
                    type="button"
                    onClick={() => onDeleteStudy(study)}
                    aria-label={`Delete case study ${study.title}`}
                    className="p-1.5 rounded-lg bg-rose-950/40 text-rose-300 border border-rose-500/30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <form
            onSubmit={handleSave}
            className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-slate-700 p-4 sm:p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-white truncate">
                {isNew ? 'Add Case Study' : `Edit · ${editing.title}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Case Study ID</label>
                <input
                  type="text"
                  disabled={!isNew}
                  value={editing.id}
                  onChange={(e) => setEditing({ ...editing, id: e.target.value })}
                  placeholder="e.g. case-5"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Linked Service</label>
                <select
                  value={editing.serviceId}
                  onChange={(e) => setEditing({ ...editing, serviceId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="college-erp">college-erp</option>
                  <option value="ai-chatbots">ai-chatbots</option>
                  <option value="custom-software">custom-software</option>
                  <option value="web-development">web-development</option>
                  <option value="app-development">app-development</option>
                  <option value="digital-marketing">digital-marketing</option>
                  <option value="seo-services">seo-services</option>
                  <option value="social-media">social-media</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Client Name *</label>
                <input
                  type="text"
                  required
                  value={editing.client}
                  onChange={(e) => setEditing({ ...editing, client: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Location</label>
                <input
                  type="text"
                  value={editing.location}
                  onChange={(e) => setEditing({ ...editing, location: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Category</label>
                <input
                  type="text"
                  required
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">
                Banner Image (Upload Image or paste URL) *
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  required
                  value={editing.image}
                  onChange={(e) => setEditing({ ...editing, image: e.target.value })}
                  placeholder="https://..."
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
                {onUploadBanner && (
                  <label className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageFile}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
              {uploadError && <p className="text-rose-400 mt-1">{uploadError}</p>}
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">Summary *</label>
              <textarea
                rows={3}
                required
                value={editing.summary}
                onChange={(e) => setEditing({ ...editing, summary: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Metrics (`Label | Value` per line)
                </label>
                <textarea
                  rows={3}
                  value={metricsText}
                  onChange={(e) => setMetricsText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Technologies (comma separated)
                </label>
                <textarea
                  rows={3}
                  value={techText}
                  onChange={(e) => setTechText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.published !== false}
                  onChange={(e) => setEditing({ ...editing, published: e.target.checked })}
                />
                <span>Published</span>
              </label>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 text-slate-400 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Case Study'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
