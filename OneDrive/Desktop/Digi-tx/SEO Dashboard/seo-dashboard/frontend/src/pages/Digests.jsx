import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api';
import { useAuth } from '../AuthContext';

const STATUS_LABEL = { draft: 'Draft', sending: 'Sending…', sent: '✓ Sent', failed: 'Needs retry', discarded: 'Discarded' };

const SEARCH_REGIONS = [
  ['ARE', 'UAE (ARE)'],
  ['ALL', 'All countries (Global)'],
  ['USA', 'United States (USA)'],
  ['GBR', 'United Kingdom (GBR)'],
  ['SAU', 'Saudi Arabia (SAU)'],
  ['IND', 'India (IND)'],
];

const fmt = s => (s ? new Date(`${s}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
const errText = err =>
  err.response?.data?.message || (err.response ? `Server returned ${err.response.status}.` : 'Cannot reach the backend.');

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
    <p className="form-hint">
      <span className={`tag ${ok ? 'tag-ok' : 'tag-bad'}`}>{ok ? '✓' : '!'} {name} {ok ? 'sent' : 'failed'}</span>
      {info.at ? ` ${new Date(info.at).toLocaleString()}` : ''}
      {info.error ? ` — ${info.error}` : ''}
    </p>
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

function DigestCard({ digest, isAdmin, testing, testEmail, testSlack, onChanged, setNotice }) {
  const editable = digest.status === 'draft' || digest.status === 'failed';
  const [slackText, setSlackText] = useState(digest.slackText || '');
  const [emailSubject, setEmailSubject] = useState(digest.emailSubject || '');
  const [emailBody, setEmailBody] = useState(digest.emailBody || '');
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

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
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  const targets = [
    digest.slackConfigured ? 'Slack' : null,
    digest.emailCount > 0 ? `${digest.emailCount} client email recipient${digest.emailCount > 1 ? 's' : ''}` : null,
  ].filter(Boolean);

  const approve = () => {
    if (!window.confirm(`Send this REAL ${reportType} report to ${targets.join(' and ')} for ${digest.clientName}?`)) return;
    run(async () => {
      if (dirty) await save();
      const res = await api.post(`/api/digests/${digest.id}/approve`, {});
      setNotice(res.data.status === 'sent' ? `Sent for ${digest.clientName}.` : `Some channels failed for ${digest.clientName}. See the card for details.`);
      await onChanged();
    });
  };

  const sendTest = () => {
    if (!testEmail.trim() && !testSlack) {
      setError('Enter a test email address in the Testing panel above, or tick the Slack option.');
      return;
    }
    run(async () => {
      if (dirty) { await save(); await onChanged(); }
      const res = await api.post(`/api/digests/${digest.id}/test-send`, { email: testEmail.trim(), slack: testSlack });
      const parts = Object.entries(res.data).map(([k, v]) => `${k}: ${v}`);
      setNotice(`Test for ${digest.clientName} → ${parts.join(', ')}`);
    });
  };

  const sendTeam = () => {
    if (!window.confirm(`Send this ${reportType} report to ${digest.teamCount} team recipient${digest.teamCount > 1 ? 's' : ''} now?`)) return;
    run(async () => {
      if (dirty) await save();
      const res = await api.post(`/api/digests/${digest.id}/send-team`, {});
      setNotice(res.data.status === 'sent' ? `Team email sent for ${digest.clientName}.` : `Team email failed for ${digest.clientName}. See the card.`);
      await onChanged();
    });
  };

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="digest-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <strong>{digest.clientName}</strong>
          <span className={`report-type-pill ${reportType}`}>{reportType === 'monthly' ? 'Monthly' : 'Weekly'}</span>
          {digest.range?.start && <span className="subtitle">· {fmt(digest.range.start)} – {fmt(digest.range.end)}</span>}
        </div>
        <span className={`status-pill status-${digest.status}`}>{STATUS_LABEL[digest.status] || digest.status}</span>
      </div>

      <div className="form-group">
        <label>Email subject</label>
        <input className="field-input" value={emailSubject} disabled={!editable || busy} onChange={e => setEmailSubject(e.target.value)} />
      </div>

      <div className="form-group">
        <div className="digest-head" style={{ marginBottom: 6 }}>
          <label style={{ marginBottom: 0 }}>Email body (same format sent to team &amp; client)</label>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPreview(p => !p)}>
            {preview ? 'Edit text' : 'Preview formatted email'}
          </button>
        </div>
        {preview ? (
          <FormattedEmailPreview body={emailBody} />
        ) : (
          <textarea className="field-textarea" rows={13} value={emailBody} disabled={!editable || busy} onChange={e => setEmailBody(e.target.value)} />
        )}
        <p className="form-hint">
          Wrap key results in <code>**double asterisks**</code> for semi-bold highlights in the sent HTML email.
        </p>
      </div>

      <div className="form-group">
        <label>Slack message (optional)</label>
        <textarea className="field-textarea" rows={4} value={slackText} disabled={!editable || busy} onChange={e => setSlackText(e.target.value)} />
      </div>

      <DeliveryTag name="Team email" info={digest.teamDelivery} />
      <DeliveryTag name="Client email" info={digest.delivery?.email} />
      <DeliveryTag name="Slack" info={digest.delivery?.slack} />
      {digest.status === 'sent' && digest.approvedBy && (
        <p className="form-hint">
          {digest.approvedBy === 'auto' ? 'Sent automatically to client.' : `Approved and sent by ${digest.approvedBy}.`}
        </p>
      )}
      {error && <div className="alert alert-error" style={{ marginTop: 8 }}>{error}</div>}

      {editable && (
        <div className="controls-row" style={{ marginTop: 12, marginBottom: 0 }}>
          {testing ? (
            <button className="btn btn-sm" disabled={busy} onClick={sendTest}>Send test</button>
          ) : (
            <button className="btn btn-sm" disabled={busy || targets.length === 0} onClick={approve}>
              {digest.status === 'failed' ? 'Retry failed channels' : 'Approve & send to client'}
            </button>
          )}
          <button className="btn btn-secondary btn-sm" disabled={busy || !dirty} onClick={() => run(async () => { await save(); await onChanged(); })}>Save edits</button>
          <button
            className="btn btn-secondary btn-sm"
            disabled={busy}
            onClick={() => window.confirm('Discard this draft? Nothing will be sent.') && run(async () => { await api.post(`/api/digests/${digest.id}/discard`, {}); await onChanged(); })}
          >
            Discard
          </button>
          {!testing && (
            <span className="subtitle">
              {targets.length ? `Will send to: ${targets.join(' + ')}` : 'No client recipients or Slack configured yet.'}
            </span>
          )}
        </div>
      )}

      {digest.teamCount > 0 && digest.status !== 'discarded' && (
        <div className="controls-row" style={{ marginTop: 12, marginBottom: 0 }}>
          <button className="btn btn-secondary btn-sm" disabled={busy} onClick={sendTeam}>
            {digest.teamDelivery?.status === 'sent' ? 'Resend to team' : 'Send to team now'}
          </button>
          <span className="subtitle">
            {digest.teamCount} team recipient{digest.teamCount > 1 ? 's' : ''} · {reportType === 'monthly' ? 'auto-sent to team on the 1st of the month' : 'auto-sent to team on Mondays'}
          </span>
        </div>
      )}

      {isAdmin && digest.status === 'discarded' && (
        <div className="controls-row" style={{ marginTop: 12, marginBottom: 0 }}>
          <button
            className="btn btn-secondary btn-sm"
            disabled={busy}
            onClick={() => window.confirm('Delete this discarded draft permanently?') && run(async () => { await api.delete(`/api/digests/${digest.id}`); await onChanged(); })}
          >
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

function DeliveryRow({ row, onSaved, setNotice }) {
  const [webhook, setWebhook] = useState('');
  const [emails, setEmails] = useState((row.emailRecipients || []).join(', '));
  const [teamList, setTeamList] = useState((row.teamEmails || []).join(', '));
  const [searchCountry, setSearchCountry] = useState(row.searchCountry || 'ARE');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [loginUser, setLoginUser] = useState(row.loginUsername || '');
  const [loginPw, setLoginPw] = useState('');

  async function save(body, message) {
    setBusy(true);
    setError(null);
    try {
      await api.put(`/api/clients/${row.id}/delivery`, body);
      if ('slackWebhookUrl' in body) setWebhook('');
      if ('loginPassword' in body) setLoginPw('');
      setNotice(message || `Saved ${row.name}.`);
      await onSaved();
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="digest-head">
        <strong>{row.name}</strong>
        <div className="controls-row" style={{ marginBottom: 0, gap: 16 }}>
          <Toggle
            checked={row.weeklyReport}
            disabled={busy}
            label={`Weekly report (team): ${row.weeklyReport ? 'ON' : 'OFF'}`}
            onChange={v => save({ weeklyReport: v }, `Weekly report ${v ? 'ON' : 'OFF'} for ${row.name}.`)}
          />
          <Toggle
            checked={row.monthlyReport}
            disabled={busy}
            label={`Monthly report: ${row.monthlyReport ? 'ON' : 'OFF'}`}
            onChange={v => save({ monthlyReport: v }, `Monthly report ${v ? 'ON' : 'OFF'} for ${row.name}.`)}
          />
        </div>
      </div>

      <div className="why-box" style={{ marginBottom: 14 }}>
        <Toggle
          checked={row.autoSendToClient}
          disabled={busy}
          label={`Automatic report send to client: ${row.autoSendToClient ? 'ON' : 'OFF'}`}
          onChange={v => save({ autoSendToClient: v }, `Automatic send to client ${v ? 'ON' : 'OFF'} for ${row.name}.`)}
        />
        <p className="form-hint" style={{ marginTop: 6, marginBottom: 0 }}>
          {row.autoSendToClient
            ? 'ON: on the 1st of every month, both the team and the client receive the Monthly report automatically. Weekly reports still go to the team every Monday.'
            : 'OFF: only the team receives automatic Weekly and Monthly emails. Saved drafts can be viewed, edited, and sent to the client by any team member.'}
        </p>
      </div>

      <div className="form-group">
        <label>Organic search region in reports</label>
        <select
          className="field-input"
          value={searchCountry}
          onChange={e => setSearchCountry(e.target.value)}
        >
          {SEARCH_REGIONS.map(([code, label]) => (
            <option key={code} value={code}>{label}</option>
          ))}
        </select>
      </div>

      <div className="form-group">
        <Toggle checked={row.emailEnabled} disabled={busy} label="Send by email (main)" onChange={v => save({ emailEnabled: v })} />

        <label style={{ marginTop: 12 }}>Team emails (receive automatic Weekly &amp; Monthly reports)</label>
        <input
          className="field-input"
          type="text"
          name="digest-team-emails"
          autoComplete="off"
          value={teamList}
          onChange={e => setTeamList(e.target.value)}
          placeholder="teammate@digi-tx.com, other@digi-tx.com"
        />

        <label style={{ marginTop: 12 }}>Client emails (receive Monthly report on the 1st if auto-send is ON, or manual approval)</label>
        <input
          className="field-input"
          type="text"
          name="digest-client-emails"
          autoComplete="off"
          value={emails}
          onChange={e => setEmails(e.target.value)}
          placeholder="name@company.com, other@company.com"
        />
        <p className="form-hint">Separate with commas. Up to 10 per list. Everyone on a list sees the other addresses on that list.</p>
      </div>

      <div className="form-group">
        <Toggle checked={row.slackEnabled} disabled={busy} label="Also send to Slack (optional)" onChange={v => save({ slackEnabled: v })} />
        <input
          className="field-input"
          style={{ marginTop: 8, WebkitTextSecurity: 'disc' }}
          type="text"
          name="slack-webhook-url"
          autoComplete="off"
          data-lpignore="true"
          data-1p-ignore="true"
          placeholder={row.hasWebhook ? `Saved (${row.webhookHint}). Paste a new URL to replace it.` : 'https://hooks.slack.com/services/… (leave empty to skip Slack)'}
          value={webhook}
          onChange={e => setWebhook(e.target.value)}
        />
      </div>

      <div className="form-group">
        <label>One-time dashboard login shown on next client email (optional)</label>
        <input
          className="field-input"
          type="text"
          name="dashboard-username"
          autoComplete="off"
          placeholder="Username"
          value={loginUser}
          onChange={e => setLoginUser(e.target.value)}
        />
        <input
          className="field-input"
          style={{ marginTop: 8, WebkitTextSecurity: 'disc' }}
          type="text"
          name="dashboard-password-once"
          autoComplete="off"
          data-lpignore="true"
          data-1p-ignore="true"
          placeholder={row.hasLoginPassword ? 'A password is saved. Type a new one to replace it.' : 'Password (optional)'}
          value={loginPw}
          onChange={e => setLoginPw(e.target.value)}
        />
        <p className="form-hint">
          Leave blank if you only want the dashboard link in the email. If a password is saved, it goes out in the next client email only and is then deleted.
        </p>
        {row.hasLoginPassword && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={busy}
            onClick={() => window.confirm('Delete the saved password?') && save({ loginPassword: '' }, 'Saved password deleted.')}
          >
            Delete saved password
          </button>
        )}
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: 8 }}>{error}</div>}
      <div className="controls-row" style={{ marginBottom: 0 }}>
        <button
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
          <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => window.confirm('Remove the saved Slack webhook?') && save({ slackWebhookUrl: '' })}>
            Remove webhook
          </button>
        )}
      </div>
    </div>
  );
}

export default function Digests() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [tab, setTab] = useState('drafts');
  const [digests, setDigests] = useState(null);
  const [delivery, setDelivery] = useState(null);
  const [clientList, setClientList] = useState([]);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const [testing, setTestingState] = useState(store.get('digest-testing', '1') === '1');
  const [testEmail, setTestEmailState] = useState(store.get('digest-test-email', ''));
  const [testSlack, setTestSlack] = useState(false);
  const [genClient, setGenClient] = useState('');
  const [genType, setGenType] = useState('weekly');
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
      setNotice('Started. Drafts appear in about a minute; this page refreshes by itself.');
      pollForDrafts();
    } catch (err) {
      setError(errText(err));
    }
  }

  return (
    <div>
      <div className="controls-row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>SEO Reports &amp; Digests</h2>
        {isAdmin && (
          <div className="seg">
            <button className={`seg-btn ${tab === 'drafts' ? 'active' : ''}`} onClick={() => setTab('drafts')}>Drafts</button>
            <button className={`seg-btn ${tab === 'delivery' ? 'active' : ''}`} onClick={() => setTab('delivery')}>Delivery settings</button>
          </div>
        )}
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: 12 }}>{error}</div>}
      {notice && <div className="alert alert-ok" style={{ marginBottom: 12 }}>{notice}</div>}

      {(tab === 'drafts' || !isAdmin) && (
        <>
          <div className="test-panel">
            <Toggle checked={testing} onChange={setTesting} label={testing ? 'Testing mode: ON (nothing goes to clients)' : 'Testing mode: OFF (Approve & send is real)'} />
            {testing && (
              <>
                <div className="form-group" style={{ marginTop: 12 }}>
                  <label>Send tests to this email address</label>
                  <input className="field-input" value={testEmail} onChange={e => setTestEmail(e.target.value)} placeholder="your own email" />
                </div>
                <label className="switch-row" style={{ marginBottom: 12 }}>
                  <input type="checkbox" checked={testSlack} onChange={e => setTestSlack(e.target.checked)} />
                  <span>Also post the test to the client's Slack channel (leave off unless that channel is yours)</span>
                </label>
                <div className="controls-row" style={{ marginBottom: 0 }}>
                  <select className="field-input" style={{ width: 'auto' }} value={genClient} onChange={e => setGenClient(e.target.value)}>
                    {clientList.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <select className="field-input" style={{ width: 'auto' }} value={genType} onChange={e => setGenType(e.target.value)}>
                    <option value="weekly">Weekly report</option>
                    <option value="monthly">Monthly report</option>
                  </select>
                  <button
                    className="btn btn-sm"
                    disabled={!genClient}
                    onClick={() => window.confirm(`Create a fresh ${genType} draft now? This replaces the current ${genType} draft for the chosen client.`) && generate({ clientId: genClient, reportType: genType, force: true })}
                  >
                    Generate fresh draft now
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="controls-row">
            <button className="btn btn-secondary btn-sm" onClick={load}>Refresh</button>
            {!testing && isAdmin && (
              <>
                <button className="btn btn-secondary btn-sm" onClick={() => generate({ reportType: 'weekly', force: false })}>Create missing weekly drafts</button>
                <button className="btn btn-secondary btn-sm" onClick={() => generate({ reportType: 'monthly', force: false })}>Create missing monthly drafts</button>
              </>
            )}
            <span className="subtitle">Nothing goes to clients until you click {testing ? 'Send test' : 'Approve & send to client'} (unless auto-send is ON for Monthly).</span>
          </div>

          {!digests && !error && <p className="subtitle">Loading…</p>}
          {digests && digests.length === 0 && <p className="subtitle">No drafts yet. Use Testing mode above to generate a weekly or monthly draft, or turn on reporting in Delivery settings.</p>}
          {digests && digests.map(d => (
            <DigestCard
              key={`${d.id}-${d.updatedAt}`}
              digest={d}
              isAdmin={isAdmin}
              testing={testing}
              testEmail={testEmail}
              testSlack={testSlack}
              onChanged={load}
              setNotice={setNotice}
            />
          ))}
        </>
      )}

      {isAdmin && tab === 'delivery' && (
        <>
          {!delivery && !error && <p className="subtitle">Loading…</p>}
          {delivery && delivery.length === 0 && <p className="subtitle">No clients yet.</p>}
          {delivery && delivery.map(r => <DeliveryRow key={r.id} row={r} onSaved={load} setNotice={setNotice} />)}
        </>
      )}
    </div>
  );
}
