import { NextFunction, Request, Response } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { query } from '../db';

/** Prefix that marks a long-lived API key (vs. a browser-session JWT). */
export const API_KEY_PREFIX = 'lsk_';

export function hashApiKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex');
}

/** Resolve an API key to the current identity of the user who owns it. */
async function userForApiKey(key: string): Promise<AuthPayload | null> {
  const { rows } = await query<{ key_id: string; id: string; username: string; role: Role; organization_id: string | null }>(
    `SELECT k.id AS key_id, u.id, u.username, u.role, u.organization_id
       FROM api_keys k JOIN users u ON u.id = k.user_id
      WHERE k.key_hash = $1 AND k.revoked_at IS NULL`,
    [hashApiKey(key)],
  );
  const row = rows[0];
  if (!row) return null;
  // Best-effort usage stamp; never block or fail the request on it.
  query(`UPDATE api_keys SET last_used_at = NOW() WHERE id = $1`, [row.key_id]).catch(() => undefined);
  return { sub: row.id, username: row.username, role: row.role, orgId: row.organization_id };
}

export type Role = 'super_admin' | 'org_admin' | 'org_operator' | 'org_viewer';

export interface AuthPayload {
  sub: string;              // user id
  username: string;
  role: Role;
  orgId: string | null;     // null for super_admin
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthPayload;
    /** Effective organization scope for the request — user's org, or super-admin override, or null = unscoped. */
    orgScope?: string | null;
  }
}

export function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, config.jwt.secret, { expiresIn: config.jwt.expiresIn } as jwt.SignOptions);
}

export async function authRequired(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.header('authorization');
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'missing bearer token' });
    return;
  }
  const token = header.slice('Bearer '.length);
  let decoded: AuthPayload;
  if (token.startsWith(API_KEY_PREFIX)) {
    const user = await userForApiKey(token);
    if (!user) {
      res.status(401).json({ error: 'invalid api key' });
      return;
    }
    decoded = user;
  } else {
    try {
      decoded = jwt.verify(token, config.jwt.secret) as AuthPayload;
    } catch {
      res.status(401).json({ error: 'invalid token' });
      return;
    }
  }
  req.user = decoded;
  if (decoded.role === 'super_admin') {
    const override = (req.query.orgId as string | undefined) ?? req.header('x-org-id') ?? undefined;
    req.orgScope = override && override !== 'all' ? override : null;
  } else {
    req.orgScope = decoded.orgId;
  }
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'unauthenticated' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'forbidden' });
      return;
    }
    next();
  };
}

/** Super-admin always passes; otherwise the user's role must be in `roles`. */
export function requireOrgRole(...roles: Role[]) {
  return requireRole('super_admin', ...roles);
}
