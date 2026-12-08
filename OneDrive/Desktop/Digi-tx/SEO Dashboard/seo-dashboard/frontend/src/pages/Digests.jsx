import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Send, RefreshCw, Eye, Edit3, Trash2, Sparkles } from 'lucide-react';
import api from '../api';
import { useAuth, useToast } from '../hooks/useAppContexts';
import { formatDay, errText } from '../utils/format';
import Badge from '../components/ui/Badge';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import Tabs from '../components/ui/Tabs';
import { CardSkeleton } from '../components/ui/Skeleton';

const STATUS_LABEL = { draft: 'Draft', sending: 'Sending…', sent: 'Sent', failed: 'Needs retry', discarded: 'Discarded' };
const STATUS_TONE = { draft: 'accent', sending: 'warning', sent: 'good', failed: 'bad', discarded: 'neutral' };

const SEARCH_REGIONS = [
  ['ARE', 'UAE (ARE)'],
  ['ALL', 'All countries (Global)'],
  ['USA', 'United States (USA)'],
  ['GBR', 'United Kingdom (GBR)'],
  ['SAU', 'Saudi Arabia (SAU)'],
  ['IND', 'India (IND)'],
];

const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
};

function Toggle({ checked, onChange, disabled, label }) {
  return (
    <label className="switch-row">
      <span className="switch">
        <input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
        <span className="switch-track" />
      </span>
      <span>{label}</span>
    </label>
  );
}

function DeliveryTag({ name, info }) {
  if (!info?.status) return null;
  const ok = info.status === 'sent';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
      <Badge tone={ok ? 'good' : 'bad'}>{ok ? '✓' : '!'} {name} {ok ? 'sent' : 'failed'}</Badge>
      {info.at && <span className="muted-sm">{new Date(info.at).toLocaleString()}</span>}
      {info.error && <span className="muted-sm" style={{ color: 'var(--error)' }}>{info.error}</span>}
    </div>
  );
}

function renderInlineFormatted(text) {
  const tokens = String(text).split(/(\*\*[^*]+\*\*|https?:\/\/[^\s<>"',;)]+)/g);
  return tokens.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={i} className="semi-bold">{part.slice(2, -2)}</strong>;
    }
    if (/^https?:\/\//.test(part)) {
      return <a key={i} href={part} target="_blank" rel="noreferrer">{part}</a>;
    }
    return <span key={i}>{part}</span>;
  });
}

function FormattedEmailPreview({ body }) {
  const SECTION_RE = /^(Work completed|UAE organic search|Organic search|[A-Z]{2,3} organic search|What changed|Next week|Next month|View dashboard):(.*)$/i;
  const lines = String(body || '').split(/\r?\n/);
  return (
    <div className="email-preview-box">
      {lines.map((raw, idx) => {
        const trimmed = raw.trim();
        if (!trimmed) return <div key={idx} style={{ height: 8 }} />;
        const sec = trimmed.match(SECTION_RE);
        if (sec) {
          return (
            <p key={idx} className="email-preview-line">
              <strong className="semi-bold">{sec[1]}:</strong>{' '}
              {renderInlineFormatted(sec[2].trim())}
            </p>
          );
        }
        return <p key={idx} className="email-preview-line">{renderInlineFormatted(trimmed)}</p>;
      })}
    </div>
  );
}

function DigestCard({ digest, isAdmin, testing, testEmail, testSlack, onChanged }) {
  const { toast } = useToast();
  const editable = digest.status === 'draft' || digest.status === 'failed';
  const [slackText, setSlackText] = useState(digest.slackText || '');
  const [emailSubject, setEmailSubject] = useState(digest.emailSubject || '');
  const [emailBody, setEmailBody] = useState(digest.emailBody || '');
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirmState, setConfirmState] = useState(null);

  const reportType = digest.reportType || (String(digest.weekKey || '').startsWith('monthly-') ? 'monthly' : 'weekly');

  const dirty =
    slackText !== (digest.slackText || '') ||
    emailSubject !== (digest.emailSubject || '') ||
    emailBody !== (digest.emailBody || '');

  const save = () => api.patch(`/api/digests/${digest.id}`, { slackText, emailSubject, emailBody });

  async function run(action) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      const msg = errText(err);
      setError(msg);
      toast(msg, { type: 'error', title: 'Action failed' });
    } finally {
      setBusy(false);
    }
  }

  const targets = [
    digest.slackConfigured ? 'Slack' : null,
    digest.emailCount > 0 ? `${digest.emailCount} client email recipient${digest.emailCount > 1 ? 's' : ''}` : null,
  ].filter(Boolean);

  function sendTest() {
    if (!testEmail.trim() && !testSlack) {
      setError('Enter a test email address in the Testing panel above, or tick the Slack option.');
      return;
    }
    run(async () => {
      if (dirty) { await save(); await onChanged(); }
      const res = await api.post(`/api/digests/${digest.id}/test-send`, { email: testEmail.trim(), slack: testSlack });
      const parts = Object.entries(res.data).map(([k, v]) => `${k}: ${v}`);
      toast(`Test for ${digest.clientName} → ${parts.join(', ')}`, { type: 'success', title: 'Test sent' });
    });
  }

  async function executeConfirmed() {
    const kind = confirmState;
    setConfirmState(null);
    if (kind === 'approve') {
      await run(async () => {
        if (dirty) await save();
        const res = await api.post(`/api/digests/${digest.id}/approve`, {});
        toast(
          res.data.status === 'sent' ? `Report sent for ${digest.clientName}.` : `Some channels failed for ${digest.clientName}.`,
          { type: res.data.status === 'sent' ? 'success' : 'error', title: 'Client delivery' }
        );
        await onChanged();
      });
    } else if (kind === 'team') {
      await run(async () => {
        if (dirty) await save();
        const res = await api.post(`/api/digests/${digest.id}/send-team`, {});
        toast(
          res.data.status === 'sent' ? `Team email sent for ${digest.clientName}.` : `Team email failed for ${digest.clientName}.`,
          { type: res.data.status === 'sent' ? 'success' : 'error', title: 'Team delivery' }
        );
        await onChanged();
      });
    } else if (kind === 'discard') {
      await run(async () => {
        await api.post(`/api/digests/${digest.id}/discard`, {});
        toast(`Discarded draft for ${digest.clientName}.`, { type: 'info' });
        await onChanged();
      });
    } else if (kind === 'delete') {
      await run(async () => {
        await api.delete(`/api/digests/${digest.id}`);
        toast(`Deleted discarded draft for ${digest.clientName}.`, { type: 'info' });
        await onChanged();
      });
    }
  }

  return (
    <div className="panel" style={{ marginBottom: 16 }}>
      <div className="panel-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 15 }}>{digest.clientName}</strong>
          <Badge tone={reportType === 'monthly' ? 'accent' : 'neutral'}>
            {reportType === 'monthly' ? 'Monthly' : 'Weekly'}
          </Badge>
          {digest.range?.start && (
            <span className="muted-sm">{formatDay(digest.range.start)} – {formatDay(digest.range.end)}</span>
          )}
        </div>
        <Badge tone={STATUS_TONE[digest.status] || 'neutral'}>
          {STATUS_LABEL[digest.status] || digest.status}
        </Badge>
      </div>

      <div className="form-group">
        <label>Email subject</label>
        <input className="field-input" value={emailSubject} disabled={!editable || busy} onChange={e => setEmailSubject(e.target.value)} />
      </div>

      <div className="form-group">
        <div className="controls-row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
          <label style={{ marginBottom: 0 }}>Email body (identical format for team &amp; client)</label>
          <button type="button" className="btn btn-secondary btn-xs" onClick={() => setPreview(p => !p)}>
            {preview ? <><Edit3 size={12} /> Edit text</> : <><Eye size={12} /> Preview formatted email</>}
          </button>
        </div>
        {preview ? (
          <FormattedEmailPreview body={emailBody} />
        ) : (
          <textarea className="field-textarea" rows={11} value={emailBody} disabled={!editable || busy} onChange={e => setEmailBody(e.target.value)} />
        )}
        <p className="form-hint">
          Wrap key results in <code>**double asterisks**</code> for semi-bold highlights in the sent HTML email.
        </p>
      </div>

      <div className="form-group">
        <label>Slack message (optional)</label>
        <textarea className="field-textarea" rows={3} value={slackText} disabled={!editable || busy} onChange={e => setSlackText(e.target.value)} />
      </div>

      <DeliveryTag name="Team email" info={digest.teamDelivery} />
      <DeliveryTag name="Client email" info={digest.delivery?.email} />
      <DeliveryTag name="Slack" info={digest.delivery?.slack} />
      {digest.status === 'sent' && digest.approvedBy && (
        <p className="form-hint">
          {digest.approvedBy === 'auto' ? 'Sent automatically to client.' : `Approved and sent by ${digest.approvedBy}.`}
        </p>
      )}
      {error && <div className="alert alert-error" style={{ marginTop: 10 }}>{error}</div>}

      {editable && (
        <div className="controls-row" style={{ marginTop: 14 }}>
          {testing ? (
            <button type="button" className="btn btn-sm" disabled={busy} onClick={sendTest}>
              <Send size={13} /> Send test
            </button>
          ) : (
            <button type="button" className="btn btn-sm" disabled={busy || targets.length === 0} onClick={() => setConfirmState('approve')}>
              <Send size={13} /> {digest.status === 'failed' ? 'Retry failed channels' : 'Approve & send to client'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={busy || !dirty}
            onClick={() => run(async () => { await save(); toast('Draft saved.', { type: 'success' }); await onChanged(); })}
          >
            Save edits
          </button>
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setConfirmState('discard')}>
            Discard
          </button>
          {!testing && (
            <span className="muted-sm">
              {targets.length ? `Recipients: ${targets.join(' + ')}` : 'No client recipients or Slack configured yet.'}
            </span>
          )}
        </div>
      )}

      {digest.teamCount > 0 && digest.status !== 'discarded' && (
        <div className="controls-row" style={{ marginTop: 10 }}>
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setConfirmState('team')}>
            {digest.teamDelivery?.status === 'sent' ? 'Resend to team' : 'Send to team now'}
          </button>
          <span className="muted-sm">
            {digest.teamCount} team recipient{digest.teamCount > 1 ? 's' : ''} · {reportType === 'monthly' ? 'auto-sent on 1st of month' : 'auto-sent on Mondays'}
          </span>
        </div>
      )}

      {isAdmin && digest.status === 'discarded' && (
        <div className="controls-row" style={{ marginTop: 10 }}>
          <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => setConfirmState('delete')}>
            <Trash2 size={13} /> Delete permanently
          </button>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmState}
        onClose={() => setConfirmState(null)}
        onConfirm={executeConfirmed}
        busy={busy}
        tone={confirmState === 'delete' || confirmState === 'discard' ? 'danger' : 'primary'}
        title={
          confirmState === 'approve'
            ? 'Send report to client'
            : confirmState === 'team'
              ? 'Send report to team'
              : confirmState === 'discard'
                ? 'Discard draft'
                : 'Delete draft'
        }
        message={
          confirmState === 'approve'
            ? `Send this ${reportType} report to ${targets.join(' and ')} for ${digest.clientName}?`
            : confirmState === 'team'
              ? `Send this ${reportType} report to ${digest.teamCount} team recipient(s)?`
              : confirmState === 'discard'
                ? 'Discard this draft? Nothing will be sent.'
                : 'Permanently delete this discarded draft?'
        }
        confirmLabel={
          confirmState === 'approve' ? 'Send to client' : confirmState === 'team' ? 'Send to team' : confirmState === 'discard' ? 'Discard' : 'Delete'
        }
      />
    </div>
  );
}

function DeliveryRow({ row, onSaved }) {
  const { toast } = useToast();
  const [webhook, setWebhook] = useState('');
  const [emails, setEmails] = useState((row.emailRecipients || []).join(', '));
  const [teamList, setTeamList] = useState((row.teamEmails || []).join(', '));
  const [searchCountry, setSearchCountry] = useState(row.searchCountry || 'ARE');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [loginUser, setLoginUser] = useState(row.loginUsername || '');
  const [loginPw, setLoginPw] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(null);

  async function save(body, message) {
    setBusy(true);
    setError(null);
    try {
      await api.put(`/api/clients/${row.id}/delivery`, body);
      if ('slackWebhookUrl' in body) setWebhook('');
      if ('loginPassword' in body) setLoginPw('');
      toast(message || `Saved settings for ${row.name}.`, { type: 'success' });
      await onSaved();
    } catch (err) {
      const msg = errText(err);
      setError(msg);
      toast(msg, { type: 'error' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel" style={{ marginBottom: 16 }}>
      <div className="panel-header">
        <div>
          <strong style={{ fontSize: 15 }}>{row.name}</strong>
          <p className="panel-subtitle">Automated reporting schedule &amp; recipients</p>
        </div>
        <div className="controls-row" style={{ gap: 16 }}>
          <Toggle
            checked={row.weeklyReport}
            disabled={busy}
            label={`Weekly (Mon — team): ${row.weeklyReport ? 'ON' : 'OFF'}`}
            onChange={v => save({ weeklyReport: v }, `Weekly report ${v ? 'ON' : 'OFF'} for ${row.name}.`)}
          />
          <Toggle
            checked={row.monthlyReport}
            disabled={busy}
            label={`Monthly (1st): ${row.monthlyReport ? 'ON' : 'OFF'}`}
            onChange={v => save({ monthlyReport: v }, `Monthly report ${v ? 'ON' : 'OFF'} for ${row.name}.`)}
          />
        </div>
      </div>

      <div className="why-box" style={{ marginBottom: 16 }}>
        <Toggle
          checked={row.autoSendToClient}
          disabled={busy}
          label={`Automatic report send to client: ${row.autoSendToClient ? 'ON' : 'OFF'}`}
          onChange={v => save({ autoSendToClient: v }, `Automatic send to client ${v ? 'ON' : 'OFF'} for ${row.name}.`)}
        />
        <p className="form-hint" style={{ marginTop: 6, marginBottom: 0 }}>
          {row.autoSendToClient
            ? 'ON: on the 1st of every month, both the team and client automatically receive the Monthly report. Weekly reports still go to the team every Monday.'
            : 'OFF: only the team receives automatic Weekly and Monthly emails; saved drafts can be reviewed, edited, and sent by any team member.'}
        </p>
      </div>

      <div className="grid grid-2">
        <div className="form-group">
          <label>Organic search region in reports</label>
          <select className="field-input" value={searchCountry} onChange={e => setSearchCountry(e.target.value)}>
            {SEARCH_REGIONS.map(([code, label]) => (
              <option key={code} value={code}>{label}</option>
            ))}
          </select>
        </div>

        <div className="form-group" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 10 }}>
          <Toggle checked={row.emailEnabled} disabled={busy} label="Email delivery enabled" onChange={v => save({ emailEnabled: v })} />
          <Toggle checked={row.slackEnabled} disabled={busy} label="Slack delivery enabled" onChange={v => save({ slackEnabled: v })} />
        </div>
      </div>

      <div className="grid grid-2">
        <div className="form-group">
          <label>Team emails (automatic Weekly &amp; Monthly)</label>
          <input
            className="field-input"
            type="text"
            autoComplete="off"
            value={teamList}
            onChange={e => setTeamList(e.target.value)}
            placeholder="teammate@digi-tx.com, other@digi-tx.com"
          />
        </div>

        <div className="form-group">
          <label>Client emails (Monthly auto-send or manual approval)</label>
          <input
            className="field-input"
            type="text"
            autoComplete="off"
            value={emails}
            onChange={e => setEmails(e.target.value)}
            placeholder="name@company.com, other@company.com"
          />
        </div>
      </div>

      <div className="form-group">
        <label>Slack webhook URL (optional)</label>
        <input
          className="field-input"
          style={{ WebkitTextSecurity: 'disc' }}
          type="text"
          autoComplete="off"
          data-lpignore="true"
          data-1p-ignore="true"
          placeholder={row.hasWebhook ? `Saved (${row.webhookHint}). Paste a new URL to replace it.` : 'https://hooks.slack.com/services/…'}
          value={webhook}
          onChange={e => setWebhook(e.target.value)}
        />
      </div>

      <div className="grid grid-2">
        <div className="form-group">
          <label>One-time dashboard username (optional)</label>
          <input
            className="field-input"
            type="text"
            autoComplete="off"
            placeholder="Username"
            value={loginUser}
            onChange={e => setLoginUser(e.target.value)}
          />
        </div>
        <div className="form-group">
          <label>One-time dashboard password (optional)</label>
          <input
            className="field-input"
            style={{ WebkitTextSecurity: 'disc' }}
            type="text"
            autoComplete="off"
            data-lpignore="true"
            data-1p-ignore="true"
            placeholder={row.hasLoginPassword ? 'Password saved — type to replace' : 'Password (sent once, then deleted)'}
            value={loginPw}
            onChange={e => setLoginPw(e.target.value)}
          />
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="controls-row">
        <button
          type="button"
          className="btn btn-sm"
          disabled={busy}
          onClick={() => save({
            ...(webhook.trim() ? { slackWebhookUrl: webhook.trim() } : {}),
            emailRecipients: emails,
            teamEmails: teamList,
            searchCountry,
            loginUsername: loginUser,
            ...(loginPw.trim() ? { loginPassword: loginPw.trim() } : {}),
          })}
        >
          Save settings
        </button>
        {row.hasWebhook && (
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setConfirmRemove('webhook')}>
            Remove webhook
          </button>
        )}
        {row.hasLoginPassword && (
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setConfirmRemove('password')}>
            Delete saved password
          </button>
        )}
      </div>

      <ConfirmDialog
        open={!!confirmRemove}
        onClose={() => setConfirmRemove(null)}
        onConfirm={() => {
          const target = confirmRemove;
          setConfirmRemove(null);
          if (target === 'webhook') save({ slackWebhookUrl: '' }, 'Slack webhook removed.');
          else save({ loginPassword: '' }, 'Saved password deleted.');
        }}
        tone="danger"
        title={confirmRemove === 'webhook' ? 'Remove Slack webhook' : 'Delete saved password'}
        message={
          confirmRemove === 'webhook'
            ? `Remove the Slack webhook for ${row.name}?`
            : `Delete the saved one-time dashboard password for ${row.name}?`
        }
        confirmLabel="Remove"
      />
    </div>
  );
}

export default function Digests() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === 'admin';

  const [tab, setTab] = useState('drafts');
  const [statusFilter, setStatusFilter] = useState('all');
  const [digests, setDigests] = useState(null);
  const [delivery, setDelivery] = useState(null);
  const [clientList, setClientList] = useState([]);
  const [error, setError] = useState(null);

  const [testing, setTestingState] = useState(store.get('digest-testing', '1') === '1');
  const [testEmail, setTestEmailState] = useState(store.get('digest-test-email', ''));
  const [testSlack, setTestSlack] = useState(false);
  const [genClient, setGenClient] = useState('');
  const [genType, setGenType] = useState('weekly');
  const [confirmGen, setConfirmGen] = useState(false);
  const pollRef = useRef(null);

  const setTesting = v => { setTestingState(v); store.set('digest-testing', v ? '1' : '0'); };
  const setTestEmail = v => { setTestEmailState(v); store.set('digest-test-email', v); };

  const load = useCallback(async () => {
    try {
      if (isAdmin) {
        const [d, s] = await Promise.all([api.get('/api/digests'), api.get('/api/delivery')]);
        setDigests(d.data);
        setDelivery(s.data);
        setClientList(s.data.map(c => ({ id: c.id, name: c.name })));
      } else {
        const [d, c] = await Promise.all([api.get('/api/digests'), api.get('/api/clients')]);
        setDigests(d.data);
        setClientList(c.data);
      }
      setError(null);
    } catch (err) {
      setError(errText(err));
    }
  }, [isAdmin]);

  useEffect(() => { load(); return () => clearInterval(pollRef.current); }, [load]);
  useEffect(() => {
    if (!genClient && clientList.length) setGenClient(clientList[0].id);
  }, [clientList, genClient]);

  function pollForDrafts() {
    clearInterval(pollRef.current);
    let n = 0;
    pollRef.current = setInterval(() => { load(); if (++n >= 12) clearInterval(pollRef.current); }, 6000);
  }

  async function generate({ clientId, reportType = 'weekly', force }) {
    try {
      await api.post('/api/digests/generate', { clientId: clientId || undefined, reportType, force });
      toast('Report generation started. Drafts will appear shortly.', { type: 'info', title: 'Generating draft' });
      pollForDrafts();
    } catch (err) {
      toast(errText(err), { type: 'error', title: 'Generation failed' });
    }
  }

  const filteredDigests = useMemo(() => {
    if (!digests) return [];
    if (statusFilter === 'all') return digests;
    if (statusFilter === 'draft') return digests.filter(d => d.status === 'draft' || d.status === 'failed');
    return digests.filter(d => d.status === statusFilter);
  }, [digests, statusFilter]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>SEO Reports &amp; Digests</h2>
          <p className="subtitle">Review, edit, preview, and deliver Weekly and Monthly client SEO updates</p>
        </div>
        {isAdmin && (
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: 'drafts', label: 'Drafts & History', count: digests?.length },
              { value: 'delivery', label: 'Delivery Settings', count: delivery?.length },
            ]}
          />
        )}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {(tab === 'drafts' || !isAdmin) && (
        <>
          <div className="test-panel">
            <Toggle
              checked={testing}
              onChange={setTesting}
              label={testing ? 'Testing mode: ON (nothing goes to clients)' : 'Testing mode: OFF (Approve & send delivers to clients)'}
            />
            {testing && (
              <div style={{ marginTop: 14 }}>
                <div className="grid grid-2">
                  <div className="form-group" style={{ marginBottom: 10 }}>
                    <label>Send test emails to</label>
                    <input className="field-input" value={testEmail} onChange={e => setTestEmail(e.target.value)} placeholder="your own email" />
                  </div>
                  <div className="form-group" style={{ marginBottom: 10, display: 'flex', alignItems: 'flex-end' }}>
                    <label className="check-row" style={{ margin: 0 }}>
                      <input type="checkbox" checked={testSlack} onChange={e => setTestSlack(e.target.checked)} />
                      Also post tests to client&apos;s Slack channel
                    </label>
                  </div>
                </div>

                <div className="controls-row">
                  <select className="client-switcher" value={genClient} onChange={e => setGenClient(e.target.value)}>
                    {clientList.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <select className="client-switcher" value={genType} onChange={e => setGenType(e.target.value)}>
                    <option value="weekly">Weekly report</option>
                    <option value="monthly">Monthly report</option>
                  </select>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={!genClient}
                    onClick={() => setConfirmGen(true)}
                  >
                    <Sparkles size={13} /> Generate fresh draft now
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="dt-toolbar" style={{ marginBottom: 16 }}>
            <Tabs
              size="sm"
              value={statusFilter}
              onChange={setStatusFilter}
              items={[
                { value: 'all', label: 'All', count: digests?.length || 0 },
                { value: 'draft', label: 'Actionable', count: (digests || []).filter(d => d.status === 'draft' || d.status === 'failed').length },
                { value: 'sent', label: 'Sent', count: (digests || []).filter(d => d.status === 'sent').length },
                { value: 'discarded', label: 'Discarded', count: (digests || []).filter(d => d.status === 'discarded').length },
              ]}
            />

            <div className="controls-row">
              <button type="button" className="btn btn-secondary btn-sm" onClick={load}>
                <RefreshCw size={13} /> Refresh
              </button>
              {!testing && isAdmin && (
                <>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => generate({ reportType: 'weekly', force: false })}>
                    Create weekly drafts
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => generate({ reportType: 'monthly', force: false })}>
                    Create monthly drafts
                  </button>
                </>
              )}
            </div>
          </div>

          {!digests && !error && <CardSkeleton height={240} />}
          {digests && filteredDigests.length === 0 && (
            <EmptyState
              icon={FileText}
              title="No matching digests"
              description="Use Testing mode above to generate a fresh Weekly or Monthly report draft, or switch status tabs."
            />
          )}
          {digests && filteredDigests.map(d => (
            <DigestCard
              key={`${d.id}-${d.updatedAt}`}
              digest={d}
              isAdmin={isAdmin}
              testing={testing}
              testEmail={testEmail}
              testSlack={testSlack}
              onChanged={load}
            />
          ))}
        </>
      )}

      {isAdmin && tab === 'delivery' && (
        <>
          {!delivery && !error && <CardSkeleton height={240} />}
          {delivery && delivery.length === 0 && <EmptyState title="No clients yet" description="Add a client first to configure report delivery." />}
          {delivery && delivery.map(r => <DeliveryRow key={r.id} row={r} onSaved={load} />)}
        </>
      )}

      <ConfirmDialog
        open={confirmGen}
        onClose={() => setConfirmGen(false)}
        onConfirm={() => {
          setConfirmGen(false);
          generate({ clientId: genClient, reportType: genType, force: true });
        }}
        title="Generate fresh draft"
        message={`Generate a fresh ${genType} draft now? This replaces the current ${genType} draft for the selected client using live GA4, Search Console & CMS data.`}
        confirmLabel="Generate draft"
      />
    </div>
  );
}
