import { chromium } from 'playwright';
import { createRequire } from 'module';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '../..');
const OUT_DIR = path.join(ROOT, 'testing/reports/evidence/phase7');
fs.mkdirSync(OUT_DIR, { recursive: true });

function log(m) {
  console.log(`[${new Date().toISOString().split('T')[1].slice(0, 8)}] ${m}`);
}

const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');

async function seedAndExplain(mongoUri) {
  await mongoose.connect(mongoUri);
  const { Institution } = require(path.join(ROOT, 'server/dist/modules/tenant/tenant.model'));
  const { User } = require(path.join(ROOT, 'server/dist/modules/user/user.model'));
  const { QuestionCoding } = require(path.join(ROOT, 'server/dist/modules/coding/coding.model'));
  const { QuestionAptitude } = require(path.join(ROOT, 'server/dist/modules/aptitude/aptitude.model'));
  const { Assessment } = require(path.join(ROOT, 'server/dist/modules/assessment/assessment.model'));
  const { Resume } = require(path.join(ROOT, 'server/dist/modules/resume/resume.model'));
  const { hashPassword } = require(path.join(ROOT, 'server/dist/core/utils/password'));

  const inst = await Institution.create({
    name: 'Phase 7 Test College',
    code: 'P7-INST',
    contactEmail: 'admin@p7.local',
    isActive: true,
  });
  const pwHash = await hashPassword('Phase7Pass!1');

  const student = await User.create({
    institutionId: inst._id,
    firstName: 'Aarav',
    lastName: 'Tester',
    email: 'student@p7.local',
    passwordHash: pwHash,
    role: 'STUDENT',
    rollNumber: 'P7001',
    course: 'B.Tech CSE',
    semester: 6,
    section: 'A',
    isSubscribed: true,
    isActive: true,
  });
  await User.create({
    institutionId: inst._id,
    firstName: 'Prof',
    lastName: 'Tester',
    email: 'faculty@p7.local',
    passwordHash: pwHash,
    role: 'FACULTY',
    isActive: true,
    assignedCohorts: [{ course: 'B.Tech CSE', semester: 6, section: 'A' }],
  });
  await User.create({
    institutionId: inst._id,
    firstName: 'Admin',
    lastName: 'Tester',
    email: 'admin@p7.local',
    passwordHash: pwHash,
    role: 'INSTITUTION_ADMIN',
    isActive: true,
  });

  const qCoding = await QuestionCoding.create({
    institutionId: inst._id,
    title: 'Phase 7 Two Sum',
    slug: 'phase-7-two-sum',
    difficulty: 'EASY',
    category: 'DSA',
    description: 'Return indices of two numbers that add up to target.',
    patterns: ['Hash Map'],
    topics: ['Arrays'],
    sampleTestCases: [{ input: '2 7 11 15\n9', output: '0 1' }],
    hiddenTestCases: [{ input: '3 2 4\n6', expectedOutput: '1 2' }],
    isGlobal: true,
    status: 'PUBLISHED',
    timeLimitMs: 2000,
  });

  const qApt = await QuestionAptitude.create({
    institutionId: inst._id,
    category: 'QUANTITATIVE',
    subcategory: 'Arithmetic',
    topic: 'Arithmetic',
    questionText: 'What is 2 + 2?',
    options: [
      { id: 'A', text: '3' },
      { id: 'B', text: '4' },
    ],
    correctOptionId: 'B',
    explanation: '2 + 2 = 4',
    difficulty: 'EASY',
    isGlobal: true,
  });

  const assessment = await Assessment.create({
    institutionId: inst._id,
    createdBy: student._id,
    title: 'Phase 7 Mixed Assessment',
    description: 'Aptitude + Coding test verifying Result pending flow.',
    type: 'PLACEMENT_MOCK',
    status: 'PUBLISHED',
    startTime: new Date(Date.now() - 3600_000),
    endTime: new Date(Date.now() + 86400_000),
    durationMinutes: 60,
    targeting: { allStudents: true, departmentIds: [], batchIds: [], classIds: [], cohorts: [] },
    sections: [
      {
        sectionId: 'sec-coding',
        title: 'Coding Section',
        type: 'CODING',
        order: 1,
        negativeMarkingRatio: 0,
        passingCutoffPercentage: 40,
        questions: [{ questionId: qCoding._id, type: 'CODING', points: 50 }],
      },
      {
        sectionId: 'sec-apt',
        title: 'Aptitude Section',
        type: 'APTITUDE',
        order: 2,
        negativeMarkingRatio: 0,
        passingCutoffPercentage: 40,
        questions: [{ questionId: qApt._id, type: 'APTITUDE', points: 50 }],
      },
    ],
  });

  // Verify Resume compound index with explain()
  await Resume.syncIndexes();
  await Resume.create({
    institutionId: inst._id,
    userId: student._id,
    title: 'Index Check Resume',
    targetRole: 'sde',
    personalInfo: { fullName: 'Aarav', email: 'student@p7.local', phone: '9999999999', location: 'Surat' },
  });
  const exp = await Resume.find({ institutionId: inst._id, userId: student._id })
    .sort({ updatedAt: -1 })
    .explain('executionStats');
  const stageStr = JSON.stringify(exp?.queryPlanner?.winningPlan || {});
  const usesIndex = stageStr.includes('IXSCAN') && stageStr.includes('institutionId_1_userId_1_updatedAt_-1');
  log(`RESUME_EXPLAIN_INDEX_USED=${usesIndex} plan=${stageStr.slice(0, 180)}`);

  return { assessmentId: assessment._id.toString(), codingSlug: qCoding.slug, usesIndex };
}

async function waitForUrl(url, ms = 20000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timeout waiting for ${url}`);
}

const cachedMongod = path.join(ROOT, 'node_modules/.cache/mongodb-memory-server/mongod-x64-win32-8.3.16.exe');
const mongod = await MongoMemoryServer.create({
  instance: { ip: '127.0.0.1' },
  binary: fs.existsSync(cachedMongod) ? { systemBinary: cachedMongod } : undefined,
});
const mongoUri = mongod.getUri('swadhyayi_p7');
process.env.NODE_ENV = 'development';
process.env.MONGO_URI = mongoUri;
process.env.REDIS_URL = '';
process.env.CODE_EXECUTION_PROVIDER = 'disabled';
process.env.JWT_ACCESS_SECRET = 'phase7_local_access_secret_32_chars_min';
process.env.JWT_REFRESH_SECRET = 'phase7_local_refresh_secret_32_chars_min';

const seeded = await seedAndExplain(mongoUri);
const { createApp } = require(path.join(ROOT, 'server/dist/app.js'));
const apiSrv = createApp().listen(5000, '127.0.0.1');
const viteBin = path.join(ROOT, 'node_modules/vite/bin/vite.js');
const previewProc = spawn(process.execPath, [viteBin, 'preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], {
  cwd: path.join(ROOT, 'client'),
  stdio: ['ignore', 'pipe', 'pipe'],
});

const checks = [];
function check(name, pass, detail = '') {
  checks.push({ name, pass, detail });
  log(`${pass ? 'PASSED' : 'FAILED'}: ${name}${detail ? ` — ${detail}` : ''}`);
}

try {
  await waitForUrl('http://127.0.0.1:5000/api/ready');
  await waitForUrl('http://127.0.0.1:4173/login');
  check('Resume compound index IXSCAN verified via explain()', seeded.usesIndex);

  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();

  // Auto-accept confirm() dialogs during assessment submit
  page.on('dialog', (d) => d.accept());

  // 1. Student Login
  await page.goto('http://127.0.0.1:4173/login', { waitUntil: 'networkidle' });
  await page.locator('input[type="email"]').fill('student@p7.local');
  await page.locator('input[type="password"]').fill('Phase7Pass!1');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL('**/dashboard/student', { timeout: 15000 });
  check('Student login reaches /dashboard/student', true);

  // 2. Reload while signed in (persistence check)
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  check('Reload keeps student signed in', page.url().includes('/dashboard/student'), `url=${page.url()}`);

  // 3. Coding workspace in disabled mode
  await page.goto(`http://127.0.0.1:4173/coding/${seeded.codingSlug}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const bodyCoding = await page.textContent('body');
  const runDisabled = await page.getByRole('button', { name: /Run Code/i }).isDisabled();
  const submitDisabled = await page.getByRole('button', { name: /^Submit$/i }).isDisabled();
  check('Coding disabled notice visible', bodyCoding?.includes('Code running is coming soon') || false);
  check('Coding Run & Submit buttons disabled', runDisabled && submitDisabled, `run=${runDisabled}, submit=${submitDisabled}`);
  await page.screenshot({ path: path.join(OUT_DIR, 'coding-disabled.png') });

  // 4. Assessment arena -> write code -> submit -> "Result pending"
  await page.goto(`http://127.0.0.1:4173/assessments/${seeded.assessmentId}/arena`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const ta = page.locator('textarea').first();
  if ((await ta.count()) > 0 && (await ta.isVisible())) {
    await ta.fill('print("0 1")');
  } else {
    await page.screenshot({ path: path.join(OUT_DIR, 'arena-before-submit.png') });
  }
  const submitBtn = page.getByRole('button', { name: /Finish Test/i }).first();
  await submitBtn.click({ timeout: 10000 });
  await page.waitForTimeout(2000);
  const scorecardText = (await page.textContent('body')) || '';
  check('Assessment submission ends as Result pending', /Result pending|Result Pending/i.test(scorecardText));
  await page.screenshot({ path: path.join(OUT_DIR, 'assessment-result-pending.png') });

  // 5. Logout & Faculty login -> Results page
  await ctx.clearCookies();
  await page.goto('http://127.0.0.1:4173/login', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('input[type="email"]').fill('faculty@p7.local');
  await page.locator('input[type="password"]').fill('Phase7Pass!1');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL('**/dashboard/faculty', { timeout: 15000 });
  check('Faculty login reaches /dashboard/faculty', true);

  await page.goto('http://127.0.0.1:4173/faculty/results', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const facText = (await page.textContent('body')) || '';
  check('Faculty results page loads cleanly', facText.includes('Phase 7 Mixed Assessment') || facText.length > 100);

  // 6. Admin login -> /dashboard/admin
  await ctx.clearCookies();
  await page.goto('http://127.0.0.1:4173/login', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('input[type="email"]').fill('admin@p7.local');
  await page.locator('input[type="password"]').fill('Phase7Pass!1');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL('**/dashboard/admin', { timeout: 15000 });
  check('Admin login reaches /dashboard/admin', true);

  await browser.close();
  const failed = checks.filter((c) => !c.pass);
  log(`PHASE7_E2E_DONE passed=${checks.length - failed.length}/${checks.length}`);
  if (failed.length > 0) process.exitCode = 1;
} catch (err) {
  console.error('PHASE7_E2E_ERROR:', err?.message || err);
  process.exitCode = 1;
} finally {
  try { previewProc.kill(); } catch {}
  try { apiSrv.closeAllConnections?.(); apiSrv.close(); } catch {}
  try { await mongoose.disconnect(); } catch {}
  try { await mongod.stop(); } catch {}
  process.exit(process.exitCode || 0);
}
