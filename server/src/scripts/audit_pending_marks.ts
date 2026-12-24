import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * READ-ONLY AUDIT SCRIPT:
 * Counts existing AssessmentSession documents that contain PENDING_REVIEW
 * coding answers with scoreAwarded > 0 (caused by the old free-marks bug).
 * NEVER modifies any records.
 *
 * Run manually against a backup or authorized DB only:
 *   npm run build --workspace=server && node server/dist/scripts/audit_pending_marks.js
 */
async function main() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.error('[AUDIT] MONGO_URI is required.');
    process.exit(1);
  }

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
  const db = mongoose.connection.db!;
  const col = db.collection('assessmentsessions');

  const count = await col.countDocuments({
    answers: {
      $elemMatch: {
        executionStatus: 'PENDING_REVIEW',
        scoreAwarded: { $gt: 0 },
      },
    },
  });

  const sample = await col
    .find(
      {
        answers: {
          $elemMatch: {
            executionStatus: 'PENDING_REVIEW',
            scoreAwarded: { $gt: 0 },
          },
        },
      },
      { projection: { _id: 1, assessmentId: 1, institutionId: 1, totalScore: 1, status: 1 } }
    )
    .limit(20)
    .toArray();

  console.log(JSON.stringify({ affectedSessionsCount: count, sampleIds: sample }, null, 2));
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('[AUDIT] Error:', err?.message || err);
  process.exit(1);
});
