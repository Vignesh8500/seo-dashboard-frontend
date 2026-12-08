import { useEffect, useState } from 'react';
import { Trash2, Copy, Check, RefreshCw, KeyRound, Shield } from 'lucide-react';
import api from '../api';
import { useAuth, useToast } from '../hooks/useAppContexts';
import { errText } from '../utils/format';
import Badge from '../components/ui/Badge';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Modal from '../components/ui/Modal';
import { CardSkeleton } from '../components/ui/Skeleton';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

function generatePassword(length = 14) {
  const values = new Uint32Array(length);
  crypto.getRandomValues(values);
  return Array.from(values, v => ALPHABET[v % ALPHABET.length]).join('');
}

function ClientAccess({ user, clients, onSaved }) {
  const { toast } = useToast();
  const [all, setAll] = useState(user.allClients);
  const [ids, setIds] = useState(user.clientIds);
  const [busy, setBusy] = useState(false);

  const sameIds = ids.slice().sort().join() === user.clientIds.slice().sort().join();
  const dirty = all !== user.allClients || (!all && !sameIds);

  const toggle = id => setIds(list => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]));

  async function save() {
    setBusy(true);
    try {
      await api.put(`/api/users/${user.id}/access`, { allClients: all, clientIds: ids });
      toast(`Updated client access for "${user.username}".`, { type: 'success' });
      onSaved();
    } catch (err) {
      toast(errText(err, 'Could not save access.'), { type: 'error' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="why-box" style={{ marginTop: 10 }}>
      <div className="eyebrow" style={{ marginBottom: 6 }}>Client Permissions</div>
      <div className="controls-row" style={{ gap: 16 }}>
        <label className="check-row">
          <input type="radio" name={`access-${user.id}`} checked={all} onChange={() => setAll(true)} /> All clients
        </label>
        <label className="check-row">
          <input type="radio" name={`access-${user.id}`} checked={!all} onChange={() => setAll(false)} /> Only selected clients
        </label>
      </div>
      {!all && (
        <div className="access-list">
          {clients.length === 0 && <span className="muted-sm">No clients yet.</span>}
          {clients.map(c => (
            <label className="check-row" key={c.id}>
              <input type="checkbox" checked={ids.includes(c.id)} onChange={() => toggle(c.id)} /> {c.name}
            </label>
          ))}
          {ids.length === 0 && <span className="muted-sm">None selected: user will see no clients.</span>}
        </div>
      )}
      <div style={{ marginTop: 8 }}>
        <button type="button" className="btn btn-sm" disabled={busy || !dirty} onClick={save}>
          {busy ? 'Saving…' : 'Save access'}
        </button>
      </div>
    </div>
  );
}

export default function Users() {
  const { user: me } = useAuth();
  const { toast } = useToast();
  const [users, setUsers] = useState(null);
  const [clients, setClients] = useState([]);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({ username: '', password: '', role: 'user' });
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState(null);
  const [copied, setCopied] = useState(false);

  const [resetTarget, setResetTarget] = useState(null);
  const [resetPw, setResetPw] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  function load() {
    Promise.all([api.get('/api/users'), api.get('/api/clients')])
      .then(([u, c]) => {
        setUsers(u.data);
        setClients(c.data);
        setError(null);
      })
      .catch(err => setError(errText(err, 'Could not load users.')));
  }

  useEffect(load, []);

  async function handleCreate(e) {
    e.preventDefault();
    if (creating) return;
    setError(null);
    setCreated(null);
    setCreating(true);
    try {
      await api.post('/api/users', form);
      const uname = form.username.trim().toLowerCase();
      setCreated({ username: uname, password: form.password });
      setForm({ username: '', password: '', role: 'user' });
      toast(`Created account "${uname}".`, { type: 'success', title: 'User created' });
      load();
    } catch (err) {
      setError(errText(err, 'Could not create user.'));
    } finally {
      setCreating(false);
    }
  }

  async function handleReset(e) {
    e.preventDefault();
    if (!resetTarget || resetPw.length < 8) return;
    setResetBusy(true);
    try {
      await api.patch(`/api/users/${resetTarget.id}/password`, { password: resetPw });
      setCreated({ username: resetTarget.username, password: resetPw, reset: true });
      toast(`Password reset for "${resetTarget.username}".`, { type: 'success' });
      setResetTarget(null);
      setResetPw('');
    } catch (err) {
      toast(errText(err, 'Could not reset password.'), { type: 'error' });
    } finally {
      setResetBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await api.delete(`/api/users/${deleteTarget.id}`);
      toast(`Deleted user "${deleteTarget.username}".`, { type: 'success' });
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast(errText(err, 'Could not delete user.'), { type: 'error' });
    } finally {
      setDeleteBusy(false);
    }
  }

  async function copyCreds() {
    const text = `Login: ${window.location.origin}/login\nUsername: ${created.username}\nPassword: ${created.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast('Credentials copied to clipboard.', { type: 'success' });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('Could not copy automatically. Copy manually from the box.', { type: 'error' });
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Team &amp; Access</h2>
          <p className="subtitle">Manage team accounts, roles, and per-client viewing permissions</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {created && (
        <div className="alert alert-success">
          <strong>{created.reset ? 'Password reset' : 'Account created'}</strong> — copy these credentials now; the password is never shown again.
          <div className="cred-box">
            Login: {window.location.origin}/login<br />
            Username: {created.username}<br />
            Password: {created.password}
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={copyCreds}>
            {copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy details</>}
          </button>
        </div>
      )}

      <form className="panel" onSubmit={handleCreate} style={{ marginBottom: 16 }}>
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Create Team Account</h3>
            <p className="panel-subtitle">New regular users start with zero assigned clients until granted below.</p>
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>Username</label>
            <input
              required
              minLength={3}
              autoComplete="off"
              value={form.username}
              onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
              placeholder="e.g. priya"
            />
          </div>

          <div className="form-group">
            <label>Password</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                required
                minLength={8}
                type="text"
                autoComplete="new-password"
                style={{ flex: 1, minWidth: 0 }}
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                placeholder="At least 8 characters"
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                title="Generate strong password"
                onClick={() => setForm(f => ({ ...f, password: generatePassword() }))}
              >
                <RefreshCw size={14} />
              </button>
            </div>
          </div>

          <div className="form-group">
            <label>Role</label>
            <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>
              <option value="user">User</option>
              <option value="admin">Admin</option>
            </select>
          </div>
        </div>

        <button className="btn btn-sm" disabled={creating}>
          {creating ? <><span className="spinner" /> Creating…</> : 'Create user'}
        </button>
      </form>

      <div className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Active Accounts</h3>
            <p className="panel-subtitle">{users ? `${users.length} total accounts` : 'Loading accounts…'}</p>
          </div>
        </div>

        {!users && !error && <CardSkeleton height={140} />}

        {users?.map(u => {
          const isMe = u.username === me.username;
          return (
            <div className="user-block" key={u.id}>
              <div className="user-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="avatar-chip" style={{ width: 26, height: 26, fontSize: 11 }}>{u.username.slice(0, 2)}</span>
                  <span style={{ fontWeight: 600 }}>{u.username}</span>
                  <Badge tone={u.role === 'admin' ? 'accent' : 'neutral'}>
                    {u.role === 'admin' && <Shield size={10} />}
                    {u.role}
                  </Badge>
                  {isMe && <span className="muted-sm">(you)</span>}
                </div>

                <div className="user-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => { setResetTarget(u); setResetPw(''); }}
                  >
                    <KeyRound size={13} /> Reset password
                  </button>
                  {!isMe && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      title="Delete user"
                      onClick={() => setDeleteTarget(u)}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>

              {u.role !== 'admin' && (
                <ClientAccess
                  key={`${u.id}-${u.allClients}-${u.clientIds.join(',')}`}
                  user={u}
                  clients={clients}
                  onSaved={load}
                />
              )}
            </div>
          );
        })}
      </div>

      <Modal
        open={!!resetTarget}
        onClose={() => setResetTarget(null)}
        title={`Reset password for ${resetTarget?.username || ''}`}
        subtitle="Minimum 8 characters. Existing sessions remain active until expiry."
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setResetTarget(null)}>Cancel</button>
            <button type="submit" form="reset-pw-form" className="btn btn-sm" disabled={resetBusy || resetPw.length < 8}>
              {resetBusy ? 'Saving…' : 'Save password'}
            </button>
          </>
        }
      >
        <form id="reset-pw-form" onSubmit={handleReset}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>New password</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                required
                minLength={8}
                autoFocus
                type="text"
                autoComplete="new-password"
                value={resetPw}
                onChange={e => setResetPw(e.target.value)}
                placeholder="Enter or generate password"
              />
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setResetPw(generatePassword())}>
                <RefreshCw size={14} />
              </button>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        busy={deleteBusy}
        tone="danger"
        title="Delete user account"
        message={`Delete user "${deleteTarget?.username}"? They will be signed out immediately on their next request.`}
        confirmLabel="Delete user"
      />
    </div>
  );
}
