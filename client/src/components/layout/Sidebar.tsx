import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Code2,
  BrainCircuit,
  Map,
  Trophy,
  ClipboardCheck,
  FileText,
  Briefcase,
  Settings,
  Users,
  LayoutDashboard,
  User,
  BarChart3,
  Video,
  Kanban,
} from 'lucide-react';

interface SidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen = false, onCloseMobile }) => {
  const { user } = useAuth();
  const role = user?.role;

  const studentLinks = [
    { to: '/dashboard/student', label: 'My Workspace', icon: LayoutDashboard },
    { to: '/profile', label: 'My Profile & Skills', icon: User },
    { to: '/coding', label: 'Coding Practice', icon: Code2 },
    { to: '/aptitude', label: 'Aptitude Prep', icon: BrainCircuit },
    { to: '/roadmaps', label: 'Career Roadmaps', icon: Map },
    { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
    { to: '/tests', label: 'My Assessments', icon: ClipboardCheck },
    { to: '/resume', label: 'ATS Resume Builder', icon: FileText },
    { to: '/jobs', label: 'Job Discovery', icon: Briefcase },
    { to: '/applications', label: 'Applications', icon: Kanban },
    { to: '/mock-interview', label: 'AI Mock Interview', icon: Video },
  ];

  const adminLinks = [
    { to: '/dashboard/admin', label: 'College Overview', icon: LayoutDashboard },
    { to: '/admin/students', label: 'Student Management', icon: Users },
    { to: '/admin/tests', label: 'Institutional Tests', icon: ClipboardCheck },
    { to: '/admin/placement-analytics', label: 'Placement Insights', icon: Trophy },
    { to: '/admin/subscription', label: 'Subscription & Seats', icon: Settings },
  ];

  const facultyLinks = [
    { to: '/dashboard/faculty', label: 'Faculty Overview', icon: LayoutDashboard },
    { to: '/faculty/classes', label: 'My Sections', icon: Users },
    { to: '/faculty/tests', label: 'All Tests', icon: ClipboardCheck },
    { to: '/faculty/tests/new', label: 'Create Test', icon: ClipboardCheck },
    { to: '/faculty/results', label: 'Results & Analytics', icon: BarChart3 },
    { to: '/faculty/question-bank', label: 'Question Bank', icon: Code2 },
  ];

  const superAdminLinks = [
    { to: '/dashboard/super', label: 'Platform Telemetry', icon: LayoutDashboard },
    { to: '/super/subscriptions', label: 'Colleges & Licenses', icon: Settings },
  ];

  let links = studentLinks;
  if (role === 'INSTITUTION_ADMIN' || role === 'PLACEMENT_OFFICER') {
    links = adminLinks;
  } else if (role === 'FACULTY') {
    links = facultyLinks;
  } else if (role === 'SUPER_ADMIN') {
    links = superAdminLinks;
  }

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 top-14 z-50 w-60 flex-shrink-0 bg-[#0f0f10] border-r border-white/[0.08] flex flex-col justify-between p-4 min-h-[calc(100vh-3.5rem)] transform transition-transform duration-200 ease-out lg:static lg:translate-x-0 lg:z-auto ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="space-y-0.5 overflow-y-auto">
          <div className="px-3 pb-2 pt-1 text-xs font-medium text-[#85858b]">
            Workspace
          </div>
          {links.map((link) => {
            const Icon = link.icon;
            return (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/faculty/tests'}
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 h-9 px-3 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#232325] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                      : 'text-[#a1a1a6] hover:text-[#ededed] hover:bg-[#19191b]'
                  }`
                }
              >
                <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
                <span className="truncate">{link.label}</span>
              </NavLink>
            );
          })}
        </div>

        <div className="px-3 pt-4 border-t border-white/[0.08] flex items-center justify-between text-xs text-[#85858b]">
          <span className="font-mono">v1.0.0</span>
          <span className="inline-flex items-center gap-1.5 text-[#34d399]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#34d399]" />
            Online
          </span>
        </div>
      </aside>
    </>
  );
};
