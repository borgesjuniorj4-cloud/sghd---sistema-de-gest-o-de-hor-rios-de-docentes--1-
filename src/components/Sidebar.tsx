import React from 'react';
import {
  LayoutDashboard, Calendar, AlertTriangle, Users, Building2,
  GraduationCap, BookOpen, UserCheck, School, Clock,
  CalendarClock, GitPullRequest, FileBarChart,
  History, ShieldCheck, X
} from 'lucide-react';
import { AcademicPeriod, UserRole } from '../types';

export type NavTab =
  | 'dashboard'
  | 'schedules'
  | 'conflicts'
  | 'teachers'
  | 'departments'
  | 'courses'
  | 'subjects'
  | 'classes'
  | 'rooms'
  | 'periods'
  | 'availability'
  | 'change_requests'
  | 'notifications'
  | 'reports'
  | 'audit'
  | 'audit_logs'
  | 'admin_panel';

interface SidebarProps {
  currentTab: string;
  onSelectTab: (tab: any) => void;
  userRole: UserRole;
  conflictCount?: number;
  conflictsCount?: number;
  pendingRequestsCount?: number;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
  onResetData?: () => void;
  activePeriod?: AcademicPeriod;
}

interface MenuItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
  badge?: number;
  badgeColor?: string;
  category?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  userRole,
  conflictCount,
  conflictsCount,
  pendingRequestsCount = 0,
  isOpenMobile = false,
  onCloseMobile,
  activePeriod,
}) => {
  const effectiveConflictCount = conflictCount !== undefined ? conflictCount : (conflictsCount ?? 0);
  const allMenuItems: MenuItem[] = [
    {
      id: 'dashboard',
      label: userRole === 'docente' ? 'Meu Painel' : 'Página Inicial',
      icon: LayoutDashboard,
      roles: ['admin', 'gestor', 'diretor', 'coordenador', 'docente', 'estudante'],
    },
    {
      id: 'schedules',
      label: userRole === 'docente' ? 'Meu Horário' : userRole === 'estudante' ? 'Horário do Curso' : 'Gestão de Horários',
      icon: Calendar,
      roles: ['admin', 'gestor', 'diretor', 'coordenador', 'docente', 'estudante'],
    },
    {
      id: 'conflicts',
      label: 'Validação de Conflitos',
      icon: AlertTriangle,
      roles: ['admin', 'gestor', 'diretor', 'coordenador'],
      badge: effectiveConflictCount,
      badgeColor: effectiveConflictCount > 0 ? 'bg-[#ef4444] text-white' : undefined,
    },
    {
      id: 'availability',
      label: userRole === 'docente' ? 'Minha Disponibilidade' : 'Disponibilidade Docente',
      icon: CalendarClock,
      roles: ['admin', 'gestor', 'diretor', 'coordenador', 'docente'],
    },
    {
      id: 'change_requests',
      label: 'Solicitações de Alteração',
      icon: GitPullRequest,
      roles: ['admin', 'gestor', 'diretor', 'coordenador', 'docente'],
      badge: pendingRequestsCount,
      badgeColor: pendingRequestsCount > 0 ? 'bg-[#f6c105] text-[#111827]' : undefined,
    },
    {
      id: 'teachers',
      label: 'Docentes',
      icon: Users,
      roles: ['admin', 'gestor', 'diretor', 'coordenador'],
      category: 'Estrutura Académica',
    },
    {
      id: 'departments',
      label: 'Departamentos',
      icon: Building2,
      roles: ['admin', 'gestor', 'diretor', 'coordenador'],
    },
    {
      id: 'courses',
      label: 'Cursos',
      icon: GraduationCap,
      roles: ['admin', 'gestor', 'diretor', 'coordenador'],
    },
    {
      id: 'subjects',
      label: 'Disciplinas',
      icon: BookOpen,
      roles: ['admin', 'gestor', 'diretor', 'coordenador', 'docente', 'estudante'],
    },
    {
      id: 'classes',
      label: 'Turmas',
      icon: UserCheck,
      roles: ['admin', 'gestor', 'diretor', 'coordenador', 'docente'],
    },
    {
      id: 'rooms',
      label: 'Salas e Laboratórios',
      icon: School,
      roles: ['admin', 'gestor', 'diretor', 'coordenador', 'docente', 'estudante'],
    },
    {
      id: 'periods',
      label: 'Períodos Lectivos',
      icon: Clock,
      roles: ['admin', 'gestor', 'diretor', 'coordenador'],
    },
    {
      id: 'reports',
      label: 'Relatórios & Exportação',
      icon: FileBarChart,
      roles: ['admin', 'gestor', 'diretor', 'coordenador'],
      category: 'Relatórios & Auditoria',
    },
    {
      id: 'audit_logs',
      label: 'Auditoria de Ações',
      icon: History,
      roles: ['admin', 'gestor', 'diretor', 'coordenador'],
    },
    {
      id: 'admin_panel',
      label: 'Painel de Administração',
      icon: ShieldCheck,
      roles: ['admin'],
      category: 'Administração & Sistema',
    },
  ];

  const allowedItems = allMenuItems.filter(item => item.roles.includes(userRole));

  const content = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 text-[#374151] dark:text-slate-300 w-64 border border-[#e5e7eb] dark:border-slate-800 rounded-[5px] shadow-[0_1px_6px_rgba(0,0,0,0.05)] overflow-hidden">
      {/* Institutional Filter-Box Header (.filter-card style) */}
      <div className="px-4 py-3.5 border-b border-[#edf1f5] dark:border-slate-800 flex items-center justify-between bg-[#ffffff] dark:bg-slate-900">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-[4px] bg-[#f6c105] text-[#111827] flex items-center justify-center font-extrabold text-xs shrink-0">
            UL
          </div>
          <div className="min-w-0">
            <h2 className="text-[12.5px] font-bold text-[#111827] dark:text-white leading-tight truncate">
              Portal Académico
            </h2>
            <p className="text-[10.5px] text-[#6b7280] dark:text-slate-400 truncate">
              Menu SGHD · UniLicungo
            </p>
          </div>
        </div>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden min-h-[36px] min-w-[36px] rounded-[4px] text-[#6b7280] hover:text-[#111827] hover:bg-[#f2f4f7] dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Fechar menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Menu list (.filter-list / .filter-row pattern) */}
      <nav className="flex-1 overflow-y-auto divide-y divide-[#edf1f5] dark:divide-slate-800">
        {allowedItems.map((item, idx) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id || (item.id === 'audit_logs' && currentTab === 'audit');

          return (
            <React.Fragment key={item.id}>
              {item.category && idx > 0 && (
                <div className="pt-3.5 pb-1.5 px-4 text-[10.5px] font-bold tracking-wide text-[#086ea1] dark:text-[#59bfd8] bg-[#f8fafc] dark:bg-slate-950/50">
                  {item.category}
                </div>
              )}
              <button
                id={`sidebar-nav-${item.id}`}
                onClick={() => {
                  onSelectTab(item.id);
                  if (onCloseMobile) onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-4 py-2.5 text-[12.5px] transition-colors group min-h-[42px] cursor-pointer text-left ${
                  isActive
                    ? 'bg-[#eaf6fc] dark:bg-[#0d8fd1]/20 text-[#086ea1] dark:text-[#7dd3fc] font-bold'
                    : 'bg-white dark:bg-slate-900 text-[#374151] dark:text-slate-300 hover:bg-[#eaf6fc]/70 dark:hover:bg-slate-800 hover:text-[#086ea1] font-medium'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#0d8fd1] dark:text-[#59bfd8]' : 'text-[#6b7280] group-hover:text-[#0d8fd1]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </div>

                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`text-[11px] min-w-[24px] h-[22px] px-1.5 rounded-[4px] font-bold shrink-0 inline-flex items-center justify-center tabular-nums ${
                      item.badgeColor || 'bg-[#eef2f7] text-[#111827]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            </React.Fragment>
          );
        })}
      </nav>

      {/* Warm Institutional Stats Strip (--box: #fdf7df) */}
      <div className="px-4 py-3 border-t border-[#e5e7eb] dark:border-slate-800 bg-[#fdf7df] dark:bg-slate-800/70 text-[11px] text-[#1f2937] dark:text-slate-300">
        <div className="flex items-center justify-between">
          <span className="text-[#4b5563] dark:text-slate-400">Período Ativo:</span>
          <span className="font-bold text-[#086ea1] dark:text-[#7dd3fc]">
            {activePeriod
              ? `${activePeriod.academicYear} · ${activePeriod.semester}`
              : `${new Date().getFullYear()} · 1.º Semestre`}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 sticky top-[136px] h-[calc(100vh-10rem)] print:hidden">
        {content}
      </aside>

      {/* Mobile Drawer */}
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-50 lg:hidden print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navegação da Universidade Licungo"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity"
            onClick={() => onCloseMobile?.()}
          />
          <div className="fixed inset-y-0 left-0 max-w-xs w-full bg-white dark:bg-slate-900 shadow-2xl z-50">
            {content}
          </div>
        </div>
      )}
    </>
  );
};
