
import { describe, expect, it } from 'vitest';
import request from 'supertest';

import app from '../app.js';
import { env } from '../config/env.js';

describe('GreenCharge UK API', () => {
  describe('GET /api', () => {
    it('returns application information', async () => {
      const response = await request(app).get('/api');

      expect(response.status).toBe(200);

      expect(response.body).toEqual({
        success: true,
        data: {
          name: 'GreenCharge UK API',
          version: '1.0.0',
        },
      });
    });
  });

  describe('GET /api/health', () => {
    it('returns a successful health check', async () => {
      const response = await request(app).get('/api/health');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('ok');

      expect(
        Number.isNaN(
          Date.parse(response.body.data.timestamp),
        ),
      ).toBe(false);
    });
  });

  describe('Error handling', () => {
    it('returns 404 for an unknown endpoint', async () => {
      const response = await request(app).get('/api/unknown');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('ROUTE_NOT_FOUND');
    });

    it('rejects malformed JSON', async () => {
      const response = await request(app)
        .post('/api/unknown')
        .set('Content-Type', 'application/json')
        .send('{"invalid":');

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INVALID_JSON');
    });

    it('rejects oversized request payloads', async () => {
      const response = await request(app)
        .post('/api/unknown')
        .send({
          content: 'a'.repeat(110 * 1024),
        });

      expect(response.status).toBe(413);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    });
  });

  describe('Security headers', () => {
    it('includes Helmet security headers', async () => {
      const response = await request(app).get('/api/health');

      expect(response.headers['x-content-type-options']).toBe(
        'nosniff',
      );

      expect(
        response.headers['content-security-policy'],
      ).toBeDefined();

      expect(
        response.headers['x-powered-by'],
      ).toBeUndefined();
    });
  });

  describe('CORS configuration', () => {
    it('allows the configured frontend origin', async () => {
      const response = await request(app)
        .get('/api/health')
        .set('Origin', env.FRONTEND_URL);

      expect(
        response.headers['access-control-allow-origin'],
      ).toBe(env.FRONTEND_URL);
    });

    it('does not authorise an unknown frontend origin', async () => {
      const unknownOrigin = 'https://untrusted.example.com';

      const response = await request(app)
        .get('/api/health')
        .set('Origin', unknownOrigin);

      expect(
        response.headers['access-control-allow-origin'],
      ).not.toBe(unknownOrigin);
    });

    it('handles frontend preflight requests', async () => {
      const response = await request(app)
        .options('/api/health')
        .set('Origin', env.FRONTEND_URL)
        .set('Access-Control-Request-Method', 'GET');

      expect(response.status).toBe(204);

      expect(
        response.headers['access-control-allow-origin'],
      ).toBe(env.FRONTEND_URL);
    });
  });
});
