import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useAuth } from '../../context/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Code2, Flame, Trophy, FileCheck, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export const StudentDashboard: React.FC = () => {
  const { user } = useAuth();
  const [bestAts, setBestAts] = useState<number | null>(null);
  const [resumeCount, setResumeCount] = useState<number>(0);
  const [recommended, setRecommended] = useState<any[]>([]);
  const [upcomingTests, setUpcomingTests] = useState<any[]>([]);
  const [rankInfo, setRankInfo] = useState<{ rank?: number; total?: number } | null>(null);
  const [roadmapCount, setRoadmapCount] = useState<number>(0);

  const metrics = user?.metrics || {
    codingProblemsSolved: 0,
    aptitudeTestsTaken: 0,
    globalRank: 0,
    institutionRank: 0,
    currentStreak: 0,
    longestStreak: 0,
    totalPoints: 0,
  };

  useEffect(() => {
    Promise.all([
      axios.get('/resumes').catch(() => ({ data: { data: [] } })),
      axios.get('/coding', { params: { limit: 3 } }).catch(() => ({ data: { data: [] } })),
      axios.get('/assessments').catch(() => ({ data: { data: [] } })),
      axios.get('/leaderboards').catch(() => ({ data: { data: {} } })),
      axios.get('/roadmaps').catch(() => ({ data: { data: [] } })),
    ]).then(([resumesRes, codingRes, testsRes, lbRes, rmRes]) => {
      const resumes = resumesRes.data?.data || [];
      setResumeCount(resumes.length);
      if (resumes.length > 0) {
        const scores = resumes.map((r: any) => Number(r.atsScoreCache?.totalScore || 0));
        setBestAts(Math.max(...scores));
      } else {
        setBestAts(null);
      }

      setRecommended(codingRes.data?.data || []);
      setUpcomingTests(testsRes.data?.data || []);

      const lbData = lbRes.data?.data;
      if (lbData?.myRank?.rank) {
        setRankInfo({ rank: lbData.myRank.rank, total: lbData.totalParticipants || lbData.leaderboard?.length });
      }
      setRoadmapCount((rmRes.data?.data || []).length);
    });
  }, []);

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-medium text-[#ededed] tracking-tight">
            Student Workspace
          </h1>
          <p className="mt-1 text-sm text-[#a1a1a6]">
            {user?.firstName} {user?.lastName} · Daily DSA practice, aptitude drills and institutional tests
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link to="/tests">
            <Button variant="secondary" size="md">
              Upcoming tests
            </Button>
          </Link>
          <Link to="/coding">
            <Button variant="primary" size="md" rightIcon={<ArrowRight className="w-4 h-4" />}>
              Continue DSA practice
            </Button>
          </Link>
        </div>
      </div>

      {/* Live Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-[#85858b]">
            <span>Daily streak</span>
            <Flame className="w-4 h-4 text-[#85858b]" strokeWidth={1.5} />
          </div>
          <h3 className="text-3xl font-medium text-[#ededed] mt-3 tabular-nums">{metrics.currentStreak}d</h3>
          <p className="text-xs text-[#a1a1a6] mt-1 tabular-nums">Longest: {metrics.longestStreak} days</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-[#85858b]">
            <span>Coding solved</span>
            <Code2 className="w-4 h-4 text-[#85858b]" strokeWidth={1.5} />
          </div>
          <h3 className="text-3xl font-medium text-[#ededed] mt-3 tabular-nums">{metrics.codingProblemsSolved}</h3>
          <p className="text-xs text-[#a1a1a6] mt-1 tabular-nums">Points: {metrics.totalPoints}</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-[#85858b]">
            <span>Leaderboard rank</span>
            <Trophy className="w-4 h-4 text-[#85858b]" strokeWidth={1.5} />
          </div>
          <h3 className="text-3xl font-medium text-[#ededed] mt-3 tabular-nums">
            {rankInfo?.rank ? `#${rankInfo.rank}` : '—'}
          </h3>
          <p className="text-xs text-[#a1a1a6] mt-1 tabular-nums">
            {rankInfo?.total
              ? `Out of ${rankInfo.total} student(s)`
              : rankInfo?.rank
                ? 'Live campus standing'
                : 'Solve problems to rank'}
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-[#85858b]">
            <span>ATS resume score</span>
            <FileCheck className="w-4 h-4 text-[#85858b]" strokeWidth={1.5} />
          </div>
          <h3 className="text-3xl font-medium text-[#ededed] mt-3 tabular-nums">
            {bestAts !== null ? `${bestAts} / 100` : '—'}
          </h3>
          <p className="text-xs text-[#a1a1a6] mt-1">
            {resumeCount > 0 ? `${resumeCount} saved resume(s)` : 'No resume uploaded yet'}
          </p>
        </Card>
      </div>

      {/* Main Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recommended Practice Problems */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Recommended For You</CardTitle>
                <CardDescription>Live problems from the Swadhyayi coding library</CardDescription>
              </div>
              <Link to="/coding" className="text-xs font-semibold text-brand-400 hover:text-brand-300">
                View All Questions &rarr;
              </Link>
            </CardHeader>
            <div className="divide-y divide-slate-800">
              {recommended.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  No problems available yet. Check the Coding Practice tab.
                </div>
              ) : (
                recommended.map((p, idx) => (
                  <div key={p._id || idx} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-400 shrink-0">
                        0{idx + 1}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-100 truncate">{p.title}</p>
                        <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-400 truncate">
                          <span>{p.patterns?.[0] || p.category || 'DSA'}</span>
                          {p.companyTags?.[0]?.company && (
                            <>
                              <span>•</span>
                              <span className="text-amber-400 font-medium">{p.companyTags[0].company}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge
                        variant={p.difficulty === 'HARD' ? 'danger' : p.difficulty === 'MEDIUM' ? 'warning' : 'success'}
                      >
                        {p.difficulty}
                      </Badge>
                      <Link to={`/coding/${p.slug}`}>
                        <Button variant="outline" size="sm">
                          Solve
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        {/* Right Column: Assigned Tests & Roadmaps */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="text-base">Assigned Institutional Tests</CardTitle>
                <CardDescription>Scheduled by college faculty &amp; placement cell</CardDescription>
              </div>
            </CardHeader>
            <div className="space-y-3">
              {upcomingTests.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">No institutional assessments assigned right now.</p>
              ) : (
                upcomingTests.slice(0, 2).map((test) => (
                  <div
                    key={test._id}
                    className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 hover:border-brand-500/30 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-brand-400 uppercase tracking-wider truncate">
                        {test.type || 'Assessment'}
                      </span>
                      <Badge variant="brand" size="sm">{test.status || 'Active'}</Badge>
                    </div>
                    <h4 className="text-sm font-semibold text-slate-100 mt-1">{test.title}</h4>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                      <span>Duration: {test.durationMinutes} mins</span>
                      <Link to="/tests">
                        <Button variant="primary" size="sm">
                          View
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle className="text-base">Career Roadmaps</CardTitle>
                <CardDescription>
                  {roadmapCount > 0 ? `${roadmapCount} structured tracks available` : 'Explore role-based paths'}
                </CardDescription>
              </div>
            </CardHeader>
            <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 space-y-3">
              <p className="text-xs text-slate-400">
                Choose a track (Full Stack, SDE, AI/ML, DevOps) to follow step-by-step milestones.
              </p>
              <Link to="/roadmaps">
                <Button variant="outline" size="sm" className="w-full">
                  Explore Roadmap Tracks
                </Button>
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
