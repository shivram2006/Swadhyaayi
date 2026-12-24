import { Types } from 'mongoose';
import { Assessment, AssessmentSession, IAssessment, ProctoringEventType } from './assessment.model';
import { QuestionAptitude } from '../aptitude/aptitude.model';
import { QuestionCoding } from '../coding/coding.model';
import { CodeExecutor } from '../coding/runner/codeExecutor';
import { CodeHarnessBuilder } from '../coding/runner/codeHarness';
import { User } from '../user/user.model';
import { NotFoundError, ValidationError, ConflictError, ForbiddenError } from '../../core/utils/appError';

export class AssessmentService {
  private static normalizeSection(sec: string): string {
    return sec
      .trim()
      .replace(/^(?:section|sec)\b[\s\-:(]*/i, '')
      .replace(/[)\s]+$/g, '')
      .trim()
      .toLowerCase();
  }

  private static cohortMatches(
    a?: { course?: string; semester?: number; section?: string },
    b?: { course?: string; semester?: number; section?: string }
  ): boolean {
    if (!a?.course || !b?.course || !a?.section || !b?.section) return false;
    if (a.semester === undefined || b.semester === undefined) return false;
    return (
      a.course.trim().toLowerCase() === b.course.trim().toLowerCase() &&
      Number(a.semester) === Number(b.semester) &&
      AssessmentService.normalizeSection(a.section) === AssessmentService.normalizeSection(b.section)
    );
  }

  private static isStudentEligibleForAssessment(
    assessment: any,
    studentCohort?: {
      departmentId?: string;
      batchId?: string;
      classId?: string;
      course?: string;
      semester?: number;
      section?: string;
    }
  ): boolean {
    if (assessment.targeting?.allStudents) return true;
    if (!studentCohort) return false;

    const depMatch =
      studentCohort.departmentId &&
      assessment.targeting?.departmentIds?.some((id: any) => id.toString() === studentCohort.departmentId);
    const batchMatch =
      studentCohort.batchId &&
      assessment.targeting?.batchIds?.some((id: any) => id.toString() === studentCohort.batchId);
    const classMatch =
      studentCohort.classId &&
      assessment.targeting?.classIds?.some((id: any) => id.toString() === studentCohort.classId);
    const cohortMatch =
      assessment.targeting?.cohorts?.length > 0 &&
      assessment.targeting.cohorts.some((c: any) => AssessmentService.cohortMatches(c, studentCohort));

    return !!(depMatch || batchMatch || classMatch || cohortMatch);
  }

  static async createAssessment(data: any, institutionId: string, userId: string, userRole?: string) {
    const start = new Date(data.startTime);
    const end = new Date(data.endTime);

    if (start >= end) {
      throw new ValidationError('Assessment start time must be before end time');
    }

    const instId = new Types.ObjectId(institutionId);
    const uId = new Types.ObjectId(userId);

    const payload = { ...data };

    if (userRole === 'FACULTY') {
      const faculty = await User.findById(uId).select('assignedCohorts').lean();
      const assignedCohorts = (faculty?.assignedCohorts || []).filter(
        (c) => c.course && c.semester !== undefined && c.section
      );
      if (assignedCohorts.length === 0) {
        throw new ValidationError(
          'You have no assigned course, semester, or section cohorts. Ask your College Admin to assign cohorts first.'
        );
      }

      const requestedCohorts = Array.isArray(data.targeting?.cohorts) ? data.targeting.cohorts : [];
      const scopedCohorts =
        requestedCohorts.length > 0
          ? requestedCohorts.filter((reqC: any) =>
            assignedCohorts.some((fc) => AssessmentService.cohortMatches(reqC, fc))
          )
          : assignedCohorts;

      if (scopedCohorts.length === 0) {
        throw new ValidationError('Selected cohorts are not assigned to you');
      }

      payload.targeting = {
        ...(data.targeting || {}),
        allStudents: false,
        cohorts: scopedCohorts,
      };
    }

    const assessment = await Assessment.create({
      ...data,
      ...payload,
      institutionId: instId,
      createdBy: uId,
      startTime: start,
      endTime: end,
    });

    return assessment;
  }

  static async getAssessments(
    institutionId: string,
    studentCohort?: {
      departmentId?: string;
      batchId?: string;
      classId?: string;
      course?: string;
      semester?: number;
      section?: string;
    },
    requester?: { userId?: string; role?: string }
  ) {
    const instId = new Types.ObjectId(institutionId);
    const query: any = { institutionId: instId, status: { $ne: 'ARCHIVED' } };

    let assessments = await Assessment.find(query).sort({ startTime: -1 }).lean();

    if (requester?.role === 'FACULTY' && requester.userId) {
      const faculty = await User.findById(requester.userId).select('assignedCohorts').lean();
      const assignedCohorts = (faculty?.assignedCohorts || []).filter(
        (c) => c.course && c.semester !== undefined && c.section
      );
      assessments = assessments.filter(
        (a) =>
          a.createdBy?.toString() === requester.userId ||
          (a.targeting?.cohorts || []).some((c: any) =>
            assignedCohorts.some((fc) => AssessmentService.cohortMatches(c, fc))
          )
      );
    }

    if (studentCohort) {
      assessments = assessments.filter((a) =>
        AssessmentService.isStudentEligibleForAssessment(a, studentCohort)
      );
    }

    // Aggregate session counts (attempts, submissions, avg percentage) per assessment
    const assessmentIds = assessments.map((a) => a._id);
    const sessionStats = await AssessmentSession.aggregate([
      { $match: { assessmentId: { $in: assessmentIds } } },
      {
        $group: {
          _id: '$assessmentId',
          attemptedCount: { $sum: 1 },
          submittedCount: {
            $sum: {
              $cond: [{ $in: ['$status', ['SUBMITTED', 'AUTO_SUBMITTED']] }, 1, 0],
            },
          },
          avgPct: {
            $avg: {
              $cond: [{ $in: ['$status', ['SUBMITTED', 'AUTO_SUBMITTED']] }, '$percentage', null],
            },
          },
        },
      },
    ]);
    const statsMap = new Map(sessionStats.map((s: any) => [s._id.toString(), s]));

    return assessments.map((a) => {
      const isEligible = AssessmentService.isStudentEligibleForAssessment(a, studentCohort);

      const totalQuestions = a.sections.reduce((acc, s) => acc + (s.questions?.length || 0), 0);
      const totalPoints = a.sections.reduce(
        (acc, s) => acc + s.questions.reduce((qAcc, q) => qAcc + q.points, 0),
        0
      );

      const stats = statsMap.get(a._id.toString());

      return {
        _id: a._id,
        title: a.title,
        description: a.description,
        type: a.type,
        status: a.status,
        startTime: a.startTime,
        endTime: a.endTime,
        createdBy: a.createdBy?.toString(),
        durationMinutes: a.durationMinutes,
        isEligible,
        totalSections: a.sections.length,
        totalQuestions,
        totalPoints,
        proctoringEnabled: a.proctoring?.enableProctoring ?? true,
        attemptedCount: stats?.attemptedCount || 0,
        submittedCount: stats?.submittedCount || 0,
        averagePercentage: stats?.avgPct != null ? Math.round(stats.avgPct) : null,
      };
    });
  }

  static async getAssessmentById(assessmentId: string, institutionId?: string) {
    const query: any = { _id: new Types.ObjectId(assessmentId) };
    if (institutionId) query.institutionId = new Types.ObjectId(institutionId);

    const assessment = await Assessment.findOne(query).lean();
    if (!assessment) throw new NotFoundError('Assessment not found');

    return assessment;
  }

  static async deleteAssessment(
    assessmentId: string,
    institutionId: string,
    userId: string,
    userRole?: string
  ) {
    const aId = new Types.ObjectId(assessmentId);
    const instId = new Types.ObjectId(institutionId);

    const assessment = await Assessment.findOne({ _id: aId, institutionId: instId });
    if (!assessment) {
      throw new NotFoundError('Assessment not found');
    }

    if (userRole === 'FACULTY' && assessment.createdBy?.toString() !== userId) {
      throw new ForbiddenError('You can only delete assessments created by you');
    }

    if (new Date() >= new Date(assessment.endTime)) {
      throw new ValidationError('Cannot delete an assessment after its deadline has passed');
    }

    // Archive assessment so student results and assessment details remain preserved for faculty analytics
    assessment.status = 'ARCHIVED';
    assessment.deletedAt = new Date();
    await assessment.save();

    return { deleted: true, archived: true, assessmentId };
  }

  static async startSession(assessmentId: string, userId: string, institutionId: string, accessCode?: string) {
    const aId = new Types.ObjectId(assessmentId);
    const uId = new Types.ObjectId(userId);
    const instId = new Types.ObjectId(institutionId);

    const assessment = await Assessment.findById(aId);
    if (!assessment) throw new NotFoundError('Assessment not found');

    const now = new Date();
    if (now < assessment.startTime) {
      throw new ValidationError('This assessment has not started yet');
    }
    if (now > assessment.endTime) {
      throw new ValidationError('This assessment window has closed');
    }

    if (assessment.targeting.accessCode && assessment.targeting.accessCode !== accessCode) {
      throw new ValidationError('Invalid assessment access code');
    }

    if (!assessment.targeting?.allStudents) {
      const studentDoc = await User.findById(uId)
        .select('role departmentId batchId classId course semester section')
        .lean();
      if (studentDoc?.role === 'STUDENT') {
        const eligible = AssessmentService.isStudentEligibleForAssessment(assessment, {
          departmentId: studentDoc.departmentId?.toString(),
          batchId: studentDoc.batchId?.toString(),
          classId: studentDoc.classId?.toString(),
          course: studentDoc.course,
          semester: studentDoc.semester,
          section: studentDoc.section,
        });
        if (!eligible) {
          throw new ForbiddenError('You are not mapped to the course, semester, or section for this assessment');
        }
      }
    }

    // Check existing session
    let session = await AssessmentSession.findOne({ assessmentId: aId, userId: uId });

    if (session) {
      if (session.status === 'SUBMITTED' || session.status === 'AUTO_SUBMITTED') {
        throw new ConflictError('You have already submitted this assessment');
      }
    } else {
      // Build shuffled question list
      const shuffled: { sectionId: string; questionId: Types.ObjectId; type: 'APTITUDE' | 'CODING'; points: number }[] = [];

      assessment.sections.forEach((sec) => {
        const secQuestions = [...sec.questions];
        // Fisher-Yates shuffle
        for (let i = secQuestions.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [secQuestions[i], secQuestions[j]] = [secQuestions[j], secQuestions[i]];
        }
        secQuestions.forEach((q) => {
          shuffled.push({
            sectionId: sec.sectionId,
            questionId: q.questionId,
            type: q.type,
            points: q.points,
          });
        });
      });

      const maxScore = shuffled.reduce((sum, q) => sum + q.points, 0);
      const expiresAt = new Date(Math.min(now.getTime() + assessment.durationMinutes * 60 * 1000, assessment.endTime.getTime()));

      try {
        session = await AssessmentSession.create({
          assessmentId: aId,
          userId: uId,
          institutionId: instId,
          status: 'IN_PROGRESS',
          startedAt: now,
          expiresAt,
          shuffledQuestions: shuffled,
          answers: [],
          proctoringEvents: [],
          tabSwitchCount: 0,
          isFlaggedForCheating: false,
          totalScore: 0,
          maxPossibleScore: maxScore,
          percentage: 0,
          isPassed: false,
        });
      } catch (createErr: any) {
        // Handle concurrent StrictMode / double-click duplicate insert gracefully
        if (createErr?.code === 11000) {
          session = await AssessmentSession.findOne({ assessmentId: aId, userId: uId });
          if (!session) throw createErr;
        } else {
          throw createErr;
        }
      }
    }

    // Fetch actual question content safely (hide answers & hidden test cases)
    const aptitudeIds = session.shuffledQuestions.filter((q) => q.type === 'APTITUDE').map((q) => q.questionId);
    const codingIds = session.shuffledQuestions.filter((q) => q.type === 'CODING').map((q) => q.questionId);

    const [aptitudeQuestions, codingQuestions] = await Promise.all([
      QuestionAptitude.find({ _id: { $in: aptitudeIds } }).select('-correctOptionId -explanation').lean(),
      QuestionCoding.find({ _id: { $in: codingIds } }).select('-hiddenTestCases').lean(),
    ]);

    const aptitudeMap = new Map(aptitudeQuestions.map((q) => [q._id.toString(), q]));
    const codingMap = new Map(codingQuestions.map((q) => [q._id.toString(), q]));

    const populatedQuestions = session.shuffledQuestions.map((item) => {
      const qIdStr = item.questionId.toString();
      const content = item.type === 'APTITUDE' ? aptitudeMap.get(qIdStr) : codingMap.get(qIdStr);
      return {
        sectionId: item.sectionId,
        questionId: item.questionId,
        type: item.type,
        points: item.points,
        questionData: content || null,
      };
    });

    return {
      session: {
        _id: session._id,
        assessmentId: session.assessmentId,
        status: session.status,
        startedAt: session.startedAt,
        expiresAt: session.expiresAt,
        tabSwitchCount: session.tabSwitchCount,
        answers: session.answers,
      },
      assessment: {
        _id: assessment._id,
        title: assessment.title,
        durationMinutes: assessment.durationMinutes,
        sections: assessment.sections.map((s) => ({
          sectionId: s.sectionId,
          title: s.title,
          type: s.type,
          order: s.order,
          durationMinutes: s.durationMinutes,
        })),
        proctoring: assessment.proctoring,
      },
      questions: populatedQuestions,
    };
  }

  static async recordTelemetry(assessmentId: string, userId: string, eventType: ProctoringEventType, details?: string) {
    const session = await AssessmentSession.findOne({
      assessmentId: new Types.ObjectId(assessmentId),
      userId: new Types.ObjectId(userId),
      status: 'IN_PROGRESS',
    });

    if (!session) throw new NotFoundError('Active assessment session not found');

    session.proctoringEvents.push({
      eventType,
      timestamp: new Date(),
      details,
    });

    if (eventType === 'TAB_SWITCH') {
      session.tabSwitchCount += 1;
    }

    const assessment = await Assessment.findById(session.assessmentId).lean();
    const maxSwitches = assessment?.proctoring?.maxTabSwitches ?? 3;

    if (session.tabSwitchCount >= maxSwitches) {
      session.isFlaggedForCheating = true;
    }

    let autoSubmitted = false;
    if (assessment?.proctoring?.autoSubmitOnViolationLimit && session.tabSwitchCount >= maxSwitches) {
      session.status = 'AUTO_SUBMITTED';
      session.submittedAt = new Date();
      autoSubmitted = true;
    }

    await session.save();

    return {
      tabSwitchCount: session.tabSwitchCount,
      isFlaggedForCheating: session.isFlaggedForCheating,
      autoSubmitted,
    };
  }

  static async saveAnswer(assessmentId: string, userId: string, answerData: any) {
    const session = await AssessmentSession.findOne({
      assessmentId: new Types.ObjectId(assessmentId),
      userId: new Types.ObjectId(userId),
      status: 'IN_PROGRESS',
    });

    if (!session) throw new NotFoundError('Active assessment session not found');

    const qIdStr = answerData.questionId.toString();
    const existingIdx = session.answers.findIndex((a) => a.questionId.toString() === qIdStr);

    const qObjectId = Types.ObjectId.isValid(answerData.questionId)
      ? new Types.ObjectId(answerData.questionId)
      : (answerData.questionId as any);

    if (existingIdx !== -1) {
      session.answers[existingIdx] = {
        ...session.answers[existingIdx],
        ...answerData,
        questionId: qObjectId,
      };
    } else {
      session.answers.push({
        ...answerData,
        questionId: qObjectId,
        scoreAwarded: 0,
      });
    }

    await session.save();
    return { saved: true, totalAnswers: session.answers.length };
  }

  static async runCode(
    assessmentId: string,
    userId: string,
    questionId: string,
    language: string,
    code: string,
    customInput?: string
  ) {
    const aId = new Types.ObjectId(assessmentId);
    const uId = new Types.ObjectId(userId);

    const session = await AssessmentSession.findOne({
      assessmentId: aId,
      userId: uId,
      status: 'IN_PROGRESS',
    });
    if (!session) throw new NotFoundError('Active assessment session not found');

    let question: any = null;
    if (Types.ObjectId.isValid(questionId)) {
      question = await QuestionCoding.findById(questionId).lean();
    }

    const timeLimitMs = question?.timeLimitMs || 2000;
    const normLang = CodeHarnessBuilder.normalizeLanguage(language);
    const starter = question?.starterCode?.find(
      (s: any) => CodeHarnessBuilder.normalizeLanguage(s.language) === normLang
    );
    const executableCode = CodeHarnessBuilder.assemble(language, code, starter?.driverCode);

    if (customInput !== undefined && customInput.trim() !== '') {
      const singleRes = await CodeExecutor.executeSingle(language, executableCode, customInput, timeLimitMs);
      return {
        isCustomInput: true,
        output: singleRes.stdout,
        error: singleRes.stderr,
        status: singleRes.status,
        executionTimeMs: singleRes.executionTimeMs,
        memoryUsedKb: singleRes.memoryUsedKb,
      };
    }

    const sampleCases = (question?.sampleTestCases || []).map((s: any) => ({
      input: s.input,
      expectedOutput: s.output,
    }));

    if (sampleCases.length === 0) {
      const singleRes = await CodeExecutor.executeSingle(language, executableCode, '', timeLimitMs);
      return {
        isCustomInput: false,
        overallStatus: singleRes.status === 'ACCEPTED' ? 'SAMPLE_PASSED' : singleRes.status,
        totalCases: 1,
        passedCases: singleRes.status === 'ACCEPTED' ? 1 : 0,
        maxExecutionTimeMs: singleRes.executionTimeMs,
        maxMemoryUsedKb: singleRes.memoryUsedKb,
        firstFailedCase:
          singleRes.status !== 'ACCEPTED'
            ? {
              caseNumber: 1,
              input: '(None)',
              expectedOutput: '(Clean Execution)',
              actualOutput: singleRes.stdout || singleRes.stderr,
              errorLog: singleRes.errorLog,
            }
            : undefined,
      };
    }

    const result = await CodeExecutor.evaluateBatch(language, executableCode, sampleCases, timeLimitMs);
    return {
      isCustomInput: false,
      overallStatus: result.overallStatus === 'ACCEPTED' ? 'SAMPLE_PASSED' : result.overallStatus,
      totalCases: result.totalCases,
      passedCases: result.passedCases,
      maxExecutionTimeMs: result.maxExecutionTimeMs,
      maxMemoryUsedKb: result.maxMemoryUsedKb,
      firstFailedCase: result.firstFailedCase,
    };
  }

  static async submitAssessment(assessmentId: string, userId: string, submittedAnswers?: any[]) {
    const aId = new Types.ObjectId(assessmentId);
    const uId = new Types.ObjectId(userId);

    const session = await AssessmentSession.findOne({ assessmentId: aId, userId: uId });
    if (!session) throw new NotFoundError('Session not found');

    if (session.status === 'SUBMITTED') {
      return session;
    }

    // Merge latest client-side answers before grading so unsaved edits are never lost
    if (Array.isArray(submittedAnswers) && submittedAnswers.length > 0) {
      for (const item of submittedAnswers) {
        if (!item?.questionId) continue;
        const qIdStr = item.questionId.toString();
        const existingIdx = session.answers.findIndex((a) => a.questionId.toString() === qIdStr);
        const qObjectId = Types.ObjectId.isValid(item.questionId)
          ? new Types.ObjectId(item.questionId)
          : (item.questionId as any);

        if (existingIdx >= 0) {
          if (item.selectedOptionId !== undefined) session.answers[existingIdx].selectedOptionId = item.selectedOptionId;
          if (item.code !== undefined) session.answers[existingIdx].code = item.code;
          if (item.language !== undefined) session.answers[existingIdx].language = item.language;
        } else {
          session.answers.push({
            questionId: qObjectId,
            type: item.type || 'CODING',
            selectedOptionId: item.selectedOptionId,
            code: item.code,
            language: item.language,
            isCorrect: false,
            scoreAwarded: 0,
            timeSpentSeconds: 0,
          });
        }
      }
    }

    const assessment = await Assessment.findById(aId);
    if (!assessment) throw new NotFoundError('Assessment not found');

    // Section lookups
    const sectionMap = new Map(assessment.sections.map((s) => [s.sectionId, s]));

    // Evaluate answers
    const aptitudeIds = session.shuffledQuestions.filter((q) => q.type === 'APTITUDE').map((q) => q.questionId);
    const codingIds = session.shuffledQuestions.filter((q) => q.type === 'CODING').map((q) => q.questionId);

    const [aptitudeQuestions, codingQuestions] = await Promise.all([
      QuestionAptitude.find({ _id: { $in: aptitudeIds } }).lean(),
      QuestionCoding.find({ _id: { $in: codingIds } }).lean(),
    ]);

    const aptMap = new Map(aptitudeQuestions.map((q) => [q._id.toString(), q]));
    const codingMap = new Map(codingQuestions.map((q) => [q._id.toString(), q]));

    let totalScore = 0;
    let hasPendingGrading = false;

    for (const sq of session.shuffledQuestions) {
      const ans = session.answers.find((a) => a.questionId.toString() === sq.questionId.toString());
      const section = sectionMap.get(sq.sectionId);
      const negRatio = section?.negativeMarkingRatio || 0;

      if (sq.type === 'APTITUDE') {
        const fullQ = aptMap.get(sq.questionId.toString());
        if (ans && fullQ) {
          if (ans.selectedOptionId === fullQ.correctOptionId) {
            ans.isCorrect = true;
            ans.scoreAwarded = sq.points;
            totalScore += sq.points;
          } else if (ans.selectedOptionId) {
            ans.isCorrect = false;
            const penalty = Math.round(sq.points * negRatio * 100) / 100;
            ans.scoreAwarded = -penalty;
            totalScore -= penalty;
          }
        }
      } else if (sq.type === 'CODING') {
        const fullQ = codingMap.get(sq.questionId.toString());
        if (ans && ans.code && ans.code.trim().length > 0) {
          const lang = ans.language || 'python';
          const normLang = CodeHarnessBuilder.normalizeLanguage(lang);
          const starter = fullQ?.starterCode?.find(
            (s: any) => CodeHarnessBuilder.normalizeLanguage(s.language) === normLang
          );
          const executableCode = CodeHarnessBuilder.assemble(lang, ans.code, starter?.driverCode);

          const rawCombined: { input: string; expectedOutput: string; weight?: number }[] = [];
          if (fullQ?.sampleTestCases && fullQ.sampleTestCases.length > 0) {
            fullQ.sampleTestCases.forEach((tc: any) => {
              rawCombined.push({ input: tc.input, expectedOutput: tc.output, weight: 1 });
            });
          }
          if (fullQ?.hiddenTestCases && fullQ.hiddenTestCases.length > 0) {
            fullQ.hiddenTestCases.forEach((tc: any) => {
              rawCombined.push({ input: tc.input, expectedOutput: tc.expectedOutput, weight: tc.weight || 1 });
            });
          }

          const seenInputs = new Set<string>();
          const testCasesToEvaluate = rawCombined.filter((tc) => {
            const key = tc.input.trim();
            if (seenInputs.has(key)) return false;
            seenInputs.add(key);
            return true;
          });

          if (testCasesToEvaluate.length > 0) {
            try {
              const evalResult = await CodeExecutor.evaluateBatch(
                lang,
                executableCode,
                testCasesToEvaluate,
                fullQ?.timeLimitMs || 2000
              );
              ans.executionStatus = evalResult.overallStatus;
              ans.testCasesPassed = evalResult.passedCases;
              ans.totalTestCases = evalResult.totalCases;

              const passRatio = evalResult.totalCases > 0 ? evalResult.passedCases / evalResult.totalCases : 0;
              const pointsEarned = Math.round(sq.points * passRatio * 100) / 100;
              ans.scoreAwarded = pointsEarned;
              ans.isCorrect = evalResult.passedCases === evalResult.totalCases && evalResult.totalCases > 0;
              totalScore += pointsEarned;
            } catch (runnerErr: any) {
              console.info(
                `[ASSESSMENT] Coding grading deferred (PENDING_REVIEW) for question ${sq.questionId}: ${
                  runnerErr?.errorCode || runnerErr?.message || 'runner unavailable'
                }`
              );
              ans.executionStatus = 'PENDING_REVIEW';
              ans.isCorrect = false;
              ans.scoreAwarded = 0;
              hasPendingGrading = true;
            }
          } else {
            // No test cases configured — never award automatic free marks
            ans.executionStatus = 'PENDING_REVIEW';
            ans.isCorrect = false;
            ans.scoreAwarded = 0;
            hasPendingGrading = true;
          }
        } else if (ans) {
          ans.executionStatus = 'NOT_ATTEMPTED';
          ans.isCorrect = false;
          ans.scoreAwarded = 0;
        }
      }
    }

    totalScore = Math.max(0, Math.round(totalScore * 100) / 100);
    const maxScore = Math.max(1, session.maxPossibleScore);
    const pct = Math.min(100, Math.round((totalScore / maxScore) * 100));

    session.status = session.status === 'AUTO_SUBMITTED' ? 'AUTO_SUBMITTED' : 'SUBMITTED';
    session.gradingStatus = hasPendingGrading ? 'PENDING' : 'COMPLETE';
    session.submittedAt = new Date();
    session.totalScore = totalScore;
    session.percentage = pct;
    session.isPassed = hasPendingGrading ? false : pct >= 40;

    await session.save();

    // Increment user metrics
    await User.findByIdAndUpdate(uId, {
      $inc: { 'metrics.totalPoints': totalScore, 'metrics.aptitudeTestsTaken': 1 },
    });

    return session;
  }

  /**
   * Regrades ONLY coding answers in PENDING_REVIEW for a single session,
   * strictly scoped to the caller's institution. Idempotent: safe to call twice,
   * and adds only the score difference to metrics.totalPoints.
   */
  static async regradePendingSession(assessmentId: string, sessionId: string, institutionId: string) {
    const aId = new Types.ObjectId(assessmentId);
    const sId = new Types.ObjectId(sessionId);
    const instId = new Types.ObjectId(institutionId);

    const session = await AssessmentSession.findOne({ _id: sId, assessmentId: aId, institutionId: instId });
    if (!session) throw new NotFoundError('Assessment session not found in your institution');

    const pendingAnswers = session.answers.filter(
      (a) => a.type === 'CODING' && a.executionStatus === 'PENDING_REVIEW' && a.code && a.code.trim().length > 0
    );

    if (pendingAnswers.length === 0) {
      return { session, regradedCount: 0, remainingPending: 0, scoreDelta: 0 };
    }

    const codingIds = pendingAnswers.map((a) => a.questionId);
    const codingQuestions = await QuestionCoding.find({ _id: { $in: codingIds } }).lean();
    const codingMap = new Map(codingQuestions.map((q) => [q._id.toString(), q]));
    const sqMap = new Map(session.shuffledQuestions.map((sq) => [sq.questionId.toString(), sq]));

    const oldTotalScore = session.totalScore || 0;
    let regradedCount = 0;

    for (const ans of pendingAnswers) {
      const sq = sqMap.get(ans.questionId.toString());
      const fullQ = codingMap.get(ans.questionId.toString());
      if (!sq || !fullQ) continue;

      const rawCombined: { input: string; expectedOutput: string }[] = [];
      if (fullQ.sampleTestCases?.length) {
        fullQ.sampleTestCases.forEach((tc: any) =>
          rawCombined.push({ input: tc.input, expectedOutput: tc.output })
        );
      }
      if (fullQ.hiddenTestCases?.length) {
        fullQ.hiddenTestCases.forEach((tc: any) =>
          rawCombined.push({ input: tc.input, expectedOutput: tc.expectedOutput })
        );
      }
      const seen = new Set<string>();
      const testCases = rawCombined.filter((tc) => {
        const key = tc.input.trim();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

      if (testCases.length === 0) continue;

      const lang = ans.language || 'python';
      const normLang = CodeHarnessBuilder.normalizeLanguage(lang);
      const starter = fullQ.starterCode?.find(
        (s: any) => CodeHarnessBuilder.normalizeLanguage(s.language) === normLang
      );
      const executableCode = CodeHarnessBuilder.assemble(lang, ans.code!, starter?.driverCode);

      try {
        const evalResult = await CodeExecutor.evaluateBatch(
          lang,
          executableCode,
          testCases,
          fullQ.timeLimitMs || 2000
        );
        const passRatio = evalResult.totalCases > 0 ? evalResult.passedCases / evalResult.totalCases : 0;
        ans.executionStatus = evalResult.overallStatus;
        ans.testCasesPassed = evalResult.passedCases;
        ans.totalTestCases = evalResult.totalCases;
        ans.scoreAwarded = Math.round(sq.points * passRatio * 100) / 100;
        ans.isCorrect = evalResult.passedCases === evalResult.totalCases && evalResult.totalCases > 0;
        regradedCount += 1;
      } catch {
        // Keep PENDING_REVIEW if executor is still unavailable
      }
    }

    const remainingPending = session.answers.filter(
      (a) => a.type === 'CODING' && a.executionStatus === 'PENDING_REVIEW'
    ).length;

    const recomputedTotal = Math.max(
      0,
      Math.round(session.answers.reduce((acc, a) => acc + (a.scoreAwarded || 0), 0) * 100) / 100
    );
    const maxScore = Math.max(1, session.maxPossibleScore || 1);
    const pct = Math.min(100, Math.round((recomputedTotal / maxScore) * 100));
    const scoreDelta = Math.round((recomputedTotal - oldTotalScore) * 100) / 100;

    session.totalScore = recomputedTotal;
    session.percentage = pct;
    session.gradingStatus = remainingPending > 0 ? 'PENDING' : 'COMPLETE';
    session.isPassed = remainingPending > 0 ? false : pct >= 40;
    await session.save();

    if (scoreDelta !== 0) {
      await User.findByIdAndUpdate(session.userId, {
        $inc: { 'metrics.totalPoints': scoreDelta },
      });
    }

    return { session, regradedCount, remainingPending, scoreDelta };
  }

  static async getLiveMonitor(
    assessmentId: string,
    institutionId: string,
    requester?: { userId?: string; role?: string }
  ) {
    const aId = new Types.ObjectId(assessmentId);
    const instId = new Types.ObjectId(institutionId);

    const assessment = await Assessment.findOne({ _id: aId, institutionId: instId }).lean();
    if (!assessment) throw new NotFoundError('Assessment not found');

    let sessions = await AssessmentSession.find({ assessmentId: aId })
      .populate('userId', 'firstName lastName rollNumber email course semester section')
      .sort({ startedAt: -1 })
      .lean();

    if (requester?.role === 'FACULTY' && requester.userId) {
      const faculty = await User.findById(requester.userId).select('assignedCohorts').lean();
      const assignedCohorts = (faculty?.assignedCohorts || []).filter(
        (c) => c.course && c.semester !== undefined && c.section
      );
      sessions =
        assignedCohorts.length === 0
          ? []
          : sessions.filter(
            (s: any) =>
              s.userId &&
              assignedCohorts.some((fc) => AssessmentService.cohortMatches(fc, s.userId))
          );
    }

    return {
      assessment: {
        _id: assessment._id,
        title: assessment.title,
        startTime: assessment.startTime,
        endTime: assessment.endTime,
        durationMinutes: assessment.durationMinutes,
        maxTabSwitches: assessment.proctoring?.maxTabSwitches ?? 3,
      },
      candidates: sessions.map((s: any) => ({
        sessionId: s._id,
        userId: s.userId?._id,
        name: s.userId ? `${s.userId.firstName} ${s.userId.lastName}` : 'Candidate',
        rollNumber: s.userId?.rollNumber,
        email: s.userId?.email,
        status: s.status,
        startedAt: s.startedAt,
        submittedAt: s.submittedAt,
        tabSwitchCount: s.tabSwitchCount,
        isFlaggedForCheating: s.isFlaggedForCheating,
        totalScore: s.totalScore,
        maxPossibleScore: s.maxPossibleScore,
        percentage: s.percentage,
        isPassed: s.isPassed,
      })),
    };
  }

  static async getFacultySubmissionsOverview(
    institutionId: string,
    requester?: { userId?: string; role?: string }
  ) {
    const instId = new Types.ObjectId(institutionId);

    let sessions = await AssessmentSession.find({ institutionId: instId })
      .populate('userId', 'firstName lastName rollNumber email course semester section')
      .populate('assessmentId', 'title')
      .sort({ submittedAt: -1, startedAt: -1 })
      .limit(100)
      .lean();

    if (requester?.role === 'FACULTY' && requester.userId) {
      const faculty = await User.findById(requester.userId).select('assignedCohorts').lean();
      const assignedCohorts = (faculty?.assignedCohorts || []).filter(
        (c) => c.course && c.semester !== undefined && c.section
      );
      sessions =
        assignedCohorts.length === 0
          ? []
          : sessions.filter(
            (s: any) =>
              s.userId &&
              assignedCohorts.some((fc) => AssessmentService.cohortMatches(fc, s.userId))
          );
    }

    const submitted = sessions.filter((s: any) => s.status === 'SUBMITTED' || s.status === 'AUTO_SUBMITTED');
    const graded = submitted.filter((s: any) => s.gradingStatus !== 'PENDING');
    const avgPct =
      graded.length > 0
        ? Math.round(graded.reduce((acc: number, s: any) => acc + (s.percentage || 0), 0) / graded.length)
        : 0;

    return {
      stats: {
        totalAttempts: sessions.length,
        totalSubmissions: submitted.length,
        pendingGradingCount: submitted.length - graded.length,
        averagePercentage: avgPct,
      },
      submissions: sessions.map((s: any) => ({
        sessionId: s._id,
        assessmentId: s.assessmentId?._id || s.assessmentId,
        assessmentTitle: s.assessmentId?.title || 'Assessment',
        userId: s.userId?._id,
        studentName: s.userId ? `${s.userId.firstName} ${s.userId.lastName}` : 'Student',
        rollNumber: s.userId?.rollNumber,
        email: s.userId?.email,
        status: s.status,
        gradingStatus: s.gradingStatus || 'COMPLETE',
        totalScore: s.totalScore || 0,
        maxPossibleScore: s.maxPossibleScore || 0,
        percentage: s.percentage || 0,
        isPassed: s.gradingStatus === 'PENDING' ? false : !!s.isPassed,
        tabSwitchCount: s.tabSwitchCount || 0,
        startedAt: s.startedAt,
        submittedAt: s.submittedAt,
      })),
    };
  }

  static async getAssessmentAnalytics(assessmentId: string, institutionId: string) {
    const aId = new Types.ObjectId(assessmentId);
    const instId = new Types.ObjectId(institutionId);

    const assessment = await Assessment.findOne({ _id: aId, institutionId: instId }).lean();
    if (!assessment) throw new NotFoundError('Assessment not found');

    const sessions = await AssessmentSession.find({
      assessmentId: aId,
      status: { $in: ['SUBMITTED', 'AUTO_SUBMITTED'] },
      gradingStatus: { $ne: 'PENDING' },
    })
      .populate('userId', 'firstName lastName rollNumber email')
      .sort({ totalScore: -1 })
      .lean();

    const totalSubmitted = sessions.length;
    const scores = sessions.map((s) => s.totalScore);
    const highestScore = scores.length > 0 ? Math.max(...scores) : 0;
    const lowestScore = scores.length > 0 ? Math.min(...scores) : 0;
    const avgScore = scores.length > 0 ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : 0;
    const passedCount = sessions.filter((s) => s.isPassed).length;
    const passPercentage = totalSubmitted > 0 ? Math.round((passedCount / totalSubmitted) * 100) : 0;

    return {
      assessmentTitle: assessment.title,
      summary: {
        totalSubmitted,
        highestScore,
        lowestScore,
        avgScore,
        passedCount,
        passPercentage,
      },
      rankedResults: sessions.map((s: any, idx) => ({
        rank: idx + 1,
        name: s.userId ? `${s.userId.firstName} ${s.userId.lastName}` : 'Candidate',
        rollNumber: s.userId?.rollNumber,
        email: s.userId?.email,
        totalScore: s.totalScore,
        percentage: s.percentage,
        isPassed: s.isPassed,
        tabSwitches: s.tabSwitchCount,
        isFlagged: s.isFlaggedForCheating,
      })),
    };
  }

  static async getFacultyResultsArchive(
    institutionId: string,
    requester?: { userId?: string; role?: string }
  ) {
    const instId = new Types.ObjectId(institutionId);

    let assessments = await Assessment.find({ institutionId: instId })
      .sort({ createdAt: -1 })
      .lean();

    let assignedCohorts: { course: string; semester: number; section: string }[] = [];
    if (requester?.role === 'FACULTY' && requester.userId) {
      const faculty = await User.findById(requester.userId).select('assignedCohorts').lean();
      assignedCohorts = (faculty?.assignedCohorts || []).filter(
        (c) => c.course && c.semester !== undefined && c.section
      );
      assessments = assessments.filter(
        (a) =>
          a.createdBy?.toString() === requester.userId ||
          (a.targeting?.cohorts || []).some((c: any) =>
            assignedCohorts.some((fc) => AssessmentService.cohortMatches(c, fc))
          )
      );
    }

    const assessmentIds = assessments.map((a) => a._id);
    let sessions = await AssessmentSession.find({ assessmentId: { $in: assessmentIds } })
      .populate('userId', 'firstName lastName rollNumber email course semester section')
      .sort({ submittedAt: -1, startedAt: -1 })
      .lean();

    if (requester?.role === 'FACULTY' && assignedCohorts.length > 0) {
      sessions = sessions.filter(
        (s: any) =>
          s.userId && assignedCohorts.some((fc) => AssessmentService.cohortMatches(fc, s.userId))
      );
    }

    const sessionsByAssessment = new Map<string, any[]>();
    for (const s of sessions) {
      const key = s.assessmentId.toString();
      const arr = sessionsByAssessment.get(key) || [];
      arr.push(s);
      sessionsByAssessment.set(key, arr);
    }

    return assessments.map((a) => {
      const list = sessionsByAssessment.get(a._id.toString()) || [];
      const submitted = list.filter((s) => s.status === 'SUBMITTED' || s.status === 'AUTO_SUBMITTED');
      const graded = submitted.filter((s) => s.gradingStatus !== 'PENDING');
      const passedCount = graded.filter((s) => s.isPassed).length;
      const failedCount = graded.length - passedCount;
      const percentages = graded.map((s) => Number(s.percentage || 0));
      const averagePercentage =
        percentages.length > 0
          ? Math.round(percentages.reduce((acc, v) => acc + v, 0) / percentages.length)
          : 0;
      const highestPercentage = percentages.length > 0 ? Math.max(...percentages) : 0;
      const lowestPercentage = percentages.length > 0 ? Math.min(...percentages) : 0;
      const passRate = graded.length > 0 ? Math.round((passedCount / graded.length) * 100) : 0;

      const buckets = [
        { label: '0-25%', min: 0, max: 25, count: 0 },
        { label: '26-50%', min: 26, max: 50, count: 0 },
        { label: '51-75%', min: 51, max: 75, count: 0 },
        { label: '76-100%', min: 76, max: 100, count: 0 },
      ];
      for (const pct of percentages) {
        const b = buckets.find((x) => pct >= x.min && pct <= x.max) || buckets[0];
        b.count += 1;
      }

      const totalQuestions = a.sections.reduce((acc, s) => acc + (s.questions?.length || 0), 0);
      const totalPoints = a.sections.reduce(
        (acc, s) => acc + s.questions.reduce((qAcc, q) => qAcc + q.points, 0),
        0
      );

      return {
        _id: a._id,
        title: a.title,
        description: a.description,
        type: a.type,
        status: a.status,
        isDeleted: a.status === 'ARCHIVED',
        deletedAt: a.deletedAt,
        startTime: a.startTime,
        endTime: a.endTime,
        durationMinutes: a.durationMinutes,
        totalQuestions,
        totalPoints,
        cohorts: a.targeting?.cohorts || [],
        analytics: {
          attemptedCount: list.length,
          submittedCount: submitted.length,
          passedCount,
          failedCount,
          passRate,
          averagePercentage,
          highestPercentage,
          lowestPercentage,
          scoreDistribution: buckets.map(({ label, count }) => ({ label, count })),
        },
        results: list.map((s: any) => ({
          sessionId: s._id,
          userId: s.userId?._id,
          studentName: s.userId ? `${s.userId.firstName} ${s.userId.lastName}` : 'Student',
          rollNumber: s.userId?.rollNumber || '-',
          email: s.userId?.email || '',
          course: s.userId?.course,
          semester: s.userId?.semester,
          section: s.userId?.section,
          status: s.status,
          gradingStatus: s.gradingStatus || 'COMPLETE',
          totalScore: s.totalScore || 0,
          maxPossibleScore: s.maxPossibleScore || totalPoints,
          percentage: s.percentage || 0,
          isPassed: s.gradingStatus === 'PENDING' ? false : !!s.isPassed,
          tabSwitchCount: s.tabSwitchCount || 0,
          startedAt: s.startedAt,
          submittedAt: s.submittedAt,
        })),
      };
    });
  }
}
