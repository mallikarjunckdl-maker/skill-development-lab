import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { isTokenRevoked, pruneExpiredRevocations } from './db.ts';

// Use process.env.JWT_SECRET when provided; fall back to an ephemeral cryptographic key in memory.
const JWT_SECRET =
  process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length > 0
    ? process.env.JWT_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL = '7d';
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

export interface JwtPayload {
  sub: number;
  email: string;
  jti: string;
  exp?: number;
  iat?: number;
}

export interface AuthenticatedRequest extends Request {
  user?: {
    id: number;
    email: string;
    jti: string;
    exp: number;
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

export function signToken(userId: number, email: string): string {
  const jti = crypto.randomUUID();
  return jwt.sign({ sub: userId, email, jti }, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: TOKEN_TTL,
  });
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }) as unknown as JwtPayload;
    const userId = Number(decoded.sub);
    if (!Number.isInteger(userId) || userId <= 0 || !decoded.jti || !decoded.email) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }

    if (isTokenRevoked(decoded.jti)) {
      res.status(401).json({ error: 'Session has been signed out. Please sign in again.' });
      return;
    }

    req.user = {
      id: userId,
      email: decoded.email,
      jti: decoded.jti,
      exp: decoded.exp ?? Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
    };

    // Opportunistically clean expired revocation entries
    if (Math.random() < 0.05) {
      pruneExpiredRevocations();
    }

    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}
