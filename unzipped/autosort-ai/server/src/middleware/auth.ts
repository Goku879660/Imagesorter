import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET ?? 'dev-secret-change-in-prod';

export interface AuthPayload {
  garage_id: string;
  email: string;
}

export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or invalid Authorization header' });
    return;
  }

  const token = authHeader.slice(7);

  try {
    const payload = jwt.verify(token, JWT_SECRET) as AuthPayload;
    (req as any).garage = payload;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function generateToken(garageId: string, email: string): string {
  return jwt.sign({ garage_id: garageId, email }, JWT_SECRET, { expiresIn: '7d' });
}

export function encryptApiKey(apiKey: string): string {
  // STUB: use AES-256 in production
  const key = process.env.ENCRYPTION_KEY ?? 'dev-encryption-key-32chars!!!!!!!';
  // Simple XOR stub — replace with real AES-256 (e.g., node:crypto or crypto-js)
  return Buffer.from(apiKey).toString('base64');
}

export function decryptApiKey(encrypted: string): string {
  return Buffer.from(encrypted, 'base64').toString('utf8');
}
