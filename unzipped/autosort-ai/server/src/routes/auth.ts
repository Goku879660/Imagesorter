import { Router, Request, Response } from 'express';
import { generateToken, encryptApiKey } from '../middleware/auth';
import prisma from '../models/db';

const router = Router();

// POST /auth/register
router.post('/register', async (req: Request, res: Response) => {
  const { name, email, ai_provider, api_key } = req.body;
  if (!name || !email) {
    res.status(400).json({ error: 'name and email required' });
    return;
  }

  try {
    const existingGarage = await prisma.garage.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingGarage) {
      res.status(409).json({ error: 'Garage already exists for this email address' });
      return;
    }

    const garage = await prisma.garage.create({
      data: {
        name,
        email,
        aiProvider: ai_provider ?? 'google',
        apiKeyEncrypted: api_key ? encryptApiKey(api_key) : null,
        enhancementDefault: 'Selective',
      },
      select: { id: true },
    });

    const token = generateToken(garage.id, email);
    res.status(201).json({ garage_id: garage.id, token });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Failed to create garage' });
  }
});

// POST /auth/login
router.post('/login', async (req: Request, res: Response) => {
  const { email } = req.body;
  if (!email) {
    res.status(400).json({ error: 'email required' });
    return;
  }

  try {
    const garage = await prisma.garage.findUnique({
      where: { email },
      select: { id: true },
    });

    if (!garage) {
      res.status(404).json({ error: 'Garage not found' });
      return;
    }

    const token = generateToken(garage.id, email);
    res.json({ garage_id: garage.id, token });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

export default router;
