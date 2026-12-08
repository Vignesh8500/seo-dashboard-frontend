import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import api from '../api';
import { useToast } from '../hooks/useAppContexts';
import { errText } from '../utils/format';

export default function AddClient() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [form, setForm] = useState({ name: '', ga4PropertyId: '', gscSiteUrl: '', semrushDomain: '', cmsApiKey: '' });
  const [showCmsKey, setShowCmsKey] = useState(false);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  function update(field, value) {
    setForm(prev => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.post('/api/clients', form);
      toast(`Verified and added "${form.name}". Initial data sync started.`, { type: 'success', title: 'Client added' });
      navigate(`/dashboard/${res.data.id}`);
    } catch (err) {
      setError(errText(err, 'Something went wrong. Check the values and try again.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ maxWidth: 620, margin: '0 auto' }}>
      <Link to="/" className="muted-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, textDecoration: 'none', marginBottom: 12 }}>
        <ArrowLeft size={14} /> Back to clients
      </Link>

      <div className="page-header">
        <div>
          <h2>Add a client</h2>
          <p className="subtitle">Connections are verified live against GA4, Search Console, and optional CMS keys before saving.</p>
        </div>
      </div>

      <form className="panel" onSubmit={handleSubmit}>
        {error && <div className="alert alert-error">{error}</div>}

        <div className="eyebrow" style={{ marginBottom: 12 }}>Required Properties</div>

        <div className="form-group">
          <label>Client name</label>
          <input required value={form.name} onChange={e => update('name', e.target.value)} placeholder="Acme Corp" />
        </div>

        <div className="grid grid-2">
          <div className="form-group">
            <label>GA4 Property ID</label>
            <input required className="mono" value={form.ga4PropertyId} onChange={e => update('ga4PropertyId', e.target.value)} placeholder="123456789" />
            <p className="form-hint">GA4 Admin → Property Settings → Property ID</p>
          </div>

          <div className="form-group">
            <label>Search Console Site URL</label>
            <input required className="mono" value={form.gscSiteUrl} onChange={e => update('gscSiteUrl', e.target.value)} placeholder="https://www.clientsite.com/" />
            <p className="form-hint">Exact match (or <code>sc-domain:example.com</code>)</p>
          </div>
        </div>

        <div style={{ borderTop: '1px solid var(--border)', margin: '8px 0 16px', paddingTop: 16 }}>
          <div className="eyebrow" style={{ marginBottom: 12 }}>Optional Integrations</div>

          <div className="form-group">
            <label>Semrush Domain <span className="muted-sm" style={{ fontWeight: 400 }}>(optional)</span></label>
            <input value={form.semrushDomain} onChange={e => update('semrushDomain', e.target.value)} placeholder="clientsite.com" />
            <p className="form-hint">Requires an API-enabled Semrush plan. Leave blank if not configured.</p>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Webflow/WordPress API key <span className="muted-sm" style={{ fontWeight: 400 }}>(optional)</span></label>
            <div className="input-with-toggle">
              <input
                type={showCmsKey ? 'text' : 'password'}
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                value={form.cmsApiKey}
                onChange={e => update('cmsApiKey', e.target.value)}
                placeholder="Webflow Site Token, or WordPress username:app_password"
              />
              <button
                type="button"
                className="input-toggle"
                onClick={() => setShowCmsKey(s => !s)}
                title={showCmsKey ? 'Hide API key' : 'Show API key'}
              >
                {showCmsKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <p className="form-hint">
              Webflow: Site API Token (<code>sites:read</code>, <code>pages:read</code>, <code>cms:read</code>). WordPress: <code>username:application_password</code>.
            </p>
          </div>
        </div>

        <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Link to="/" className="btn btn-secondary">Cancel</Link>
          <button className="btn" disabled={loading}>
            {loading ? <><span className="spinner" /> Verifying connections…</> : <><CheckCircle2 size={15} /> Verify &amp; Add Client</>}
          </button>
        </div>
      </form>
    </div>
  );
}
