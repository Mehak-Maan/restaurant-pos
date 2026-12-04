import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { api } from '../api';
import Button from './Button.jsx';
import Modal from './Modal.jsx';
import { ErrorBanner, SuccessBanner } from './Status.jsx';

function PasswordInput({ id, label, value, onChange, show, onToggleShow, placeholder }) {
  return (
    <div>
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-[var(--pos-muted)] mb-1.5"
      >
        {label}
        <span className="text-[#DC2626] ml-0.5">*</span>
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          required
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-sm sm:text-base text-[var(--pos-text)] placeholder:text-[var(--pos-muted)] focus:outline-none focus:ring-2 focus:ring-[#EA580C] focus:border-[#EA580C] focus:bg-[var(--pos-card)] transition duration-150"
        />
        <button
          type="button"
          onClick={onToggleShow}
          aria-label={show ? 'Hide password' : 'Show password'}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-[var(--pos-muted)] hover:text-[var(--pos-text)] cursor-pointer"
        >
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}

export default function ChangePasswordModal({ open, onClose }) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!open) return;
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowOld(false);
    setShowNew(false);
    setShowConfirm(false);
    setError('');
    setSuccess('');
  }, [open]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!oldPassword) {
      setError('Current password is required.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    try {
      setSaving(true);
      await api.changePassword(oldPassword, newPassword);
      setSuccess('Password changed successfully.');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err.message || 'Failed to change password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Change My Password"
      subtitle="Update your account login password"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button type="submit" form="change-my-password-form" disabled={saving}>
            <KeyRound className="w-4 h-4" />
            {saving ? 'Updating...' : 'Update Password'}
          </Button>
        </>
      }
    >
      <form
        id="change-my-password-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <ErrorBanner message={error} />
        <SuccessBanner message={success} />

        <PasswordInput
          id="cp-old"
          label="Current Password"
          value={oldPassword}
          onChange={(e) => setOldPassword(e.target.value)}
          show={showOld}
          onToggleShow={() => setShowOld((v) => !v)}
          placeholder="Enter current password"
        />

        <PasswordInput
          id="cp-new"
          label="New Password (min 6 characters)"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          show={showNew}
          onToggleShow={() => setShowNew((v) => !v)}
          placeholder="Minimum 6 characters"
        />

        <PasswordInput
          id="cp-confirm"
          label="Confirm New Password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          show={showConfirm}
          onToggleShow={() => setShowConfirm((v) => !v)}
          placeholder="Re-enter new password"
        />
      </form>
    </Modal>
  );
}
