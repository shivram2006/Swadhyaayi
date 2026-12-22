import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { LoginPage } from './pages/auth/LoginPage';

// Lazy-load all non-login route pages to minimize initial login bundle size
const RegisterInstitutionPage = lazy(() =>
  import('./pages/auth/RegisterInstitutionPage').then((m) => ({ default: m.RegisterInstitutionPage }))
);
const RegisterStudentPage = lazy(() =>
  import('./pages/auth/RegisterStudentPage').then((m) => ({ default: m.RegisterStudentPage }))
);
const StudentDashboard = lazy(() =>
  import('./pages/dashboard/StudentDashboard').then((m) => ({ default: m.StudentDashboard }))
);
const InstitutionAdminDashboard = lazy(() =>
  import('./pages/dashboard/InstitutionAdminDashboard').then((m) => ({ default: m.InstitutionAdminDashboard }))
);
const FacultyDashboard = lazy(() =>
  import('./pages/dashboard/FacultyDashboard').then((m) => ({ default: m.FacultyDashboard }))
);
const SuperAdminDashboard = lazy(() =>
  import('./pages/dashboard/SuperAdminDashboard').then((m) => ({ default: m.SuperAdminDashboard }))
);
const StudentManagementPage = lazy(() =>
  import('./pages/admin/StudentManagementPage').then((m) => ({ default: m.StudentManagementPage }))
);
const StudentProfilePage = lazy(() =>
  import('./pages/student/StudentProfilePage').then((m) => ({ default: m.StudentProfilePage }))
);
const StudentSubscriptionPage = lazy(() =>
  import('./pages/student/StudentSubscriptionPage').then((m) => ({ default: m.StudentSubscriptionPage }))
);
const CodingProblemListPage = lazy(() =>
  import('./pages/coding/CodingProblemListPage').then((m) => ({ default: m.CodingProblemListPage }))
);
const CodingWorkspacePage = lazy(() =>
  import('./pages/coding/CodingWorkspacePage').then((m) => ({ default: m.CodingWorkspacePage }))
);
const AptitudeHubPage = lazy(() =>
  import('./pages/aptitude/AptitudeHubPage').then((m) => ({ default: m.AptitudeHubPage }))
);
const AptitudePracticePage = lazy(() =>
  import('./pages/aptitude/AptitudePracticePage').then((m) => ({ default: m.AptitudePracticePage }))
);
const RoadmapCatalogPage = lazy(() =>
  import('./pages/roadmap/RoadmapCatalogPage').then((m) => ({ default: m.RoadmapCatalogPage }))
);
const RoadmapViewerPage = lazy(() =>
  import('./pages/roadmap/RoadmapViewerPage').then((m) => ({ default: m.RoadmapViewerPage }))
);
const LeaderboardPage = lazy(() =>
  import('./pages/leaderboard/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage }))
);
const AssessmentListPage = lazy(() =>
  import('./pages/assessment/AssessmentListPage').then((m) => ({ default: m.AssessmentListPage }))
);
const AssessmentArenaPage = lazy(() =>
  import('./pages/assessment/AssessmentArenaPage').then((m) => ({ default: m.AssessmentArenaPage }))
);
const FacultyAssessmentMonitorPage = lazy(() =>
  import('./pages/assessment/FacultyAssessmentMonitorPage').then((m) => ({ default: m.FacultyAssessmentMonitorPage }))
);
const ResumeListPage = lazy(() =>
  import('./pages/resume/ResumeListPage').then((m) => ({ default: m.ResumeListPage }))
);
const ResumeEditorPage = lazy(() =>
  import('./pages/resume/ResumeEditorPage').then((m) => ({ default: m.ResumeEditorPage }))
);
const JobDiscoveryPage = lazy(() =>
  import('./pages/opportunity/JobDiscoveryPage').then((m) => ({ default: m.JobDiscoveryPage }))
);
const ApplicationTrackerPage = lazy(() =>
  import('./pages/opportunity/ApplicationTrackerPage').then((m) => ({ default: m.ApplicationTrackerPage }))
);
const MockInterviewPage = lazy(() =>
  import('./pages/interview/MockInterviewPage').then((m) => ({ default: m.MockInterviewPage }))
);
const PlacementAnalyticsPage = lazy(() =>
  import('./pages/admin/PlacementAnalyticsPage').then((m) => ({ default: m.PlacementAnalyticsPage }))
);
const CollegeSubscriptionPage = lazy(() =>
  import('./pages/admin/CollegeSubscriptionPage').then((m) => ({ default: m.CollegeSubscriptionPage }))
);
const SuperAdminSubscriptionsPage = lazy(() =>
  import('./pages/super/SuperAdminSubscriptionsPage').then((m) => ({ default: m.SuperAdminSubscriptionsPage }))
);
const FacultySectionsPage = lazy(() =>
  import('./pages/faculty/FacultySectionsPage').then((m) => ({ default: m.FacultySectionsPage }))
);
const CreateAssessmentPage = lazy(() =>
  import('./pages/faculty/CreateAssessmentPage').then((m) => ({ default: m.CreateAssessmentPage }))
);
const FacultyQuestionBankPage = lazy(() =>
  import('./pages/faculty/FacultyQuestionBankPage').then((m) => ({ default: m.FacultyQuestionBankPage }))
);
const FacultyResultsPage = lazy(() =>
  import('./pages/faculty/FacultyResultsPage').then((m) => ({ default: m.FacultyResultsPage }))
);

const RouteFallback: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#141415] text-[#85858b]">
    <div className="flex flex-col items-center gap-2">
      <div className="w-6 h-6 border-2 border-[#3b82f6] border-t-transparent rounded-full animate-spin" />
      <p className="text-xs">Loading workspace...</p>
    </div>
  </div>
);

const HomeRedirect: React.FC = () => {
  const { isAuthenticated, user, isLoading } = useAuth();

  if (isLoading) {
    return <RouteFallback />;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role === 'STUDENT') {
    return <Navigate to={user.isSubscribed ? '/dashboard/student' : '/subscription'} replace />;
  }
  if (user.role === 'INSTITUTION_ADMIN' || user.role === 'PLACEMENT_OFFICER') return <Navigate to="/dashboard/admin" replace />;
  if (user.role === 'FACULTY') return <Navigate to="/dashboard/faculty" replace />;
  if (user.role === 'SUPER_ADMIN') return <Navigate to="/dashboard/super" replace />;

  return <Navigate to="/login" replace />;
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            {/* Public Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterStudentPage />} />
            <Route path="/register-student" element={<RegisterStudentPage />} />
            <Route path="/register-institution" element={<RegisterInstitutionPage />} />
            <Route path="/" element={<HomeRedirect />} />

            {/* Student Subscription Gate */}
            <Route element={<ProtectedRoute allowedRoles={['STUDENT']} />}>
              <Route path="/subscription" element={<StudentSubscriptionPage />} />
            </Route>

            {/* Protected Dashboard Routes */}
            <Route element={<DashboardLayout />}>
              {/* Student Portal */}
              <Route element={<ProtectedRoute allowedRoles={['STUDENT']} />}>
                <Route path="/dashboard/student" element={<StudentDashboard />} />
                <Route path="/profile" element={<StudentProfilePage />} />
                <Route path="/coding" element={<CodingProblemListPage />} />
                <Route path="/aptitude" element={<AptitudeHubPage />} />
                <Route path="/aptitude/practice" element={<AptitudePracticePage />} />
                <Route path="/roadmaps" element={<RoadmapCatalogPage />} />
                <Route path="/roadmaps/:slug" element={<RoadmapViewerPage />} />
                <Route path="/leaderboard" element={<LeaderboardPage />} />
                <Route path="/tests" element={<AssessmentListPage />} />
                <Route path="/assessments" element={<AssessmentListPage />} />
                <Route path="/assessments/:id/arena" element={<AssessmentArenaPage />} />
                <Route path="/resume" element={<ResumeListPage />} />
                <Route path="/resumes" element={<ResumeListPage />} />
                <Route path="/resumes/:id" element={<ResumeEditorPage />} />
                <Route path="/jobs" element={<JobDiscoveryPage />} />
                <Route path="/opportunities" element={<JobDiscoveryPage />} />
                <Route path="/applications" element={<ApplicationTrackerPage />} />
                <Route path="/pipeline" element={<ApplicationTrackerPage />} />
                <Route path="/mock-interview" element={<MockInterviewPage />} />
              </Route>

              {/* Shared Coding Workspace (Students + Faculty/Admin Preview) */}
              <Route element={<ProtectedRoute allowedRoles={['STUDENT', 'FACULTY', 'INSTITUTION_ADMIN', 'PLACEMENT_OFFICER']} />}>
                <Route path="/coding/:slug" element={<CodingWorkspacePage />} />
              </Route>

              {/* Institution Admin Portal */}
              <Route element={<ProtectedRoute allowedRoles={['INSTITUTION_ADMIN', 'PLACEMENT_OFFICER']} />}>
                <Route path="/dashboard/admin" element={<InstitutionAdminDashboard />} />
                <Route path="/admin/students" element={<StudentManagementPage />} />
                <Route path="/admin/tests" element={<AssessmentListPage />} />
                <Route path="/admin/placement-analytics" element={<PlacementAnalyticsPage />} />
                <Route path="/admin/subscription" element={<CollegeSubscriptionPage />} />
              </Route>

              {/* Faculty Portal (Shared Live Monitor for Faculty + Admins) */}
              <Route element={<ProtectedRoute allowedRoles={['FACULTY', 'INSTITUTION_ADMIN', 'PLACEMENT_OFFICER']} />}>
                <Route path="/dashboard/faculty" element={<FacultyDashboard />} />
                <Route path="/faculty/classes" element={<FacultySectionsPage />} />
                <Route path="/faculty/tests/new" element={<CreateAssessmentPage />} />
                <Route path="/faculty/create-test" element={<CreateAssessmentPage />} />
                <Route path="/faculty/question-bank" element={<FacultyQuestionBankPage />} />
                <Route path="/faculty/tests" element={<AssessmentListPage />} />
                <Route path="/faculty/results" element={<FacultyResultsPage />} />
                <Route path="/assessments/:id/monitor" element={<FacultyAssessmentMonitorPage />} />
              </Route>

              {/* Super Admin Portal */}
              <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN']} />}>
                <Route path="/dashboard/super" element={<SuperAdminDashboard />} />
                <Route path="/super/subscriptions" element={<SuperAdminSubscriptionsPage />} />
              </Route>
            </Route>

            {/* Catch-all fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
};
