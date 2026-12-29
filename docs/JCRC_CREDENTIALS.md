# JCRC Test Accounts — Credential Sheet

> **Important:** These are dedicated **test/demo accounts** created for QA and demonstration. Change passwords before onboarding real users.

## Institution & Cohort Mapping
- **College / Institution:** `JCRC` (code: `jcrc`)
- **Department:** Computer Science & Engineering (`CSE`)
- **Batch:** Batch 2023-2027
- **Mapped Section / Cohort:** **`B.Tech CSE` · Semester `6` · Section `A`**
  - Student **Shivram Sharma** is enrolled in `B.Tech CSE · Sem 6 · Sec A` (`classId` linked).
  - Faculty **Mukesh Vyas** has `assignedCohorts: [{ course: "B.Tech CSE", semester: 6, section: "A" }]`, so Shivram automatically appears in Mukesh Vyas's mapped cohort, assessments, and results.

## Login Credentials

| Role | Full Name | Email (Login ID) | Password | Extra Details |
|---|---|---|---|---|
| **College Owner (`INSTITUTION_ADMIN`)** | Deveshwari Prajapat | `deveshwari@jcrc.edu.in` | `Jcrc@1234` | Institution Owner / Admin for `JCRC` |
| **Faculty (`FACULTY`)** | Mukesh Vyas | `mukesh.vyas@jcrc.edu.in` | `Jcrc@1234` | Mapped to `B.Tech CSE · Sem 6 · Sec A` |
| **Student (`STUDENT`)** | Shivram Sharma | `shivram.sharma@jcrc.edu.in` | `Jcrc@1234` | Roll No: `JCRC24CS001` · `B.Tech CSE · Sem 6 · Sec A` · Subscribed (`PRO_ANNUAL`) |

## How to Seed on Render / Live Database
Pushing this code to GitHub adds the seed script — to insert these 3 accounts into your **live MongoDB Atlas** database without deleting any other data, run **one** of the following:

### Option A — Render Backend Shell
```bash
npm run build --workspace=server && node server/dist/scripts/seed_jcrc.js
```

### Option B — Local PowerShell (using your Atlas `MONGO_URI`)
```powershell
$env:MONGO_URI="<your-actual-atlas-uri>"
npm run seed:jcrc --workspace=server
```

*(Script is idempotent: safe to run multiple times, updates only JCRC records, never touches other colleges.)*
