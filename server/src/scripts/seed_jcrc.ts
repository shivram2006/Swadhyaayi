import mongoose from 'mongoose';
import { config } from '../config';
import { Institution, Department, Batch, Class } from '../modules/tenant/tenant.model';
import { User } from '../modules/user/user.model';
import { hashPassword } from '../core/utils/password';

export const JCRC_TEST_PASSWORD = process.env.JCRC_SEED_PASSWORD || 'Jcrc@1234';

export interface SeedJcrcResult {
  institutionId: string;
  departmentId: string;
  batchId: string;
  classId: string;
  ownerEmail: string;
  facultyEmail: string;
  studentEmail: string;
  studentRollNumber: string;
  cohort: { course: string; semester: number; section: string };
}

/**
 * Idempotent seed script for JCRC test accounts.
 * Safe to run multiple times — updates existing JCRC records instead of deleting other colleges.
 */
export async function seedJcrcData(options?: {
  mongoUri?: string;
  connect?: boolean;
  closeConnection?: boolean;
}): Promise<SeedJcrcResult> {
  const shouldConnect = options?.connect ?? true;
  const shouldClose = options?.closeConnection ?? true;
  const mongoUri = options?.mongoUri || config.mongoUri;

  if (shouldConnect && mongoose.connection.readyState !== 1) {
    console.log('[SEED:JCRC] Connecting to MongoDB at:', mongoUri.replace(/:([^:@]+)@/, ':****@'));
    await mongoose.connect(mongoUri);
  }

  const cohort = { course: 'B.Tech CSE', semester: 6, section: 'A' };

  // 1. Institution: JCRC (upsert by code)
  const institution = await Institution.findOneAndUpdate(
    { code: 'jcrc' },
    {
      $setOnInsert: {
        name: 'JCRC',
        code: 'jcrc',
        contactEmail: 'deveshwari@jcrc.edu.in',
        status: 'ACTIVE',
        address: {
          city: 'Jaipur',
          state: 'Rajasthan',
          country: 'India',
        },
        settings: {
          allowedDomains: ['@jcrc.edu.in'],
          branding: { primaryColor: '#6366f1' },
          enableProctoring: true,
        },
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  // 2. Department: CSE
  const deptCSE = await Department.findOneAndUpdate(
    { institutionId: institution._id, code: 'CSE' },
    {
      $setOnInsert: {
        institutionId: institution._id,
        name: 'Computer Science & Engineering',
        code: 'CSE',
        status: 'ACTIVE',
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  // 3. Batch: 2023-2027
  const batch = await Batch.findOneAndUpdate(
    { institutionId: institution._id, name: 'Batch 2023-2027' },
    {
      $setOnInsert: {
        institutionId: institution._id,
        name: 'Batch 2023-2027',
        graduationYear: 2027,
        currentAcademicYear: 3,
        status: 'ACTIVE',
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  // 4. Class Section: B.Tech CSE Sem 6 Section A
  const classSection = await Class.findOneAndUpdate(
    {
      institutionId: institution._id,
      departmentId: deptCSE._id,
      batchId: batch._id,
      section: cohort.section,
      semester: cohort.semester,
    },
    {
      $setOnInsert: {
        institutionId: institution._id,
        departmentId: deptCSE._id,
        batchId: batch._id,
        section: cohort.section,
        semester: cohort.semester,
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  const passwordHash = await hashPassword(JCRC_TEST_PASSWORD);

  // 5. College Owner (Institution Admin): Deveshwari Prajapat
  const ownerEmail = 'deveshwari@jcrc.edu.in';
  await User.findOneAndUpdate(
    { email: ownerEmail },
    {
      $set: {
        institutionId: institution._id,
        email: ownerEmail,
        passwordHash,
        role: 'INSTITUTION_ADMIN',
        firstName: 'Deveshwari',
        lastName: 'Prajapat',
        status: 'ACTIVE',
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  // 6. Faculty: Mukesh Vyas (mapped to Shivram's exact cohort: B.Tech CSE, Sem 6, Section A)
  const facultyEmail = 'mukesh.vyas@jcrc.edu.in';
  await User.findOneAndUpdate(
    { email: facultyEmail },
    {
      $set: {
        institutionId: institution._id,
        email: facultyEmail,
        passwordHash,
        role: 'FACULTY',
        firstName: 'Mukesh',
        lastName: 'Vyas',
        departmentId: deptCSE._id,
        assignedCohorts: [cohort],
        status: 'ACTIVE',
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  // 7. Student: Shivram Sharma (enrolled in B.Tech CSE, Sem 6, Section A)
  const studentEmail = 'shivram.sharma@jcrc.edu.in';
  const studentRollNumber = 'JCRC24CS001';
  await User.findOneAndUpdate(
    { email: studentEmail },
    {
      $set: {
        institutionId: institution._id,
        email: studentEmail,
        passwordHash,
        role: 'STUDENT',
        firstName: 'Shivram',
        lastName: 'Sharma',
        rollNumber: studentRollNumber,
        departmentId: deptCSE._id,
        batchId: batch._id,
        classId: classSection._id,
        course: cohort.course,
        semester: cohort.semester,
        section: cohort.section,
        isSubscribed: true,
        subscriptionPlan: 'PRO_ANNUAL',
        subscribedAt: new Date(),
        status: 'ACTIVE',
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  console.log('\n======================================================');
  console.log('✅ JCRC TEST ACCOUNTS READY (idempotent upsert)');
  console.log('------------------------------------------------------');
  console.log(`Institution: JCRC (code: jcrc)`);
  console.log(`Cohort:      ${cohort.course} | Semester ${cohort.semester} | Section ${cohort.section}`);
  console.log(`  College Owner: deveshwari@jcrc.edu.in`);
  console.log(`  Faculty:       mukesh.vyas@jcrc.edu.in  (mapped to ${cohort.course} Sem ${cohort.semester} Sec ${cohort.section})`);
  console.log(`  Student:       shivram.sharma@jcrc.edu.in (Roll: ${studentRollNumber})`);
  console.log(`Password for all 3: ${JCRC_TEST_PASSWORD}`);
  console.log('======================================================\n');

  if (shouldClose && mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }

  return {
    institutionId: institution._id.toString(),
    departmentId: deptCSE._id.toString(),
    batchId: batch._id.toString(),
    classId: classSection._id.toString(),
    ownerEmail,
    facultyEmail,
    studentEmail,
    studentRollNumber,
    cohort,
  };
}

if (require.main === module) {
  seedJcrcData({ connect: true, closeConnection: true })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[SEED:JCRC] Error seeding JCRC accounts:', err);
      process.exit(1);
    });
}
