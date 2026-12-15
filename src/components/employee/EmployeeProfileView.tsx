import React, { useState } from 'react';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  Calendar,
  CreditCard,
  Edit3,
  HeartPulse,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { EmployeeRecord, ProfileUpdateRequest } from '../../types/index.ts';
import { formatJoiningCalendarDate } from '../../utils/accountProfileLogic.ts';
import {
  maskBankAccountNumber,
  validateProfileUpdateForm,
} from '../../utils/employeePortalLogic.ts';
import { formatIstShortDate } from '../../utils/hrLogic.ts';
import { EmployeeAvatar, StatusChip } from './EmployeeSharedUi.tsx';

interface EmployeeProfileViewProps {
  employee: EmployeeRecord;
  photoURL?: string | null;
  profileRequests: ProfileUpdateRequest[];
  onSubmitProfileUpdate: (input: {
    phone?: string;
    address?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    bankAccountHolder?: string;
    bankName?: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    note: string;
  }) => Promise<void>;
  onCancelProfileUpdate: (reqId: string) => Promise<void>;
  onSendPasswordReset: () => Promise<void>;
}

export const EmployeeProfileView: React.FC<EmployeeProfileViewProps> = ({
  employee,
  photoURL,
  profileRequests,
  onSubmitProfileUpdate,
  onCancelProfileUpdate,
  onSendPasswordReset,
}) => {
  const [showEditForm, setShowEditForm] = useState(false);
  const [phone, setPhone] = useState(employee.phone || '');
  const [address, setAddress] = useState(employee.address || '');
  const [emergencyContactName, setEmergencyContactName] = useState(
    employee.emergencyContactName || ''
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    employee.emergencyContactPhone || ''
  );
  const [bankAccountHolder, setBankAccountHolder] = useState(employee.bankAccountHolder || '');
  const [bankName, setBankName] = useState(employee.bankName || '');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState(employee.bankIfsc || '');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const details = [
    { label: 'Employee ID', value: employee.employeeId, icon: BadgeCheck },
    { label: 'Work Email', value: employee.email, icon: Mail },
    { label: 'Phone Number', value: employee.phone, icon: Phone },
    { label: 'Department', value: employee.department, icon: Building2 },
    { label: 'Designation', value: employee.designation, icon: Briefcase },
    {
      label: 'Joining Date',
      value: formatJoiningCalendarDate(employee.joiningDate),
      icon: Calendar,
    },
  ];

  const handleSubmitUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      phone: phone.trim() !== (employee.phone || '').trim() ? phone.trim() : undefined,
      address: address.trim() !== (employee.address || '').trim() ? address.trim() : undefined,
      emergencyContactName:
        emergencyContactName.trim() !== (employee.emergencyContactName || '').trim()
          ? emergencyContactName.trim()
          : undefined,
      emergencyContactPhone:
        emergencyContactPhone.trim() !== (employee.emergencyContactPhone || '').trim()
          ? emergencyContactPhone.trim()
          : undefined,
      bankAccountHolder:
        bankAccountHolder.trim() !== (employee.bankAccountHolder || '').trim()
          ? bankAccountHolder.trim()
          : undefined,
      bankName: bankName.trim() !== (employee.bankName || '').trim() ? bankName.trim() : undefined,
      bankAccountNumber: bankAccountNumber.trim() || undefined,
      bankIfsc: bankIfsc.trim() !== (employee.bankIfsc || '').trim() ? bankIfsc.trim() : undefined,
      note,
    };

    const check = validateProfileUpdateForm(payload);
    if (!check.isValid) {
      setErrors(check.errors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await onSubmitProfileUpdate(payload);
      setNote('');
      setBankAccountNumber('');
      setShowEditForm(false);
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordReset = async () => {
    setSendingReset(true);
    try {
      await onSendPasswordReset();
    } finally {
      setSendingReset(false);
    }
  };

  const handleCancelReq = async (reqId: string) => {
    setCancellingId(reqId);
    try {
      await onCancelProfileUpdate(reqId);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">
            My Profile &amp; Security
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Your employment record, private emergency/bank details, and password security.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrors({});
            setShowEditForm((v) => !v);
          }}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>{showEditForm ? 'Close Update Form' : 'Request Profile / Bank Update'}</span>
        </button>
      </div>

      {/* Update Request Form */}
      {showEditForm && (
        <form
          onSubmit={handleSubmitUpdate}
          noValidate
          className="rounded-2xl bg-slate-900 border border-blue-500/40 p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">Request Personal or Bank Detail Update</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Changes are reviewed by HR before updating your official payroll profile.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowEditForm(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Close update form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {errors.form ? <p className="text-xs text-rose-400">{errors.form}</p> : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-phone" className="block text-xs font-semibold text-slate-300 mb-1">
                Phone Number
              </label>
              <input
                id="prof-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
              {errors.phone ? <p className="text-xs text-rose-400 mt-1">{errors.phone}</p> : null}
            </div>

            <div>
              <label htmlFor="prof-address" className="block text-xs font-semibold text-slate-300 mb-1">
                Residential Address
              </label>
              <input
                id="prof-address"
                type="text"
                maxLength={400}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="City, State, PIN"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
            </div>

            <div>
              <label htmlFor="prof-em-name" className="block text-xs font-semibold text-slate-300 mb-1">
                Emergency Contact Name
              </label>
              <input
                id="prof-em-name"
                type="text"
                maxLength={120}
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
                placeholder="Parent / Spouse / Guardian"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
            </div>

            <div>
              <label htmlFor="prof-em-phone" className="block text-xs font-semibold text-slate-300 mb-1">
                Emergency Contact Phone
              </label>
              <input
                id="prof-em-phone"
                type="tel"
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
              {errors.emergencyContactPhone ? (
                <p className="text-xs text-rose-400 mt-1">{errors.emergencyContactPhone}</p>
              ) : null}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-400">
              Salary Bank Account Details (Private)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prof-bank-holder" className="block text-xs font-semibold text-slate-300 mb-1">
                  Account Holder Name
                </label>
                <input
                  id="prof-bank-holder"
                  type="text"
                  maxLength={160}
                  value={bankAccountHolder}
                  onChange={(e) => setBankAccountHolder(e.target.value)}
                  placeholder="As printed on bank passbook"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
              </div>
              <div>
                <label htmlFor="prof-bank-name" className="block text-xs font-semibold text-slate-300 mb-1">
                  Bank Name
                </label>
                <input
                  id="prof-bank-name"
                  type="text"
                  maxLength={120}
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="e.g., State Bank of India, HDFC"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
              </div>
              <div>
                <label htmlFor="prof-bank-acc" className="block text-xs font-semibold text-slate-300 mb-1">
                  New Account Number (leave blank to keep current)
                </label>
                <input
                  id="prof-bank-acc"
                  type="text"
                  inputMode="numeric"
                  maxLength={24}
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="9 to 18 digits"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
                {errors.bankAccountNumber ? (
                  <p className="text-xs text-rose-400 mt-1">{errors.bankAccountNumber}</p>
                ) : null}
              </div>
              <div>
                <label htmlFor="prof-bank-ifsc" className="block text-xs font-semibold text-slate-300 mb-1">
                  IFSC Code
                </label>
                <input
                  id="prof-bank-ifsc"
                  type="text"
                  maxLength={11}
                  value={bankIfsc}
                  onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                  placeholder="e.g., SBIN0001234"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white uppercase font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
                {errors.bankIfsc ? (
                  <p className="text-xs text-rose-400 mt-1">{errors.bankIfsc}</p>
                ) : null}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="prof-note" className="block text-xs font-semibold text-slate-300 mb-1">
              Note for HR *
            </label>
            <input
              id="prof-note"
              type="text"
              maxLength={400}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Updated residential address and emergency contact"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
            {errors.note ? <p className="text-xs text-rose-400 mt-1">{errors.note}</p> : null}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{saving ? 'Submitting...' : 'Submit Update Request'}</span>
          </button>
        </form>
      )}

      {/* Main Profile Card */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-6 border-b border-slate-800">
          <EmployeeAvatar
            fullName={employee.fullName}
            photoURL={photoURL}
            seed={employee.employeeId}
            size="lg"
          />
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl font-extrabold text-white">{employee.fullName}</h2>
              <StatusChip status={employee.active ? 'active' : 'inactive'} />
            </div>
            <p className="text-sm text-slate-300">
              {employee.designation} · {employee.department}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {details.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="rounded-xl bg-slate-950 border border-slate-800 p-4 flex items-start gap-3"
              >
                <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/25 flex items-center justify-center text-blue-400 shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] font-medium text-slate-400">{item.label}</dt>
                  <dd className="text-sm font-semibold text-white mt-0.5 break-words">
                    {item.value || '—'}
                  </dd>
                </div>
              </div>
            );
          })}
        </dl>

        {/* Private Personal & Bank Section */}
        <div className="pt-4 border-t border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
              <MapPin className="w-4 h-4 text-blue-400" />
              <span>Address &amp; Emergency Contact</span>
            </div>
            <div className="space-y-2 text-xs">
              <div>
                <p className="text-slate-400">Address</p>
                <p className="text-white font-medium mt-0.5">
                  {employee.address || 'Not provided yet'}
                </p>
              </div>
              <div className="flex items-start gap-2 pt-1">
                <HeartPulse className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-slate-400">Emergency Contact</p>
                  <p className="text-white font-medium mt-0.5">
                    {employee.emergencyContactName || 'Not provided'}
                    {employee.emergencyContactPhone ? ` · ${employee.emergencyContactPhone}` : ''}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                <CreditCard className="w-4 h-4 text-emerald-400" />
                <span>Salary Bank Details</span>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                <ShieldCheck className="w-3 h-3" /> Private
              </span>
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Account Holder</span>
                <span className="text-white font-semibold">
                  {employee.bankAccountHolder || 'Not provided'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Bank Name</span>
                <span className="text-white font-semibold">
                  {employee.bankName || 'Not provided'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Account No.</span>
                <span className="text-white font-mono font-semibold tabular-nums">
                  {maskBankAccountNumber(employee.bankAccountNumber)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">IFSC Code</span>
                <span className="text-white font-mono font-semibold">
                  {employee.bankIfsc || '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Account Security & Password Reset */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">Password &amp; Account Security</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Need to change your login password? We will send a secure reset link to{' '}
              <strong className="text-slate-200">{employee.email}</strong>.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={sendingReset}
          onClick={handlePasswordReset}
          className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
        >
          {sendingReset ? 'Sending link...' : 'Send Password Reset Email'}
        </button>
      </section>

      {/* Profile Update Requests History */}
      {profileRequests.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-white">
            My Profile Update Requests ({profileRequests.length})
          </h2>
          <div className="space-y-2.5">
            {profileRequests.slice(0, 6).map((req) => (
              <div
                key={req.id}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-white">
                      {formatIstShortDate(req.createdAt.slice(0, 10))}
                    </span>
                    <StatusChip status={req.status} />
                  </div>
                  <p className="text-xs text-slate-300">{req.note}</p>
                  {req.reviewNote ? (
                    <p className="text-xs text-blue-300 bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5">
                      <strong>HR note:</strong> {req.reviewNote}
                    </p>
                  ) : null}
                </div>

                {req.status === 'pending' && (
                  <button
                    type="button"
                    disabled={cancellingId === req.id}
                    onClick={() => handleCancelReq(req.id)}
                    className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer shrink-0"
                  >
                    <XCircle className="w-3.5 h-3.5 text-rose-400" />
                    <span>{cancellingId === req.id ? 'Cancelling...' : 'Cancel'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
