import { useCallback, useEffect, useState } from 'react';
import { Plus, Shield, UserCheck, UserX } from 'lucide-react';
import { api } from '../../api';
import {
  Badge,
  Button,
  ErrorBanner,
  Input,
  LoadingSkeleton,
  Modal,
  PageHeader,
  Select,
  SuccessBanner,
  Table,
} from '../../components';

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState(null);

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    username: '',
    password: '',
    role: 'cashier',
  });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const list = await api.getUsers();
      setUsers(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim() || !form.username.trim() || !form.password) {
      setFormError('Name, username, and password are required.');
      return;
    }
    if (form.password.length < 4) {
      setFormError('Password must be at least 4 characters.');
      return;
    }

    try {
      setSaving(true);
      await api.createUser({
        name: form.name.trim(),
        username: form.username.trim(),
        password: form.password,
        role: form.role,
      });
      setAddOpen(false);
      setForm({ name: '', username: '', password: '', role: 'cashier' });
      setSuccess('User created.');
      await loadUsers();
    } catch (err) {
      setFormError(err.message || 'Failed to create user');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRole = async (user) => {
    const nextRole = user.role === 'admin' ? 'cashier' : 'admin';
    try {
      setBusyId(user.id);
      setError('');
      await api.updateUser(user.id, { role: nextRole });
      setSuccess(`${user.name} role changed to ${nextRole}.`);
      await loadUsers();
    } catch (err) {
      setError(err.message || 'Failed to change role');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (user) => {
    const nextActive = !user.is_active;
    try {
      setBusyId(user.id);
      setError('');
      await api.updateUser(user.id, { is_active: nextActive });
      setSuccess(
        `${user.name} ${nextActive ? 'activated' : 'deactivated'}.`
      );
      await loadUsers();
    } catch (err) {
      setError(err.message || 'Failed to update user status');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div>
        <PageHeader title="Users" subtitle="Manage admin and cashier accounts" />
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Users"
        subtitle="Create staff logins, change roles (admin/cashier), and deactivate accounts"
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setForm({ name: '', username: '', password: '', role: 'cashier' });
              setFormError('');
              setAddOpen(true);
            }}
          >
            <Plus className="w-4 h-4" />
            Add User
          </Button>
        }
      />

      <ErrorBanner message={error} onRetry={loadUsers} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      <Table
        columns={[
          {
            key: 'name',
            label: 'Name',
            render: (row) => <span className="font-bold">{row.name}</span>,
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
                {row.is_active ? 'Active' : 'Inactive'}
              </Badge>
            ),
          },
          {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            nowrap: true,
            render: (row) => (
              <div className="inline-flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busyId === row.id}
                  onClick={() => handleToggleRole(row)}
                >
                  <Shield className="w-3.5 h-3.5" />
                  Make {row.role === 'admin' ? 'Cashier' : 'Admin'}
                </Button>
                <Button
                  variant={row.is_active ? 'danger' : 'success'}
                  size="sm"
                  disabled={busyId === row.id}
                  onClick={() => handleToggleActive(row)}
                >
                  {row.is_active ? (
                    <>
                      <UserX className="w-3.5 h-3.5" />
                      Deactivate
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-3.5 h-3.5" />
                      Activate
                    </>
                  )}
                </Button>
              </div>
            ),
          },
        ]}
        data={users}
        emptyTitle="No users found"
        emptyDescription="Add an admin or cashier account."
      />

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add User"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-user-form" disabled={saving}>
              {saving ? 'Creating...' : 'Create User'}
            </Button>
          </>
        }
      >
        <form id="add-user-form" onSubmit={handleCreateUser} className="space-y-4">
          <ErrorBanner message={formError} />

          <Input
            id="user-name"
            label="Full Name"
            required
            autoFocus
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            placeholder="e.g. Bilal Ahmed"
          />
          <Input
            id="user-username"
            label="Username"
            required
            value={form.username}
            onChange={(e) =>
              setForm((p) => ({ ...p, username: e.target.value }))
            }
            placeholder="e.g. bilal"
          />
          <Input
            id="user-password"
            label="Password"
            type="password"
            required
            value={form.password}
            onChange={(e) =>
              setForm((p) => ({ ...p, password: e.target.value }))
            }
            placeholder="Minimum 4 characters"
          />
          <Select
            id="user-role"
            label="Role"
            value={form.role}
            onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
          >
            <option value="cashier">Cashier</option>
            <option value="admin">Admin</option>
          </Select>
        </form>
      </Modal>
    </div>
  );
}
