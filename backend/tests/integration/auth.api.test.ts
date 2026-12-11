import express from 'express';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { errorHandler } from '../../src/middleware/error.middleware';
import { requireAdmin, requireAuth } from '../../src/middleware/auth.middleware';
import { hashPassword } from '../../src/utils/password';
import { signAccessToken } from '../../src/utils/jwt';

describe('Auth API (Integration)', () => {
  const app = createApp();

  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  describe('POST /api/auth/register', () => {
    it('registers a new user, hashes password in DB, forces USER role, and omits passwordHash', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: '  Alice Johnson  ',
        email: '  Alice@Example.COM ',
        password: 'StrongPassword1',
      });

      expect(res.status).toBe(201);
      expect(res.body.user).toMatchObject({
        name: 'Alice Johnson',
        email: 'alice@example.com',
        role: 'USER',
      });
      expect(res.body.user.id).toBeTruthy();
      expect(res.body.user.passwordHash).toBeUndefined();
      expect(typeof res.body.token).toBe('string');

      const dbUser = await prisma.user.findUnique({
        where: { email: 'alice@example.com' },
      });
      expect(dbUser).not.toBeNull();
      expect(dbUser?.role).toBe('USER');
      expect(dbUser?.passwordHash).not.toBe('StrongPassword1');
    });

    it('ignores client-supplied role: ADMIN and persists USER', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Eve',
        email: 'eve@example.com',
        password: 'StrongPassword1',
        role: 'ADMIN',
      });

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('USER');

      const dbUser = await prisma.user.findUnique({
        where: { email: 'eve@example.com' },
      });
      expect(dbUser?.role).toBe('USER');
    });

    it('returns 409 on duplicate email (case-insensitive)', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'StrongPassword1',
      });

      const dup = await request(app).post('/api/auth/register').send({
        name: 'Alice 2',
        email: 'ALICE@Example.com',
        password: 'StrongPassword1',
      });

      expect(dup.status).toBe(409);
      expect(dup.body.error).toBeTruthy();
    });

    it('handles concurrent duplicate registrations cleanly with one 201 and one 409', async () => {
      const payload = {
        name: 'Race User',
        email: 'race@example.com',
        password: 'StrongPassword1',
      };

      const [res1, res2] = await Promise.all([
        request(app).post('/api/auth/register').send(payload),
        request(app).post('/api/auth/register').send(payload),
      ]);

      const statuses = [res1.status, res2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409]);
    });

    it('validates name boundaries (non-empty, non-whitespace, 1..100 chars, Unicode allowed)', async () => {
      for (const badName of ['', '   ', '\t\n', 'x'.repeat(101)]) {
        const res = await request(app).post('/api/auth/register').send({
          name: badName,
          email: 'valid@example.com',
          password: 'StrongPassword1',
        });
        expect(res.status).toBe(400);
      }

      const minRes = await request(app).post('/api/auth/register').send({
        name: 'A',
        email: 'min@example.com',
        password: 'StrongPassword1',
      });
      expect(minRes.status).toBe(201);

      const maxUnicodeRes = await request(app).post('/api/auth/register').send({
        name: 'José '.padEnd(100, 'a'),
        email: 'max@example.com',
        password: 'StrongPassword1',
      });
      expect(maxUnicodeRes.status).toBe(201);
    });

    it('validates email format, empty values, internal spaces, and max length (254 chars)', async () => {
      const tooLongEmail = `${'a'.repeat(245)}@example.com`;
      for (const badEmail of [
        '',
        '   ',
        'not-an-email',
        'alice @example.com',
        'alice@',
        tooLongEmail,
      ]) {
        const res = await request(app).post('/api/auth/register').send({
          name: 'Alice',
          email: badEmail,
          password: 'StrongPassword1',
        });
        expect(res.status).toBe(400);
      }
    });

    it('enforces password min (8), max (72 UTF-8 bytes), and no-whitespace rules', async () => {
      const badPasswords = [
        '',
        '1234567',
        ' pass1234',
        'pass1234 ',
        'pass 1234',
        'pass\t1234',
        'a'.repeat(73),
        '🔐'.repeat(19), // 76 UTF-8 bytes
      ];

      for (const badPass of badPasswords) {
        const res = await request(app).post('/api/auth/register').send({
          name: 'Alice',
          email: 'alice@example.com',
          password: badPass,
        });
        expect(res.status).toBe(400);
      }

      const exact8 = await request(app).post('/api/auth/register').send({
        name: 'Min Pass',
        email: 'minpass@example.com',
        password: 'a'.repeat(8),
      });
      expect(exact8.status).toBe(201);

      const exact72 = await request(app).post('/api/auth/register').send({
        name: 'Max Pass',
        email: 'maxpass@example.com',
        password: 'b'.repeat(72),
      });
      expect(exact72.status).toBe(201);
    });

    it('returns 400 JSON error for wrong field types, empty body, or malformed JSON syntax', async () => {
      const wrongType = await request(app).post('/api/auth/register').send({
        name: 123,
        email: ['alice@example.com'],
        password: null,
      });
      expect(wrongType.status).toBe(400);
      expect(wrongType.body.error).toBeTruthy();

      const emptyBody = await request(app).post('/api/auth/register').send({});
      expect(emptyBody.status).toBe(400);

      const malformed = await request(app)
        .post('/api/auth/register')
        .set('Content-Type', 'application/json')
        .send('{"name": "broken"');
      expect(malformed.status).toBe(400);
      expect(malformed.body.error).toBeTruthy();
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'StrongPassword1',
      });
    });

    it('logs in with valid credentials (case-insensitive trimmed email) and omits passwordHash', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: '  ALICE@Example.com ',
        password: 'StrongPassword1',
      });

      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe('alice@example.com');
      expect(res.body.user.passwordHash).toBeUndefined();
      expect(typeof res.body.token).toBe('string');
    });

    it('returns identical 401 message for unknown email and wrong password', async () => {
      const unknownRes = await request(app).post('/api/auth/login').send({
        email: 'nobody@example.com',
        password: 'StrongPassword1',
      });

      const wrongPassRes = await request(app).post('/api/auth/login').send({
        email: 'alice@example.com',
        password: 'WrongPassword1',
      });

      expect(unknownRes.status).toBe(401);
      expect(wrongPassRes.status).toBe(401);
      expect(unknownRes.body.error).toBe(wrongPassRes.body.error);
    });

    it('returns 400 for empty fields, invalid email, whitespace in password, or oversized password', async () => {
      const badPayloads = [
        {},
        { email: '', password: 'StrongPassword1' },
        { email: 'not-email', password: 'StrongPassword1' },
        { email: 'alice@example.com', password: '' },
        { email: 'alice@example.com', password: '   ' },
        { email: 'alice@example.com', password: 'Strong Password1' },
        { email: 'alice@example.com', password: 'a'.repeat(73) },
      ];

      for (const payload of badPayloads) {
        const res = await request(app).post('/api/auth/login').send(payload);
        expect(res.status).toBe(400);
      }
    });
  });

  describe('Protected routes & RBAC guards', () => {
    it('GET /api/auth/me enforces authentication and handles deleted users safely', async () => {
      const unauth = await request(app).get('/api/auth/me');
      expect(unauth.status).toBe(401);

      const invalidAuth = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer bad.token.value');
      expect(invalidAuth.status).toBe(401);

      const regRes = await request(app).post('/api/auth/register').send({
        name: 'Bob',
        email: 'bob@example.com',
        password: 'StrongPassword1',
      });
      const token = regRes.body.token as string;

      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.email).toBe('bob@example.com');
      expect(meRes.body.user.passwordHash).toBeUndefined();

      await prisma.user.delete({ where: { email: 'bob@example.com' } });

      const deletedMeRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(deletedMeRes.status).toBe(401);
    });

    it('enforces requireAdmin (403 for USER, 200 for ADMIN)', async () => {
      const adminUser = await prisma.user.create({
        data: {
          name: 'Admin',
          email: 'admin@example.com',
          passwordHash: await hashPassword('AdminPassword1'),
          role: 'ADMIN',
        },
      });
      const regularToken = signAccessToken({
        userId: 'u-regular',
        email: 'user@example.com',
        role: 'USER',
      });
      const adminToken = signAccessToken({
        userId: adminUser.id,
        email: adminUser.email,
        role: adminUser.role,
      });

      const testApp = express();
      testApp.get('/admin-check', requireAuth, requireAdmin, (_req, res) => {
        res.status(200).json({ ok: true });
      });
      testApp.use(errorHandler);

      const userRes = await request(testApp)
        .get('/admin-check')
        .set('Authorization', `Bearer ${regularToken}`);
      expect(userRes.status).toBe(403);

      const adminRes = await request(testApp)
        .get('/admin-check')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(200);
      expect(adminRes.body).toEqual({ ok: true });
    });

    it('returns clean JSON 404 for unknown API routes', async () => {
      const res = await request(app).get('/api/nonexistent-endpoint');
      expect(res.status).toBe(404);
      expect(res.body.error).toBeTruthy();
    });
  });
});
