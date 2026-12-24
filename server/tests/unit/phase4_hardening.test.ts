import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../../src/app';
import { studentRegisterSchema, registerInstitutionSchema } from '../../src/modules/auth/auth.schema';
import { createStudentSchema, bulkStudentUploadSchema } from '../../src/modules/student/student.schema';

describe('Phase 4 & 5 Hardening Checks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 413 PAYLOAD_TOO_LARGE for oversized JSON bodies (>10mb)', async () => {
    const app = createApp();
    const bigPayload = { data: 'A'.repeat(11 * 1024 * 1024) };
    const res = await request(app).post('/api/v1/auth/login').send(bigPayload);
    expect(res.status).toBe(413);
    expect(res.body?.error?.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('serves /api/health, /api/v1/features, and /api/ready accurately when DB is disconnected', async () => {
    const app = createApp();
    Object.defineProperty(mongoose.connection, 'readyState', { value: 0, configurable: true });

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body?.data?.status).toBe('UP');

    const features = await request(app).get('/api/v1/features');
    expect(features.status).toBe(200);
    expect(features.body?.data).toEqual({ codeExecution: false });

    const ready = await request(app).get('/api/ready');
    expect(ready.status).toBe(503);
    expect(ready.body?.error?.code).toBe('DATABASE_UNAVAILABLE');

    const prevCheck = process.env.TEST_DB_READY_CHECK;
    process.env.TEST_DB_READY_CHECK = 'true';
    try {
      const dataRoute = await request(app).get('/api/v1/auth/institutions');
      expect(dataRoute.status).toBe(503);
      expect(dataRoute.body?.error?.code).toBe('DATABASE_UNAVAILABLE');
    } finally {
      if (prevCheck === undefined) delete process.env.TEST_DB_READY_CHECK;
      else process.env.TEST_DB_READY_CHECK = prevCheck;
    }

    // Restore readyState getter descriptor if possible
    Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
    const readyUp = await request(app).get('/api/ready');
    expect(readyUp.status).toBe(200);
    expect(readyUp.body?.data?.status).toBe('READY');
    Object.defineProperty(mongoose.connection, 'readyState', { value: 0, configurable: true });
  });

  it('enforces min 8 chars and max 72 UTF-8 bytes on new passwords', () => {
    const baseStudent = {
      firstName: 'A',
      lastName: 'B',
      email: 'a@b.edu',
      rollNumber: 'R1',
      course: 'CSE',
      semester: 1,
      section: 'A',
    };
    expect(studentRegisterSchema.safeParse({ body: { ...baseStudent, password: 'short' } }).success).toBe(false);
    expect(studentRegisterSchema.safeParse({ body: { ...baseStudent, password: '7chars!' } }).success).toBe(false);
    expect(studentRegisterSchema.safeParse({ body: { ...baseStudent, password: 'a'.repeat(73) } }).success).toBe(false);
    expect(studentRegisterSchema.safeParse({ body: { ...baseStudent, password: 'ValidPassword1' } }).success).toBe(true);

    // Multi-byte UTF-8 > 72 bytes should fail even if < 72 JS chars
    expect(studentRegisterSchema.safeParse({ body: { ...baseStudent, password: 'क'.repeat(25) } }).success).toBe(false);

    expect(registerInstitutionSchema.safeParse({
      body: {
        institutionName: 'Test College',
        institutionCode: 'TC-1',
        contactEmail: 'admin@tc.edu',
        adminFirstName: 'A',
        adminLastName: 'B',
        adminEmail: 'admin@tc.edu',
        adminPassword: 'a'.repeat(73),
      },
    }).success).toBe(false);

    expect(createStudentSchema.safeParse({
      body: { firstName: 'A', lastName: 'B', email: 'a@tc.edu', rollNumber: 'R1', password: 'short' },
    }).success).toBe(false);

    expect(bulkStudentUploadSchema.safeParse({
      body: { csvContent: 'firstName,lastName,email,rollNumber', defaultPassword: 'short' },
    }).success).toBe(false);
  });
});
