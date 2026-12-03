import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import {
  adContracts as adContractsApi,
  devices as devicesApi,
  rentals as rentalsApi,
  type AdContract,
} from '../api/endpoints';
import type { AdminRental, Device, RentalStatus } from '../types';

/**
 * Front desk: a plain-language home screen for day-to-day sign work.
 * Read-only — it pulls from the same APIs as Devices / Ad rentals /
 * Ad contracts and links into those pages for any change, so nothing
 * here can email a client or touch a sign.
 */

const DAY = 24 * 60 * 60 * 1000;

/** "2025-12-01" or "2025-12-01T00:00:00.000Z" → local Date at midnight (no TZ shift). */
function toDay(s: string | null): Date | null {
  if (!s) return null;
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function today(): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}

function fmtDay(d: Date | null, withYear = true): string {
  if (!d) return '—';
  return d.toLocaleDateString('en-CA', {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
  });
}

function fmtRange(start: string | null, end: string | null): string {
  const s = toDay(start);
  const e = toDay(end);
  if (e && e.getFullYear() >= 2099) return `${fmtDay(s)} – ongoing`;
  if (s && e && s.getFullYear() === e.getFullYear()) return `${fmtDay(s, false)} – ${fmtDay(e)}`;
  return `${fmtDay(s)} – ${fmtDay(e)}`;
}

function daysLeft(end: string | null): number | null {
  const e = toDay(end);
  if (!e) return null;
  return Math.round((e.getTime() - today().getTime()) / DAY);
}

function fmtMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat('en-CA', { style: 'currency', currency: currency || 'CAD' }).format(cents / 100);
}

function ago(iso: string | null): string {
  if (!iso) return 'never';
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs} hr ago`;
  return `${Math.round(hrs / 24)} days ago`;
}

const STATUS: Record<RentalStatus, { label: string; bg: string; fg: string }> = {
  active: { label: 'Playing', bg: 'rgba(63,191,111,0.15)', fg: '#6ee7a0' },
  approved: { label: 'Booked', bg: 'rgba(79,140,255,0.15)', fg: '#9cbcff' },
  pending_review: { label: 'Needs your OK', bg: 'rgba(230,181,74,0.18)', fg: '#f3cf7d' },
  pending_payment: { label: 'Waiting for payment', bg: 'rgba(230,181,74,0.18)', fg: '#f3cf7d' },
  expired: { label: 'Ended', bg: 'rgba(154,161,173,0.15)', fg: '#c3c8d1' },
  rejected: { label: 'Turned down', bg: 'rgba(227,93,93,0.15)', fg: '#f19a9a' },
  cancelled: { label: 'Cancelled', bg: 'rgba(227,93,93,0.15)', fg: '#f19a9a' },
};

function StatusPill({ status }: { status: RentalStatus }) {
  const s = STATUS[status] ?? STATUS.expired;
  return (
    <span className="pill" style={{ background: s.bg, color: s.fg, fontSize: 13 }}>
      {s.label}
    </span>
  );
}

/** Where to send someone who wants to change or renew this ad. */
function adLink(r: AdminRental): string {
  return r.contract_id ? `/ad-contracts/${r.contract_id}` : `/rentals/${r.id}`;
}

const BIG_BTN: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  background: '#c2410c',
  color: '#fff',
  padding: '12px 20px',
  borderRadius: 10,
  fontSize: 16,
  fontWeight: 600,
  minHeight: 46,
  textDecoration: 'none',
};

const SMALL_BTN: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  background: 'var(--surface-2)',
  color: 'var(--text)',
  border: '1px solid var(--border)',
  padding: '9px 14px',
  borderRadius: 8,
  fontSize: 14,
  minHeight: 42,
  textDecoration: 'none',
  whiteSpace: 'nowrap',
};

function SignCard({ device, adsRunning }: { device: Device; adsRunning: number }) {
  const [shot, setShot] = useState<string | null>(null);
  const [shotAt, setShotAt] = useState<string | null>(null);
  const [shotBroken, setShotBroken] = useState(false);
  // Live check: the online flag on the device row is only refreshed when
  // someone opens the sign, so ask the sign directly instead of trusting it.
  const [live, setLive] = useState<'checking' | 'on' | 'off' | 'unknown'>('checking');
  const [checkedAt, setCheckedAt] = useState<string | null>(device.last_seen_at);

  useEffect(() => {
    devicesApi
      .getScreenshot(device.id)
      .then((r) => {
        setShot(r.url);
        setShotAt(r.at);
      })
      .catch(() => undefined);
    devicesApi
      .status(device.id)
      .then((s) => {
        setLive(s.online ? 'on' : 'off');
        setCheckedAt(new Date().toISOString());
      })
      .catch(() => setLive('unknown'));
  }, [device.id]);

  const pill =
    live === 'checking'
      ? { cls: '', text: 'Checking…', style: { background: 'var(--surface-2)', color: 'var(--text-dim)' } }
      : live === 'on'
        ? { cls: 'online', text: 'Online', style: {} }
        : live === 'off'
          ? { cls: 'offline', text: 'Offline', style: {} }
          : { cls: 'offline', text: "Couldn't reach", style: {} };

  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, borderRadius: 12 }}>
      <div className="row between" style={{ flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 18 }}>{device.name}</h3>
          {device.location && <div className="muted">{device.location}</div>}
        </div>
        <span className={`pill ${pill.cls}`} style={{ fontSize: 13, ...pill.style }}>
          {pill.text}
        </span>
      </div>
      <div
        style={{
          background: '#000',
          borderRadius: 8,
          aspectRatio: device.width_px && device.height_px ? `${device.width_px} / ${device.height_px}` : '16 / 7',
          maxHeight: 220,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {shot && !shotBroken ? (
          <img
            src={shot}
            alt={`Last picture of ${device.name}`}
            onError={() => setShotBroken(true)}
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
          />
        ) : (
          <span className="muted" style={{ textAlign: 'center', padding: 12 }}>
            {shot ? 'Picture has expired' : 'No picture yet'} — open the sign and click “See what’s on screen”
          </span>
        )}
      </div>
      {shot && !shotBroken && shotAt && (
        <div className="muted" style={{ marginTop: -8 }}>Picture taken {ago(shotAt)}</div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
        <div>
          <div className="muted">Ads running</div>
          <div style={{ fontWeight: 600, fontSize: 16 }}>{adsRunning}</div>
        </div>
        <div>
          <div className="muted">Size</div>
          <div style={{ fontWeight: 600, fontSize: 16 }}>
            {device.width_px && device.height_px ? `${device.width_px} × ${device.height_px}` : '—'}
          </div>
        </div>
        <div>
          <div className="muted">Last checked in</div>
          <div style={{ fontWeight: 600, fontSize: 16 }}>{live === 'checking' ? '…' : ago(checkedAt)}</div>
        </div>
      </div>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <Link to={`/devices/${device.id}`} style={SMALL_BTN}>Open sign</Link>
        <Link to={`/devices/${device.id}`} style={SMALL_BTN}>Add an ad to this sign</Link>
      </div>
    </section>
  );
}

export default function FrontDesk() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin';
  const canSeeContracts = isSuperAdmin || user?.role === 'org_admin';

  const [devices, setDevices] = useState<Device[]>([]);
  const [ads, setAds] = useState<AdminRental[]>([]);
  const [contracts, setContracts] = useState<AdContract[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'current' | 'ended'>('current');

  useEffect(() => {
    const jobs: Promise<unknown>[] = [devicesApi.list().then(setDevices)];
    if (isSuperAdmin) jobs.push(rentalsApi.list({ limit: 500 }).then(setAds));
    if (canSeeContracts) jobs.push(adContractsApi.list({}).then(setContracts).catch(() => undefined));
    Promise.all(jobs)
      .catch((e) => setErr((e as Error).message))
      .finally(() => setLoading(false));
  }, [isSuperAdmin, canSeeContracts]);

  const contractById = useMemo(() => {
    const m: Record<string, AdContract> = {};
    for (const c of contracts) m[c.id] = c;
    return m;
  }, [contracts]);

  /** Rental rows booked through a contract carry $0; the real price is on the contract. */
  function price(r: AdminRental): string {
    if (r.amount_cents > 0) return fmtMoney(r.amount_cents, r.currency);
    const c = r.contract_id ? contractById[r.contract_id] : undefined;
    if (c?.amount_cents != null) {
      const per = c.term_unit && c.term_count ? ` / ${c.term_count > 1 ? `${c.term_count} ` : ''}${c.term_unit}${c.term_count > 1 ? 's' : ''}` : '';
      return `${fmtMoney(c.amount_cents, c.currency)}${per}`;
    }
    return '—';
  }

  const runningByDevice = useMemo(() => {
    const m: Record<string, number> = {};
    for (const a of ads) if (a.status === 'active') m[a.device_id] = (m[a.device_id] ?? 0) + 1;
    return m;
  }, [ads]);

  const needsAttention = ads.filter((a) => a.status === 'pending_review' || a.status === 'pending_payment');

  const endingSoon = ads
    .filter((a) => (a.status === 'active' || a.status === 'approved'))
    .filter((a) => {
      const d = daysLeft(a.end_date);
      return d !== null && d >= 0 && d <= 30;
    })
    .sort((a, b) => (daysLeft(a.end_date) ?? 0) - (daysLeft(b.end_date) ?? 0));

  // Ended in the last 30 days, one row per advertiser + sign (latest wins).
  const justEnded = useMemo(() => {
    const seen = new Set<string>();
    return ads
      .filter((a) => a.status === 'expired')
      .filter((a) => {
        const d = daysLeft(a.end_date);
        return d !== null && d < 0 && d >= -30;
      })
      .sort((a, b) => (toDay(b.end_date)?.getTime() ?? 0) - (toDay(a.end_date)?.getTime() ?? 0))
      .filter((a) => {
        const k = `${a.advertiser_name}|${a.device_id}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
  }, [ads]);

  const tableRows = ads
    .filter((a) =>
      filter === 'current'
        ? ['active', 'approved', 'pending_review', 'pending_payment'].includes(a.status)
        : ['expired', 'rejected', 'cancelled'].includes(a.status),
    )
    .sort((a, b) =>
      filter === 'current'
        ? (toDay(a.end_date)?.getTime() ?? 0) - (toDay(b.end_date)?.getTime() ?? 0)
        : (toDay(b.end_date)?.getTime() ?? 0) - (toDay(a.end_date)?.getTime() ?? 0),
    );

  const firstDevice = devices[0];

  return (
    <div className="stack" style={{ gap: 24, maxWidth: 1240 }}>
      <div className="row between" style={{ flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <div className="muted" style={{ fontSize: 14 }}>
            {new Date().toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
          </div>
          <h1 style={{ margin: '2px 0 0', fontSize: 30 }}>Front desk</h1>
        </div>
        {firstDevice && (
          <Link
            to={devices.length === 1 ? `/devices/${firstDevice.id}` : '/devices'}
            style={BIG_BTN}
          >
            + Add an ad
          </Link>
        )}
      </div>

      {err && <div className="error-banner">{err}</div>}
      {loading && <div className="muted">Loading…</div>}

      {needsAttention.length > 0 && (
        <section className="card" style={{ borderColor: '#e6b54a', borderRadius: 12 }}>
          <h2 style={{ margin: '0 0 4px', fontSize: 18 }}>Waiting on you</h2>
          <div className="muted" style={{ marginBottom: 10 }}>
            Online bookings that need approval or payment before they go up.
          </div>
          {needsAttention.map((a) => (
            <div key={a.id} className="row between" style={{ flexWrap: 'wrap', padding: '10px 0', borderTop: '1px solid var(--border)' }}>
              <div>
                <div style={{ fontWeight: 600 }}>{a.advertiser_business || a.advertiser_name}</div>
                <div className="muted">{a.device_name} · {fmtRange(a.start_date, a.end_date)}</div>
              </div>
              <div className="row" style={{ gap: 10 }}>
                <StatusPill status={a.status} />
                <Link to={`/rentals/${a.id}`} style={SMALL_BTN}>Review</Link>
              </div>
            </div>
          ))}
        </section>
      )}

      {devices.length > 0 && (
        <div>
          <h2 style={{ margin: '0 0 12px', fontSize: 20 }}>Your signs</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 16 }}>
            {devices.map((d) => (
              <SignCard key={d.id} device={d} adsRunning={runningByDevice[d.id] ?? 0} />
            ))}
          </div>
        </div>
      )}

      {isSuperAdmin && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
            <section className="card" style={{ borderRadius: 12 }}>
              <h2 style={{ margin: '0 0 4px', fontSize: 18 }}>Ending in the next 30 days</h2>
              <div className="muted" style={{ marginBottom: 10 }}>Call these clients about renewing.</div>
              {endingSoon.length === 0 && <div className="muted">Nothing ending soon.</div>}
              {endingSoon.map((a) => (
                <div key={a.id} className="row between" style={{ flexWrap: 'wrap', padding: '10px 0', borderTop: '1px solid var(--border)' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{a.advertiser_business || a.advertiser_name}</div>
                    <div className="muted">
                      {a.device_name} · ends {fmtDay(toDay(a.end_date))} · {daysLeft(a.end_date)} days left
                    </div>
                  </div>
                  <Link to={adLink(a)} style={SMALL_BTN}>Renew</Link>
                </div>
              ))}
            </section>

            <section className="card" style={{ borderRadius: 12 }}>
              <h2 style={{ margin: '0 0 4px', fontSize: 18 }}>Just ended</h2>
              <div className="muted" style={{ marginBottom: 10 }}>Came off a sign in the last 30 days. Worth a call.</div>
              {justEnded.length === 0 && <div className="muted">Nothing ended recently.</div>}
              {justEnded.map((a) => (
                <div key={a.id} className="row between" style={{ flexWrap: 'wrap', padding: '10px 0', borderTop: '1px solid var(--border)' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{a.advertiser_business || a.advertiser_name}</div>
                    <div className="muted">{a.device_name} · ended {fmtDay(toDay(a.end_date))}</div>
                  </div>
                  <Link to={adLink(a)} style={SMALL_BTN}>Book again</Link>
                </div>
              ))}
            </section>
          </div>

          <section>
            <div className="row between" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>All ads</h2>
              <div role="group" aria-label="Show" className="row" style={{ gap: 4, background: 'var(--surface-2)', padding: 4, borderRadius: 10 }}>
                {(['current', 'ended'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilter(f)}
                    aria-pressed={filter === f}
                    style={{
                      background: filter === f ? 'var(--surface)' : 'transparent',
                      color: filter === f ? 'var(--text)' : 'var(--text-dim)',
                      border: filter === f ? '1px solid var(--border)' : '1px solid transparent',
                      fontWeight: 600,
                      minHeight: 38,
                    }}
                  >
                    {f === 'current' ? 'Running & booked' : 'Ended'}
                  </button>
                ))}
              </div>
            </div>
            <div className="card" style={{ padding: 0, overflowX: 'auto', borderRadius: 12 }}>
              <table style={{ minWidth: 760 }}>
                <thead>
                  <tr>
                    <th>Advertiser</th>
                    <th>Sign</th>
                    <th>Runs</th>
                    <th>Price</th>
                    <th>Status</th>
                    <th><span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Open</span></th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows.length === 0 && (
                    <tr><td colSpan={6} className="muted">No ads here.</td></tr>
                  )}
                  {tableRows.map((a) => {
                    const left = daysLeft(a.end_date);
                    return (
                      <tr key={a.id}>
                        <td style={{ fontWeight: 600 }}>{a.advertiser_business || a.advertiser_name}</td>
                        <td>{a.device_name}</td>
                        <td>
                          {fmtRange(a.start_date, a.end_date)}
                          {a.status === 'active' && left !== null && left >= 0 && left <= 30 && (
                            <div className="muted">{left} days left</div>
                          )}
                        </td>
                        <td>{price(a)}</td>
                        <td><StatusPill status={a.status} /></td>
                        <td style={{ textAlign: 'right' }}>
                          <Link to={adLink(a)} style={SMALL_BTN}>Open</Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
