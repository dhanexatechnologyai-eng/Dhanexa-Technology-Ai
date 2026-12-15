import React, { useEffect, useState } from 'react';
import {
  X,
  Settings,
  User,
  Bell,
  Globe,
  Moon,
  Sun,
  Shield,
  Save,
  CheckCircle2,
  Phone,
  Building,
  Mail,
  Server,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { UserSettings } from '../types/index.ts';
import { cleanPhoneNumber, isValidPhone, sanitizePhoneInput } from '../utils/leadValidation.ts';
import firebaseConfig from '../../firebase-applet-config.json';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  theme,
  onToggleTheme,
}) => {
  const { user, userProfile, isAdmin, updateUserSettings, updateUserProfile } = useAuth();

  const [activeTab, setActiveTab] = useState<'profile' | 'notifications' | 'regional' | 'admin'>('profile');
  const [displayName, setDisplayName] = useState(userProfile?.displayName || user?.displayName || '');
  const [phone, setPhone] = useState(sanitizePhoneInput(userProfile?.phone || ''));
  const [phoneError, setPhoneError] = useState('');
  const [organization, setOrganization] = useState(userProfile?.organization || '');
  const [designation, setDesignation] = useState(userProfile?.designation || '');

  const [settings, setSettings] = useState<UserSettings>({
    language: userProfile?.settings?.language || 'odia',
    theme: theme,
    emailNotifications: userProfile?.settings?.emailNotifications ?? true,
    whatsappAlerts: userProfile?.settings?.whatsappAlerts ?? true,
    productUpdates: userProfile?.settings?.productUpdates ?? true,
    timezone: userProfile?.settings?.timezone || 'Asia/Kolkata',
  });

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Sync local form fields whenever the modal opens or the signed-in user / profile updates
  useEffect(() => {
    if (!isOpen) return;
    setDisplayName(userProfile?.displayName || user?.displayName || '');
    setPhone(sanitizePhoneInput(userProfile?.phone || ''));
    setPhoneError('');
    setOrganization(userProfile?.organization || '');
    setDesignation(userProfile?.designation || '');
    setSettings({
      language: userProfile?.settings?.language || 'odia',
      theme,
      emailNotifications: userProfile?.settings?.emailNotifications ?? true,
      whatsappAlerts: userProfile?.settings?.whatsappAlerts ?? true,
      productUpdates: userProfile?.settings?.productUpdates ?? true,
      timezone: userProfile?.settings?.timezone || 'Asia/Kolkata',
    });
    setSavedSuccess(false);
  }, [isOpen, user?.uid, user?.displayName, userProfile, theme]);

  if (!isOpen) return null;

  const handleSave = async () => {
    if (phone.trim() && !isValidPhone(phone)) {
      setPhoneError('Please enter a valid 10-digit mobile number or leave it blank.');
      return;
    }
    setPhoneError('');
    setIsSaving(true);
    try {
      await updateUserProfile({
        displayName,
        phone: phone.trim() ? cleanPhoneNumber(phone) : '',
        organization,
        designation,
      });
      await updateUserSettings(settings);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err) {
      console.error('Failed to save settings:', err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden text-slate-100"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
      >
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-950/60">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Settings className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="settings-modal-title" className="text-lg sm:text-xl font-bold text-white">
                  Portal Settings &amp; Preferences
                </h2>
                {isAdmin && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                    Admin Access
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                Manage your institutional profile, notification preferences, and system parameters.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close Settings"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex px-4 sm:px-5 pt-3 border-b border-slate-800 bg-slate-950/40 overflow-x-auto text-xs font-bold gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`pb-3 px-3 border-b-2 flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'profile'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Profile &amp; Contact</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className={`pb-3 px-3 border-b-2 flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'notifications'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Bell className="w-4 h-4" />
            <span>Notifications</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('regional')}
            className={`pb-3 px-3 border-b-2 flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'regional'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Globe className="w-4 h-4" />
            <span>Language &amp; Region</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`pb-3 px-3 border-b-2 flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'admin'
                  ? 'border-emerald-400 text-emerald-400 font-extrabold'
                  : 'border-transparent text-emerald-400/70 hover:text-emerald-300'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>Admin Systems</span>
            </button>
          )}
        </div>

        {/* Tab Content Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-6">
          {savedSuccess && (
            <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Settings saved successfully to your cloud profile!</span>
            </div>
          )}

          {/* Tab 1: Profile & Contact */}
          {activeTab === 'profile' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name</label>
                  <div className="relative">
                    <User className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
                    <input
                      type="email"
                      disabled
                      value={user?.email || ''}
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-400 text-xs cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Phone / WhatsApp Number</label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={phone}
                      onChange={(e) => {
                        const capped = sanitizePhoneInput(e.target.value);
                        setPhone(capped);
                        if (phoneError && (!capped || capped.length === 10)) {
                          setPhoneError('');
                        }
                      }}
                      placeholder="10-digit number"
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  {phoneError && <p className="text-[11px] text-rose-400 mt-1">{phoneError}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">College / Organization</label>
                  <div className="relative">
                    <Building className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="e.g. Utkal Tech Institute"
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Designation / Role</label>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g. Principal / Dean / HOD Computer Science / Founder"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="pt-2">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {theme === 'dark' ? <Moon className="w-5 h-5 text-indigo-400" /> : <Sun className="w-5 h-5 text-amber-400" />}
                    <div>
                      <div className="text-xs font-bold text-white">Visual Appearance Mode</div>
                      <div className="text-[11px] text-slate-400">Switch between dark and high-contrast light theme</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    Current: {theme === 'dark' ? 'Dark' : 'Light'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Notifications */}
          {activeTab === 'notifications' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">Email Enquiry Updates</div>
                  <div className="text-[11px] text-slate-400">
                    Receive email notifications when Dhanexa engineers review or schedule your demo.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.emailNotifications}
                  onChange={(e) => setSettings({ ...settings, emailNotifications: e.target.checked })}
                  className="w-4 h-4 text-emerald-500 rounded focus:ring-emerald-500 cursor-pointer"
                />
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">WhatsApp Direct Alerts</div>
                  <div className="text-[11px] text-slate-400">
                    Receive instant calendar invites and attendance reports directly on your registered WhatsApp.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.whatsappAlerts}
                  onChange={(e) => setSettings({ ...settings, whatsappAlerts: e.target.checked })}
                  className="w-4 h-4 text-emerald-500 rounded focus:ring-emerald-500 cursor-pointer"
                />
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">ShristiAI Product &amp; Model Updates</div>
                  <div className="text-[11px] text-slate-400">
                    Early access notices for new Odia linguistic models and campus ERP releases.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.productUpdates}
                  onChange={(e) => setSettings({ ...settings, productUpdates: e.target.checked })}
                  className="w-4 h-4 text-emerald-500 rounded focus:ring-emerald-500 cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* Tab 3: Language & Regional */}
          {activeTab === 'regional' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Default Interface &amp; Copilot Language
                </label>
                <select
                  value={settings.language}
                  onChange={(e) => setSettings({ ...settings, language: e.target.value as any })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none focus:border-emerald-500"
                >
                  <option value="odia">ଓଡ଼ିଆ (Odia - Native Regional Language)</option>
                  <option value="english">English (Professional Campus Standard)</option>
                  <option value="hindi">हिंदी (Hindi)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Campus Timezone</label>
                <input
                  type="text"
                  value={settings.timezone}
                  disabled
                  className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-800 text-slate-400 text-xs cursor-not-allowed"
                />
                <span className="text-[11px] text-slate-500 mt-1 block">
                  Indian Standard Time (IST - Asia/Kolkata, UTC+05:30)
                </span>
              </div>
            </div>
          )}

          {/* Tab 4: Admin Systems (Verified Admin Diagnostics) */}
          {activeTab === 'admin' && isAdmin && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-950 border border-emerald-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-bold text-white">Database &amp; Storage Health</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                    Online (Firestore Enterprise)
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Database ID:{' '}
                  <span className="font-mono text-emerald-400 text-[10px]">
                    {firebaseConfig.firestoreDatabaseId || '(default)'}
                  </span>
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Admin Email Alert Recipient</span>
                  <span className="text-xs font-mono text-emerald-400 font-bold">{user?.email}</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  All new inquiries and demo requests submitted on the website are routed directly to this address.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Dhanexa Cloud WhatsApp Gateway</span>
                  <span className="text-[10px] font-bold text-emerald-400 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30">
                    Active v2.4
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Direct WhatsApp helpline dispatch: <span className="text-white font-medium">+91 82801 16812</span>
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between">
          <div className="text-[11px] text-slate-500">
            Changes are saved to your secure cloud profile.
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2 transition-all shadow-md shadow-emerald-500/20 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
