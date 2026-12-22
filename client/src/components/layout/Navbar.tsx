import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Badge } from '../common/Badge';
import { LogOut, Bell, GraduationCap, Building2, Menu, X } from 'lucide-react';

interface NavbarProps {
  mobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ mobileMenuOpen = false, onToggleMobileMenu }) => {
  const { user, institution, logout } = useAuth();
  const [showNotif, setShowNotif] = useState(false);

  const getRoleBadgeVariant = (role?: string) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return 'danger';
      case 'INSTITUTION_ADMIN':
        return 'brand';
      case 'PLACEMENT_OFFICER':
        return 'warning';
      case 'FACULTY':
        return 'success';
      default:
        return 'neutral';
    }
  };

  return (
    <header className="sticky top-0 z-40 flex items-center justify-between h-14 px-4 sm:px-6 bg-[#0f0f10] border-b border-white/[0.08]">
      {/* Left: Mobile Drawer Toggle + Institution Branding */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden p-2 -ml-1 rounded-lg text-[#a1a1a6] hover:text-[#ededed] hover:bg-[#232325] transition-colors"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" strokeWidth={1.5} />
            ) : (
              <Menu className="w-5 h-5" strokeWidth={1.5} />
            )}
          </button>
        )}
        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-[#232325] border border-white/[0.08] text-[#ededed] shrink-0">
          <GraduationCap className="w-4 h-4" strokeWidth={1.5} />
        </div>
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-[15px] font-medium text-[#ededed] tracking-tight truncate">
            Swadhyayi
          </span>
          {institution && (
            <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-[#85858b] pl-3 border-l border-white/[0.08] truncate max-w-xs">
              <Building2 className="w-3.5 h-3.5 text-[#85858b] shrink-0" strokeWidth={1.5} />
              <span className="truncate">{institution.name}</span>
            </span>
          )}
        </div>
      </div>

      {/* Right: User Profile & Actions */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {user && (
          <div className="hidden sm:block">
            <Badge variant={getRoleBadgeVariant(user.role)} size="sm">
              {user.role.replace('_', ' ')}
            </Badge>
          </div>
        )}

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowNotif((prev) => !prev)}
            aria-label="Notifications"
            title="Notifications"
            className="relative p-2 rounded-lg text-[#85858b] hover:text-[#ededed] hover:bg-[#232325] transition-colors"
          >
            <Bell className="w-4 h-4" strokeWidth={1.5} />
          </button>
          {showNotif && (
            <div className="absolute right-0 mt-2 w-64 rounded-xl bg-[#19191b] border border-white/[0.1] shadow-xl p-3 z-50">
              <p className="text-xs font-medium text-[#ededed]">Notifications</p>
              <p className="text-xs text-[#85858b] mt-1.5">You are all caught up — no new alerts right now.</p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3 pl-2 sm:pl-3 border-l border-white/[0.08]">
          <div className="text-right hidden sm:block">
            <p className="text-sm font-medium text-[#ededed] leading-none">
              {user?.firstName} {user?.lastName}
            </p>
            <p className="text-xs text-[#85858b] mt-1 leading-none">{user?.email}</p>
          </div>

          <button
            type="button"
            onClick={() => logout()}
            aria-label="Log Out"
            title="Log Out"
            className="p-2 rounded-lg text-[#85858b] hover:text-[#e5484d] hover:bg-[#e5484d]/10 transition-colors"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </header>
  );
};
