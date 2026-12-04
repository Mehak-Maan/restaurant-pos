import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../api';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Input,
  LoadingSkeleton,
  Modal,
  PageHeader,
  Select,
  Table,
  useToast,
} from '../../components';

export default function UsersPage({ currentUser }) {
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Search & filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Add / Edit User modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userForm, setUserForm] = useState({
    id: null,
    name: '',
    username: '',
    password: '',
    role: 'cashier',
    is_active: true,
  });
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [userFormError, setUserFormError] = useState('');
  const [savingUser, setSavingUser] = useState(false);

  // Reset Password modal
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');
  const [showResetPw, setShowResetPw] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSaving, setResetSaving] = useState(false);

  // Remove User confirmation modal
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removeError, setRemoveError] = useState('');
  const [removing, setRemoving] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');
      const list = await api.getUsers();
      setUsers(Array.isArray(list) ? list : []);
    } catch (err) {
      setLoadError(err.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const activeAdminCount = useMemo(
    () => users.filter((u) => u.role === 'admin' && u.is_active).length,
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (statusFilter === 'active' && !u.is_active) return false;
      if (statusFilter === 'deactivated' && u.is_active) return false;
      if (q) {
        const hay = `${u.name || ''} ${u.username || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, search, roleFilter, statusFilter]);

  const isSelf = (u) => currentUser && Number(u.id) === Number(currentUser.id);
  const isLastActiveAdmin = (u) =>
    u.role === 'admin' && u.is_active && activeAdminCount <= 1;

  const openAddModal = () => {
    setUserForm({
      id: null,
      name: '',
      username: '',
      password: '',
      role: 'cashier',
      is_active: true,
    });
    setShowAddPassword(false);
    setUserFormError('');
    setUserModalOpen(true);
  };

  const openEditModal = (u) => {
    setUserForm({
      id: u.id,
      name: u.name || '',
      username: u.username || '',
      password: '',
      role: u.role || 'cashier',
      is_active: Boolean(u.is_active),
    });
    setUserFormError('');
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setUserFormError('');

    const cleanUsername = userForm.username.trim().toLowerCase();
    if (!userForm.name.trim() || !cleanUsername) {
      setUserFormError('Name and username are required.');
      return;
    }

    if (userForm.id) {
      try {
        setSavingUser(true);
        await api.updateUser(userForm.id, {
          name: userForm.name.trim(),
          username: cleanUsername,
          role: userForm.role,
          is_active: userForm.is_active,
        });
        setUserModalOpen(false);
        toast.success(`Updated user "${userForm.name.trim()}".`);
        await loadUsers();
      } catch (err) {
        setUserFormError(err.message || 'Failed to update user');
        toast.error(err.message || 'Failed to update user');
      } finally {
        setSavingUser(false);
      }
      return;
    }

    if (userForm.password.length < 8) {
      setUserFormError('Password must be at least 8 characters.');
      return;
    }

    try {
      setSavingUser(true);
      await api.createUser({
        name: userForm.name.trim(),
        username: cleanUsername,
        password: userForm.password,
        role: userForm.role,
      });
      setUserModalOpen(false);
      toast.success(`Created user "${userForm.name.trim()}".`);
      await loadUsers();
    } catch (err) {
      setUserFormError(err.message || 'Failed to create user');
      toast.error(err.message || 'Failed to create user');
    } finally {
      setSavingUser(false);
    }
  };

  const openResetModal = (u) => {
    setResetTarget(u);
    setResetPassword('');
    setResetConfirm('');
    setShowResetPw(false);
    setShowResetConfirm(false);
    setResetError('');
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError('');

    if (resetPassword.length < 8) {
      setResetError('New password must be at least 8 characters.');
      return;
    }
    if (resetPassword !== resetConfirm) {
      setResetError('New password and confirmation do not match.');
      return;
    }

    try {
      setResetSaving(true);
      await api.resetUserPassword(resetTarget.id, resetPassword);
      toast.success(`Password reset for "${resetTarget.username}".`);
      setResetTarget(null);
    } catch (err) {
      setResetError(err.message || 'Failed to reset password');
      toast.error(err.message || 'Failed to reset password');
    } finally {
      setResetSaving(false);
    }
  };

  const handleOpenRemove = (u) => {
    if (isSelf(u)) {
      toast.error('You cannot remove your own currently logged-in account.');
      return;
    }
    if (isLastActiveAdmin(u)) {
      toast.error('Cannot remove the last active admin account.');
      return;
    }
    setRemoveError('');
    setRemoveTarget(u);
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    setRemoveError('');
    try {
      setRemoving(true);
      const res = await api.deleteUser(removeTarget.id);
      if (res?.deleted) {
        toast.success(`Deleted user "${removeTarget.name}" (had no orders).`);
      } else if (res?.deactivated) {
        toast.success(
          `Deactivated "${removeTarget.name}" — existing sales history still keeps their name.`
        );
      } else {
        toast.success(`Updated user "${removeTarget.name}".`);
      }
      setRemoveTarget(null);
      await loadUsers();
    } catch (err) {
      setRemoveError(err.message || 'Failed to remove user');
      toast.error(err.message || 'Failed to remove user');
    } finally {
      setRemoving(false);
    }
  };

  if (loading) {
    return (
      <div>
        <PageHeader title="Users" subtitle="Manage admin and cashier accounts" />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Users"
        subtitle="Create staff logins, edit details, reset passwords, or remove cashiers"
        actions={
          <Button variant="primary" onClick={openAddModal}>
            <Plus className="w-4 h-4" />
            Add User
          </Button>
        }
      />

      {activeAdminCount <= 1 && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-4 py-3 text-sm font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2.5"
        >
          <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0" />
          <span>
            Create a second admin account so you can recover if one password is forgotten.
          </span>
        </div>
      )}

      <ErrorBanner message={loadError} onRetry={loadUsers} />

      {/* Search & Filters */}
      <Card bodyClassName="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--pos-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or username..."
              className="w-full h-11 pl-10 pr-9 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-sm text-[var(--pos-text)] placeholder:text-[var(--pos-muted)] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--pos-muted)] hover:text-[var(--pos-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <Select
            id="users-role-filter"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
          >
            <option value="">All Roles</option>
            <option value="admin">Admin</option>
            <option value="cashier">Cashier</option>
          </Select>

          <Select
            id="users-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="deactivated">Deactivated</option>
          </Select>
        </div>
      </Card>

      <Table
        columns={[
          {
            key: 'name',
            label: 'Name',
            render: (row) => (
              <div className="flex items-center gap-2">
                <span className="font-bold">{row.name}</span>
                {isSelf(row) && <Badge tone="orange">You</Badge>}
              </div>
            ),
          },
          {
            key: 'username',
            label: 'Username',
            render: (row) => (
              <code className="text-xs px-2 py-0.5 rounded bg-[var(--pos-surface)] border border-[var(--pos-border)]">
                {row.username}
              </code>
            ),
          },
          {
            key: 'role',
            label: 'Role',
            nowrap: true,
            render: (row) => (
              <Badge tone={row.role === 'admin' ? 'orange' : 'neutral'}>
                {row.role === 'admin' ? 'Admin' : 'Cashier'}
              </Badge>
            ),
          },
          {
            key: 'is_active',
            label: 'Status',
            nowrap: true,
            render: (row) => (
              <Badge tone={row.is_active ? 'success' : 'danger'}>
                {row.is_active ? 'Active' : 'Deactivated'}
              </Badge>
            ),
          },
          {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            nowrap: true,
            render: (row) => {
              const blockedRemove = isSelf(row) || isLastActiveAdmin(row);
              return (
                <div className="inline-flex items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openEditModal(row)}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openResetModal(row)}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Reset Password
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => handleOpenRemove(row)}
                    title={
                      isSelf(row)
                        ? 'Cannot remove your own account'
                        : isLastActiveAdmin(row)
                          ? 'Cannot remove the last active admin'
                          : 'Remove user'
                    }
                    className={blockedRemove ? 'opacity-50' : ''}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {row.role === 'cashier' ? 'Remove Cashier' : 'Remove'}
                  </Button>
                </div>
              );
            },
          },
        ]}
        data={filteredUsers}
        emptyTitle="No matching users"
        emptyDescription="Try clearing search or filters, or add a new user."
      />

      {/* Add / Edit User Modal */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={userForm.id ? 'Edit User' : 'Add User'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setUserModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="user-form" disabled={savingUser}>
              {savingUser
                ? 'Saving...'
                : userForm.id
                  ? 'Save Changes'
                  : 'Create User'}
            </Button>
          </>
        }
      >
        <form id="user-form" onSubmit={handleSaveUser} className="space-y-4">
          <ErrorBanner message={userFormError} />

          <Input
            id="user-name"
            label="Full Name"
            required
            autoFocus
            value={userForm.name}
            onChange={(e) => setUserForm((p) => ({ ...p, name: e.target.value }))}
            placeholder="e.g. Bilal Ahmed"
          />
          <Input
            id="user-username"
            label="Username"
            required
            value={userForm.username}
            onChange={(e) =>
              setUserForm((p) => ({
                ...p,
                username: e.target.value.toLowerCase(),
              }))
            }
            placeholder="e.g. cashier1"
          />

          {!userForm.id && (
            <div>
              <label
                htmlFor="user-password"
                className="block text-xs font-semibold text-[var(--pos-muted)] mb-1.5"
              >
                Password (min 8 characters)<span className="text-[#DC2626] ml-0.5">*</span>
              </label>
              <div className="relative">
                <input
                  id="user-password"
                  type={showAddPassword ? 'text' : 'password'}
                  required
                  value={userForm.password}
                  onChange={(e) =>
                    setUserForm((p) => ({ ...p, password: e.target.value }))
                  }
                  placeholder="Minimum 8 characters"
                  className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-sm text-[var(--pos-text)]"
                />
                <button
                  type="button"
                  onClick={() => setShowAddPassword((v) => !v)}
                  aria-label={showAddPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-[var(--pos-muted)] cursor-pointer"
                >
                  {showAddPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          )}

          <Select
            id="user-role"
            label="Role"
            value={userForm.role}
            onChange={(e) => setUserForm((p) => ({ ...p, role: e.target.value }))}
          >
            <option value="cashier">Cashier</option>
            <option value="admin">Admin</option>
          </Select>

          {userForm.id && (
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--pos-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={userForm.is_active}
                onChange={(e) =>
                  setUserForm((p) => ({ ...p, is_active: e.target.checked }))
                }
                className="w-4 h-4 accent-[#EA580C]"
              />
              <span>Active (can sign in)</span>
            </label>
          )}
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={`Reset Password: ${resetTarget?.name || ''}`}
        subtitle={`Username: ${resetTarget?.username || ''}`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetTarget(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="reset-password-form"
              disabled={resetSaving}
            >
              {resetSaving ? 'Resetting...' : 'Reset Password'}
            </Button>
          </>
        }
      >
        <form
          id="reset-password-form"
          onSubmit={handleResetPassword}
          className="space-y-4"
        >
          <ErrorBanner message={resetError} />

          <div>
            <label
              htmlFor="reset-pw"
              className="block text-xs font-semibold text-[var(--pos-muted)] mb-1.5"
            >
              New Password (min 8 characters)<span className="text-[#DC2626] ml-0.5">*</span>
            </label>
            <div className="relative">
              <input
                id="reset-pw"
                type={showResetPw ? 'text' : 'password'}
                required
                autoFocus
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-sm text-[var(--pos-text)]"
              />
              <button
                type="button"
                onClick={() => setShowResetPw((v) => !v)}
                aria-label={showResetPw ? 'Hide password' : 'Show password'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-[var(--pos-muted)] cursor-pointer"
              >
                {showResetPw ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="reset-pw-confirm"
              className="block text-xs font-semibold text-[var(--pos-muted)] mb-1.5"
            >
              Confirm New Password<span className="text-[#DC2626] ml-0.5">*</span>
            </label>
            <div className="relative">
              <input
                id="reset-pw-confirm"
                type={showResetConfirm ? 'text' : 'password'}
                required
                value={resetConfirm}
                onChange={(e) => setResetConfirm(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-sm text-[var(--pos-text)]"
              />
              <button
                type="button"
                onClick={() => setShowResetConfirm((v) => !v)}
                aria-label={showResetConfirm ? 'Hide password' : 'Show password'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-[var(--pos-muted)] cursor-pointer"
              >
                {showResetConfirm ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Remove User Confirmation Modal */}
      <Modal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title={`Remove ${removeTarget?.name || 'User'}?`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoveTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={removing}
              onClick={handleConfirmRemove}
            >
              {removing ? 'Removing...' : 'Confirm Remove'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <ErrorBanner message={removeError} />
          <p className="text-sm text-[var(--pos-text)]">
            If this user has no orders the account is deleted, otherwise it is
            deactivated and old sales keep the name.
          </p>
        </div>
      </Modal>
    </div>
  );
}
