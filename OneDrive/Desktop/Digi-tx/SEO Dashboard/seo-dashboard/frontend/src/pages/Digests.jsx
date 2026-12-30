import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Send, RefreshCw, Eye, Edit3, Trash2, Sparkles, Clock, CheckCircle2, AlertCircle, X, Calendar } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import api from '../api';
import { useAuth, useToast } from '../hooks/useAppContexts';
import { formatDay, errText } from '../utils/format';
import Badge from '../components/ui/Badge';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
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

const DAY_MS = 86400000;
const utcYesterday = () => new Date(Date.now() - DAY_MS).toISOString().slice(0, 10);

function prevMonthRange() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const start = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
  const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { start, end };
}

function thisMonthSoFarRange() {
  const yest = new Date(Date.now() - DAY_MS);
  const start = new Date(Date.UTC(yest.getUTCFullYear(), yest.getUTCMonth(), 1)).toISOString().slice(0, 10);
  return { start, end: yest.toISOString().slice(0, 10) };
}

function last30DaysRange() {
  const endMs = Date.now() - DAY_MS;
  const startMs = endMs - 29 * DAY_MS;
  return {
    start: new Date(startMs).toISOString().slice(0, 10),
    end: new Date(endMs).toISOString().slice(0, 10),
  };
}

function validateDateRange(start, end) {
  if (!start || !end) return 'Select both a From date and a To date.';
  const maxEnd = utcYesterday();
  if (start > end) return 'From date must be on or before To date.';
  if (end > maxEnd) return `To date must be on or before ${maxEnd} (yesterday).`;
  const days = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS) + 1;
  if (days > 365) return 'Select a date range of 365 days or less.';
  return null;
}

function rangeDayCount(start, end) {
  if (!start || !end || start > end) return 0;
  return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS) + 1;
}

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

function FormattedEmailPreview({ body }) {
  return (
    <div className="email-preview-box">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{body || ''}</ReactMarkdown>
    </div>
  );
}

function fmtSeconds(ms) {
  if (ms == null || ms < 0) return '0.0s';
  return `${(ms / 1000).toFixed(1)}s`;
}

function GenerationTimeline({ status, liveNow, onDismiss }) {
  if (!status || !status.steps?.length) return null;

  const elapsedMs = status.running && status.startedAt
    ? Math.max(0, liveNow - status.startedAt)
    : status.durationMs;

  return (
    <div className="panel timeline-card" style={{ marginBottom: 16 }}>
      <div className="panel-header" style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 14 }}>
            Draft Generation Timeline
            {status.clientName ? ` · ${status.clientName}` : ''}
            {status.reportType ? ` (${status.reportType})` : ''}
          </strong>
          <Badge tone={status.error ? 'bad' : status.running ? 'accent' : 'good'}>
            {status.error ? 'Failed' : status.running ? 'In progress…' : 'Completed'}
          </Badge>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="muted-sm tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Clock size={13} />
            {status.running ? `Elapsed: ${fmtSeconds(elapsedMs)}` : `Total time: ${fmtSeconds(elapsedMs)}`}
          </span>
          {!status.running && (
            <button type="button" className="icon-btn" onClick={onDismiss} aria-label="Dismiss timeline">
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {status.error && <div className="alert alert-error" style={{ marginBottom: 12 }}>{status.error}</div>}

      <div className="timeline-steps">
        {status.steps.map((step, idx) => {
          const stepMs = step.status === 'active' && step.startedAt
            ? Math.max(0, liveNow - step.startedAt)
            : step.durationMs;
          return (
            <div key={step.key} className={`timeline-step timeline-${step.status}`}>
              <div className="timeline-marker">
                {step.status === 'done' && <CheckCircle2 size={16} />}
                {step.status === 'active' && <span className="spinner" />}
                {step.status === 'error' && <AlertCircle size={16} />}
                {step.status === 'pending' && <span className="timeline-dot">{idx + 1}</span>}
              </div>
              <div className="timeline-content">
                <div className="timeline-label">{step.label}</div>
                <div className="muted-sm tabular">
                  {step.status === 'pending' && 'Waiting…'}
                  {step.status === 'active' && `Running (${fmtSeconds(stepMs)})`}
                  {step.status === 'done' && `Done in ${fmtSeconds(stepMs)}`}
                  {step.status === 'error' && `Failed after ${fmtSeconds(stepMs)}`}
                </div>
              </div>
            </div>
          );
        })}
      </div>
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
          {digest.generationMs != null && (
            <span className="muted-sm tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Clock size={11} /> {fmtSeconds(digest.generationMs)}
            </span>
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
        <div style={{ marginTop: 14 }}>
          <div className="controls-row">
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy || reportType !== 'monthly' || targets.length === 0}
              title={
                reportType !== 'monthly'
                  ? 'Only Monthly reports can be sent to clients. Weekly reports are team-only.'
                  : targets.length === 0
                    ? 'Add client email recipients or a Slack webhook in Delivery Settings first.'
                    : `Send to ${targets.join(' and ')}`
              }
              onClick={() => setConfirmState('approve')}
            >
              <Send size={13} /> {digest.status === 'failed' ? 'Retry Send to Client' : 'Send to Client'}
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy || digest.teamCount === 0}
              title={digest.teamCount === 0 ? 'Add team emails in Delivery Settings first.' : `Send to ${digest.teamCount} team recipient(s)`}
              onClick={() => setConfirmState('team')}
            >
              <Send size={13} /> {digest.teamDelivery?.status === 'sent' ? 'Resend to Team' : 'Send to Team'}
            </button>

            {testing && (
              <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={sendTest}>
                Send test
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
          </div>

          <p className="form-hint" style={{ marginTop: 8 }}>
            {reportType !== 'monthly'
              ? 'Weekly report: Send to Client is disabled — only Monthly reports can be sent to clients.'
              : targets.length
                ? `Client recipients: ${targets.join(' + ')}`
                : 'No client email recipients or Slack configured in Delivery Settings.'}
            {digest.teamCount > 0 ? ` · Team recipients: ${digest.teamCount}` : ''}
          </p>
        </div>
      )}

      {!editable && digest.teamCount > 0 && digest.status !== 'discarded' && (
        <div className="controls-row" style={{ marginTop: 10 }}>
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setConfirmState('team')}>
            {digest.teamDelivery?.status === 'sent' ? 'Resend to Team' : 'Send to Team'}
          </button>
          <span className="muted-sm">
            {digest.teamCount} team recipient{digest.teamCount > 1 ? 's' : ''}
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

function DeliveryRow({ row, weeklyTime, onSaved }) {
  const { toast } = useToast();
  const [webhook, setWebhook] = useState('');
  const [emails, setEmails] = useState((row.emailRecipients || []).join(', '));
  const [teamList, setTeamList] = useState((row.teamEmails || []).join(', '));
  const [searchCountry, setSearchCountry] = useState(row.searchCountry || 'ARE');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  async function save(body, message) {
    setBusy(true);
    setError(null);
    try {
      await api.put(`/api/clients/${row.id}/delivery`, body);
      if ('slackWebhookUrl' in body) setWebhook('');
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
          Weekly reports (when ON) are sent automatically to team emails every Monday at <strong>{weeklyTime} IST</strong>. Monthly reports save as drafts for Admin review and manual <strong>Send to Client</strong>.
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
          <label>Team emails (used by Send to Team)</label>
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
          <label>Client emails (used by Send to Client on Monthly reports)</label>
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
          })}
        >
          Save settings
        </button>
        {row.hasWebhook && (
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setConfirmRemove(true)}>
            Remove webhook
          </button>
        )}
      </div>

      <ConfirmDialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        onConfirm={() => {
          setConfirmRemove(false);
          save({ slackWebhookUrl: '' }, 'Slack webhook removed.');
        }}
        tone="danger"
        title="Remove Slack webhook"
        message={`Remove the Slack webhook for ${row.name}?`}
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
  const [clientFilter, setClientFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [digests, setDigests] = useState(null);
  const [delivery, setDelivery] = useState(null);
  const [clientList, setClientList] = useState([]);
  const [error, setError] = useState(null);

  const [testing, setTestingState] = useState(store.get('digest-testing', '1') === '1');
  const [testEmail, setTestEmailState] = useState(store.get('digest-test-email', ''));
  const [testSlack, setTestSlack] = useState(false);
  const [genClient, setGenClient] = useState('');
  const [genType, setGenType] = useState('weekly');
  const [monthRange, setMonthRange] = useState(() => prevMonthRange());
  const [monthModalOpen, setMonthModalOpen] = useState(false);
  const [monthModalBulk, setMonthModalBulk] = useState(false);
  const [draftRange, setDraftRange] = useState(() => prevMonthRange());
  const [rangeError, setRangeError] = useState(null);
  const [confirmGen, setConfirmGen] = useState(false);
  const [genStatus, setGenStatus] = useState(null);
  const [liveNow, setLiveNow] = useState(Date.now());
  const [weeklyTime, setWeeklyTime] = useState('08:00');
  const [scheduleInput, setScheduleInput] = useState('08:00');
  const [savingSchedule, setSavingSchedule] = useState(false);
  const pollRef = useRef(null);
  const wasRunningRef = useRef(false);

  const setTesting = v => { setTestingState(v); store.set('digest-testing', v ? '1' : '0'); };
  const setTestEmail = v => { setTestEmailState(v); store.set('digest-test-email', v); };

  const load = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const [d, s, w] = await Promise.all([
        api.get('/api/digests'),
        api.get('/api/delivery'),
        api.get('/api/settings/weekly-schedule').catch(() => ({ data: { time: '08:00' } })),
      ]);
      setDigests(d.data);
      setDelivery(s.data);
      setClientList(s.data.map(c => ({ id: c.id, name: c.name })));
      if (w?.data?.time) {
        setWeeklyTime(w.data.time);
        setScheduleInput(w.data.time);
      }
      setError(null);
    } catch (err) {
      setError(errText(err));
    }
  }, [isAdmin]);

  async function saveWeeklySchedule(e) {
    e.preventDefault();
    if (!scheduleInput) return;
    setSavingSchedule(true);
    try {
      const res = await api.put('/api/settings/weekly-schedule', { time: scheduleInput });
      setWeeklyTime(res.data.time);
      setScheduleInput(res.data.time);
      toast(`Weekly team report scheduled for every Monday at ${res.data.time} IST.`, { type: 'success', title: 'Schedule saved' });
    } catch (err) {
      toast(errText(err, 'Could not update schedule time.'), { type: 'error', title: 'Save failed' });
    } finally {
      setSavingSchedule(false);
    }
  }

  const fetchStatus = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await api.get('/api/digests/status');
      const s = res.data;
      setGenStatus(s);
      if (wasRunningRef.current && !s.running) {
        clearInterval(pollRef.current);
        await load();
        if (s.error) {
          toast(s.error, { type: 'error', title: 'Draft generation failed' });
        } else {
          toast(`Draft ready in ${fmtSeconds(s.durationMs)}.`, { type: 'success', title: 'Draft generated' });
        }
      }
      wasRunningRef.current = !!s.running;
      if (!s.running) clearInterval(pollRef.current);
    } catch {
      /* ignore transient status poll error */
    }
  }, [isAdmin, load, toast]);

  useEffect(() => {
    load();
    fetchStatus();
    return () => clearInterval(pollRef.current);
  }, [load, fetchStatus]);

  useEffect(() => {
    if (!genStatus?.running) return;
    const t = setInterval(() => setLiveNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [genStatus?.running]);

  useEffect(() => {
    if (clientList.length && (!genClient || !clientList.some(c => String(c.id) === String(genClient)))) {
      setGenClient(String(clientList[0].id));
    }
  }, [clientList, genClient]);

  function startStatusPolling() {
    clearInterval(pollRef.current);
    wasRunningRef.current = true;
    fetchStatus();
    pollRef.current = setInterval(fetchStatus, 1200);
  }

  async function generate({ clientId, reportType = 'weekly', force, singleClient = false, start = null, end = null }) {
    if (singleClient && !clientId) {
      toast('Please select a client first.', { type: 'error' });
      return;
    }
    try {
      const res = await api.post('/api/digests/generate', {
        ...(clientId ? { clientId } : {}),
        reportType,
        force,
        singleClient,
        ...(reportType === 'monthly' && start && end ? { start, end } : {}),
      });
      if (reportType === 'monthly' && start && end && res.data?.start !== start) {
        toast(
          'Your backend server is still running an older version without custom date support. Push & redeploy backend/index.js to Render (or point VITE_API_URL to your updated backend).',
          { type: 'error', title: 'Backend update required', duration: 9000 }
        );
        return;
      }
      setLiveNow(Date.now());
      startStatusPolling();
    } catch (err) {
      toast(errText(err), { type: 'error', title: 'Generation failed' });
    }
  }

  function handleSelectGenType(nextType) {
    setGenType(nextType);
    if (nextType === 'monthly') {
      setMonthModalBulk(false);
      setDraftRange(monthRange);
      setRangeError(null);
      setMonthModalOpen(true);
    }
  }

  function openMonthCalendar(bulk = false) {
    setMonthModalBulk(bulk);
    setDraftRange(monthRange);
    setRangeError(null);
    setMonthModalOpen(true);
  }

  function applyMonthRange(andGenerate = false) {
    const err = validateDateRange(draftRange.start, draftRange.end);
    if (err) {
      setRangeError(err);
      return;
    }
    const next = { start: draftRange.start, end: draftRange.end };
    setMonthRange(next);
    setRangeError(null);
    setMonthModalOpen(false);
    if (andGenerate) {
      generate(
        monthModalBulk
          ? { reportType: 'monthly', force: true, start: next.start, end: next.end }
          : { clientId: genClient, reportType: 'monthly', force: true, singleClient: true, start: next.start, end: next.end }
      );
    }
  }

  const filteredDigests = useMemo(() => {
    if (!digests) return [];
    return digests.filter(d => {
      if (statusFilter === 'draft' && d.status !== 'draft' && d.status !== 'failed') return false;
      if (statusFilter !== 'all' && statusFilter !== 'draft' && d.status !== statusFilter) return false;
      if (clientFilter !== 'all' && String(d.clientId) !== String(clientFilter)) return false;
      const rType = d.reportType || (String(d.weekKey || '').startsWith('monthly-') ? 'monthly' : 'weekly');
      if (typeFilter !== 'all' && rType !== typeFilter) return false;
      return true;
    });
  }, [digests, statusFilter, clientFilter, typeFilter]);

  if (!isAdmin) {
    return (
      <EmptyState
        icon={FileText}
        title="Admin access required"
        description="Only administrators can generate or send SEO reports. Team members and clients can view dashboards."
      />
    );
  }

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
              label={testing ? 'Testing & Draft Generator: ON' : 'Testing & Draft Generator: OFF'}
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
                  <select className="client-switcher" value={genType} onChange={e => handleSelectGenType(e.target.value)}>
                    <option value="weekly">Weekly report</option>
                    <option value="monthly">Monthly report</option>
                  </select>
                  {genType === 'monthly' && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => openMonthCalendar(false)} title="Change custom Monthly date range">
                      <Calendar size={13} /> {formatDay(monthRange.start)} – {formatDay(monthRange.end)}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={!genClient || genStatus?.running}
                    onClick={() => setConfirmGen(true)}
                  >
                    <Sparkles size={13} /> {genStatus?.running ? 'Generating…' : 'Generate fresh draft now'}
                  </button>
                </div>
              </div>
            )}
          </div>

          <GenerationTimeline
            status={genStatus}
            liveNow={liveNow}
            onDismiss={() => setGenStatus(null)}
          />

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
              <select className="client-switcher" aria-label="Filter by client" value={clientFilter} onChange={e => setClientFilter(e.target.value)}>
                <option value="all">All clients</option>
                {clientList.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select className="client-switcher" aria-label="Filter by report type" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
                <option value="all">All types</option>
                <option value="weekly">Weekly only</option>
                <option value="monthly">Monthly only</option>
              </select>
              <button type="button" className="btn btn-secondary btn-sm" onClick={load}>
                <RefreshCw size={13} /> Refresh
              </button>
              {!testing && isAdmin && (
                <>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => generate({ reportType: 'weekly', force: false })}>
                    Create weekly drafts
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => openMonthCalendar(true)}>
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
          <form className="panel" onSubmit={saveWeeklySchedule} style={{ marginBottom: 16 }}>
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Weekly Team Report Schedule</h3>
                <p className="panel-subtitle">
                  Automatically sends enabled Weekly reports to team emails every Monday at <strong>{weeklyTime} IST</strong>
                </p>
              </div>
              <Badge tone="accent">Admin only</Badge>
            </div>
            <div className="controls-row" style={{ alignItems: 'flex-end' }}>
              <div className="form-group" style={{ marginBottom: 0, minWidth: 180 }}>
                <label>Select time (Every Monday · IST)</label>
                <input
                  type="time"
                  required
                  value={scheduleInput}
                  onChange={e => setScheduleInput(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-sm" disabled={savingSchedule || scheduleInput === weeklyTime}>
                <Clock size={13} /> {savingSchedule ? 'Saving…' : 'Save time'}
              </button>
            </div>
          </form>

          {!delivery && !error && <CardSkeleton height={240} />}
          {delivery && delivery.length === 0 && <EmptyState title="No clients yet" description="Add a client first to configure report delivery." />}
          {delivery && delivery.map(r => <DeliveryRow key={r.id} row={r} weeklyTime={weeklyTime} onSaved={load} />)}
        </>
      )}

      <Modal
        open={monthModalOpen}
        onClose={() => setMonthModalOpen(false)}
        title="Select Monthly Report Date Range"
        subtitle="Pick a From date and To date to build this Monthly SEO report"
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setMonthModalOpen(false)}>Cancel</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyMonthRange(false)}>Apply range</button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={(!monthModalBulk && !genClient) || genStatus?.running}
              onClick={() => applyMonthRange(true)}
            >
              <Sparkles size={13} /> {monthModalBulk ? 'Generate Monthly Drafts' : 'Generate Monthly Draft'}
            </button>
          </>
        }
      >
        <div className="controls-row" style={{ marginBottom: 14, gap: 6 }}>
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={() => { setDraftRange(prevMonthRange()); setRangeError(null); }}
          >
            Previous month
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={() => { setDraftRange(thisMonthSoFarRange()); setRangeError(null); }}
          >
            This month so far
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={() => { setDraftRange(last30DaysRange()); setRangeError(null); }}
          >
            Last 30 days
          </button>
        </div>

        <div className="grid grid-2">
          <div className="form-group">
            <label>From date</label>
            <input
              type="date"
              value={draftRange.start}
              max={utcYesterday()}
              onChange={e => { setDraftRange(r => ({ ...r, start: e.target.value })); setRangeError(null); }}
            />
          </div>
          <div className="form-group">
            <label>To date</label>
            <input
              type="date"
              value={draftRange.end}
              max={utcYesterday()}
              onChange={e => { setDraftRange(r => ({ ...r, end: e.target.value })); setRangeError(null); }}
            />
          </div>
        </div>

        {rangeError ? (
          <div className="alert alert-error" style={{ marginBottom: 0 }}>{rangeError}</div>
        ) : (
          <p className="muted-sm" style={{ margin: 0 }}>
            Selected: <strong>{formatDay(draftRange.start)} – {formatDay(draftRange.end)}</strong> ({rangeDayCount(draftRange.start, draftRange.end)} days) · Compared against the equal preceding period.
          </p>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmGen}
        onClose={() => setConfirmGen(false)}
        onConfirm={() => {
          setConfirmGen(false);
          generate({
            clientId: genClient,
            reportType: genType,
            force: true,
            singleClient: true,
            ...(genType === 'monthly' ? { start: monthRange.start, end: monthRange.end } : {}),
          });
        }}
        title="Generate fresh draft"
        message={
          genType === 'monthly'
            ? `Generate a fresh monthly draft (${formatDay(monthRange.start)} – ${formatDay(monthRange.end)}) for the selected client?`
            : 'Generate a fresh weekly draft for the selected client using live GA4, Search Console & CMS data?'
        }
        confirmLabel="Generate draft"
      />
    </div>
  );
}
