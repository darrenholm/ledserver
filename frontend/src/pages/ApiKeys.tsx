import { useEffect, useState } from 'react';
import { apiKeys as keysApi } from '../api/endpoints';
import type { ApiKey } from '../types';

export default function ApiKeys() {
  const [list, setList] = useState<ApiKey[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [newKey, setNewKey] = useState<ApiKey | null>(null);
  const [copied, setCopied] = useState(false);

  const refresh = () => {
    keysApi
      .list()
      .then(setList)
      .catch((e) => setErr((e as Error).message));
  };

  useEffect(() => {
    refresh();
  }, []);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setCreating(true);
    try {
      const k = await keysApi.create(name.trim());
      setNewKey(k);
      setCopied(false);
      setName('');
      refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const onCopy = async () => {
    if (!newKey?.key) return;
    try {
      await navigator.clipboard.writeText(newKey.key);
      setCopied(true);
    } catch {
      setErr('Could not copy automatically — select the key and copy it by hand.');
    }
  };

  const onRevoke = async (k: ApiKey) => {
    if (!confirm(`Revoke API key "${k.name}"? Anything using it stops working immediately.`)) return;
    try {
      await keysApi.revoke(k.id);
      if (newKey?.id === k.id) setNewKey(null);
      refresh();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className="stack">
      <h1 style={{ margin: 0 }}>API keys</h1>
      <div className="muted" style={{ fontSize: 13 }}>
        For scripts and tools (like Claude) that upload media or update playlists on their own. A key
        works as you, with your access, until you revoke it. Browser logins still expire after 12 hours.
      </div>

      {err && <div className="error-banner">{err}</div>}

      {newKey?.key && (
        <div className="success-banner">
          <div style={{ marginBottom: 8 }}>
            <strong>Copy this key now.</strong> It is only shown once.
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <code style={{ wordBreak: 'break-all', userSelect: 'all', flex: '1 1 300px' }}>{newKey.key}</code>
            <button type="button" onClick={onCopy}>{copied ? 'Copied' : 'Copy'}</button>
            <button type="button" className="secondary" onClick={() => setNewKey(null)}>Done</button>
          </div>
        </div>
      )}

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Create a key</h2>
        <form onSubmit={onCreate} className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ flex: '1 1 240px' }}>
            <label>Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Claude uploads"
              maxLength={80}
              required
            />
          </div>
          <div>
            <button type="submit" disabled={creating || !name.trim()}>
              {creating ? 'Creating…' : 'Create key'}
            </button>
          </div>
        </form>
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Your keys</h2>
        </div>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Key</th>
              <th>Created</th>
              <th>Last used</th>
              <th style={{ textAlign: 'right' }}></th>
            </tr>
          </thead>
          <tbody>
            {list.map((k) => (
              <tr key={k.id} style={k.revoked_at ? { opacity: 0.5 } : undefined}>
                <td>{k.name}</td>
                <td><code>{k.key_prefix}…</code></td>
                <td className="muted">{new Date(k.created_at).toLocaleString()}</td>
                <td className="muted">{k.last_used_at ? new Date(k.last_used_at).toLocaleString() : 'never'}</td>
                <td style={{ textAlign: 'right' }}>
                  {k.revoked_at ? (
                    <span className="muted">revoked</span>
                  ) : (
                    <button className="danger" onClick={() => onRevoke(k)}>Revoke</button>
                  )}
                </td>
              </tr>
            ))}
            {list.length === 0 && (
              <tr>
                <td colSpan={5} className="muted" style={{ textAlign: 'center', padding: 24 }}>
                  No API keys yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
