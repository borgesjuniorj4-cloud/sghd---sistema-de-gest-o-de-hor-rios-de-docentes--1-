import React from 'react';
import { LayoutDashboard, Calendar, Users, School, Menu } from 'lucide-react';
import { NavTab } from './Sidebar';
import { UserRole } from '../types';

interface MobileBottomNavProps {
  currentTab: string;
  onSelectTab: (tab: NavTab) => void;
  onOpenMobileMenu: () => void;
  userRole: UserRole;
  conflictsCount?: number;
  pendingRequestsCount?: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentTab,
  onSelectTab,
  onOpenMobileMenu,
  conflictsCount = 0,
  pendingRequestsCount = 0,
}) => {
  const isTabActive = (tab: string) => currentTab === tab;

  return (
    <nav
      id="mobile-bottom-navigation"
      aria-label="Navegação móvel inferior"
      className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-[#e5e7eb] dark:border-slate-800 shadow-lg safe-bottom transition-colors print:hidden"
    >
      <div className="grid grid-cols-5 h-16 max-w-lg mx-auto px-1">
        <button
          id="btn-mobile-nav-dashboard"
          onClick={() => onSelectTab('dashboard')}
          className={`flex flex-col items-center justify-center min-h-[44px] py-1 px-1 transition-colors relative cursor-pointer ${
            isTabActive('dashboard')
              ? 'text-[#086ea1] dark:text-[#59bfd8] font-bold bg-[#eaf6fc]/60 dark:bg-[#0d8fd1]/15'
              : 'text-[#6b7280] dark:text-slate-400 hover:text-[#111827] dark:hover:text-slate-200'
          }`}
        >
          <LayoutDashboard className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] truncate max-w-full leading-tight">Início</span>
        </button>

        <button
          id="btn-mobile-nav-schedules"
          onClick={() => onSelectTab('schedules')}
          className={`flex flex-col items-center justify-center min-h-[44px] py-1 px-1 transition-colors relative cursor-pointer ${
            isTabActive('schedules')
              ? 'text-[#086ea1] dark:text-[#59bfd8] font-bold bg-[#eaf6fc]/60 dark:bg-[#0d8fd1]/15'
              : 'text-[#6b7280] dark:text-slate-400 hover:text-[#111827] dark:hover:text-slate-200'
          }`}
        >
          <Calendar className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] truncate max-w-full leading-tight">Horários</span>
        </button>

        <button
          id="btn-mobile-nav-teachers"
          onClick={() => onSelectTab('teachers')}
          className={`flex flex-col items-center justify-center min-h-[44px] py-1 px-1 transition-colors relative cursor-pointer ${
            isTabActive('teachers')
              ? 'text-[#086ea1] dark:text-[#59bfd8] font-bold bg-[#eaf6fc]/60 dark:bg-[#0d8fd1]/15'
              : 'text-[#6b7280] dark:text-slate-400 hover:text-[#111827] dark:hover:text-slate-200'
          }`}
        >
          <Users className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] truncate max-w-full leading-tight">Docentes</span>
        </button>

        <button
          id="btn-mobile-nav-rooms"
          onClick={() => onSelectTab('rooms')}
          className={`flex flex-col items-center justify-center min-h-[44px] py-1 px-1 transition-colors relative cursor-pointer ${
            isTabActive('rooms')
              ? 'text-[#086ea1] dark:text-[#59bfd8] font-bold bg-[#eaf6fc]/60 dark:bg-[#0d8fd1]/15'
              : 'text-[#6b7280] dark:text-slate-400 hover:text-[#111827] dark:hover:text-slate-200'
          }`}
        >
          <School className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] truncate max-w-full leading-tight">Salas</span>
        </button>

        <button
          id="btn-mobile-nav-menu"
          onClick={onOpenMobileMenu}
          className={`flex flex-col items-center justify-center min-h-[44px] py-1 px-1 transition-colors relative cursor-pointer ${
            !['dashboard', 'schedules', 'teachers', 'rooms'].includes(currentTab)
              ? 'text-[#086ea1] dark:text-[#59bfd8] font-bold bg-[#eaf6fc]/60 dark:bg-[#0d8fd1]/15'
              : 'text-[#6b7280] dark:text-slate-400 hover:text-[#111827] dark:hover:text-slate-200'
          }`}
        >
          <div className="relative">
            <Menu className="w-5 h-5 mb-0.5" />
            {(conflictsCount > 0 || pendingRequestsCount > 0) && (
              <span className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-[#ef4444]" />
            )}
          </div>
          <span className="text-[10px] truncate max-w-full leading-tight">Mais</span>
        </button>
      </div>
    </nav>
  );
};
