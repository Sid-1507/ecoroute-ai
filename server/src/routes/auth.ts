import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool } from '../db/pool';
import {
  COOKIE_NAME,
  getCookieOptions,
  requireAuth,
  signAuthToken,
} from '../middleware/auth';
import type { AuthUser } from '../types/auth';

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

authRouter.post('/register', async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Validation failed',
        details: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      });
      return;
    }

    const { name, password } = parsed.data;
    const email = parsed.data.email.toLowerCase();
    const passwordHash = await bcrypt.hash(password, 10);

    // Public signup always gets the lowest-privilege role
    const { rows } = await pool.query<AuthUser>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'driver')
       RETURNING id, name, email, role`,
      [name, email, passwordHash],
    );

    const user = rows[0];
    res.cookie(COOKIE_NAME, signAuthToken(user), {
      ...getCookieOptions(),
      maxAge: SEVEN_DAYS_MS,
    });
    res.status(201).json({ user });
  } catch (err: unknown) {
    if (typeof err === 'object' && err !== null && 'code' in err && err.code === '23505') {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Validation failed',
        details: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const { rows } = await pool.query<AuthUser & { password_hash: string }>(
      `SELECT id, name, email, role, password_hash
       FROM users
       WHERE email = $1`,
      [email],
    );

    const row = rows[0];
    if (!row) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const matches = await bcrypt.compare(parsed.data.password, row.password_hash);
    if (!matches) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const user: AuthUser = {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
    };

    res.cookie(COOKIE_NAME, signAuthToken(user), {
      ...getCookieOptions(),
      maxAge: SEVEN_DAYS_MS,
    });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, getCookieOptions());
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});