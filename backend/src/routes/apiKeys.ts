import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { query } from '../db';
import { API_KEY_PREFIX, authRequired, hashApiKey, requireOrgRole } from '../middleware/auth';

// Each user manages their own keys. A key acts as its owner, so only
// admins (who already have full access to their org) may create them.
const router = Router();
router.use(authRequired);
router.use(requireOrgRole('org_admin'));

const createSchema = z.object({ name: z.string().trim().min(1).max(80) });

const COLS = `id, name, key_prefix, created_at, last_used_at, revoked_at`;

router.get('/', async (req, res) => {
  const { rows } = await query(
    `SELECT ${COLS} FROM api_keys WHERE user_id = $1 ORDER BY revoked_at NULLS FIRST, created_at DESC`,
    [req.user!.sub],
  );
  res.json(rows);
});

router.post('/', async (req, res) => {
  const { name } = createSchema.parse(req.body);
  const key = API_KEY_PREFIX + crypto.randomBytes(32).toString('base64url');
  const { rows } = await query(
    `INSERT INTO api_keys (user_id, name, key_prefix, key_hash) VALUES ($1, $2, $3, $4) RETURNING ${COLS}`,
    [req.user!.sub, name, key.slice(0, API_KEY_PREFIX.length + 6), hashApiKey(key)],
  );
  // The raw key is returned exactly once and never stored.
  res.status(201).json({ ...rows[0], key });
});

router.delete('/:id', async (req, res) => {
  const { rowCount } = await query(
    `UPDATE api_keys SET revoked_at = NOW() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL`,
    [req.params.id, req.user!.sub],
  );
  if (rowCount === 0) {
    res.status(404).json({ error: 'api key not found' });
    return;
  }
  res.status(204).end();
});

export default router;
