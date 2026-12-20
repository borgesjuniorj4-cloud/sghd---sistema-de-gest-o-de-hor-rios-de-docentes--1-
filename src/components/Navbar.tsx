import React, { useState } from 'react';
import {
  Bell, Shield, AlertTriangle, RotateCcw, ChevronDown,
  Lock, Clock, LogOut, Mail, Menu, X, Calendar,
  LayoutDashboard, Users, School, FileBarChart, BookOpen
} from 'lucide-react';
import { User, NotificationItem, ScheduleConflict, UserRole, AcademicPeriod } from '../types';
import { INITIAL_USERS } from '../data/initialData';
import { ThemeToggle } from './ThemeToggle';

interface NavbarProps {
  currentUser: User;
  currentTab?: string;
  users?: User[];
  onSelectUser?: (user: User) => void;
  onSwitchRole?: (role: UserRole) => void;
  notifications?: NotificationItem[];
  onMarkNotificationRead?: (id: string) => void;
  onMarkNotificationAsRead?: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onClearNotifications?: () => void;
  conflicts?: ScheduleConflict[];
  activeConflictsCount?: number;
  onNavigateToConflicts?: () => void;
  onNavigate?: (tab: string) => void;
  onResetData?: () => void;
  pendingRequestsCount?: number;
  onLockSession?: () => void;
  onLogout?: () => void;
  onOpenSimulatedEmails?: () => void;
  simulatedEmailsCount?: number;
  isMobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
  activePeriod?: AcademicPeriod;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  currentTab = 'dashboard',
  notifications = [],
  onMarkNotificationRead,
  onMarkNotificationAsRead,
  onMarkAllNotificationsRead,
  onClearNotifications,
  conflicts = [],
  activeConflictsCount,
  onNavigateToConflicts,
  onNavigate,
  onResetData,
  onLockSession,
  onLogout,
  onOpenSimulatedEmails,
  simulatedEmailsCount = 0,
  isMobileMenuOpen = false,
  onToggleMobileMenu,
  activePeriod,
}) => {
  const [showRoleMenu, setShowRoleMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const safeNotifications = Array.isArray(notifications) ? notifications : [];
  const safeConflicts = Array.isArray(conflicts) ? conflicts : [];

  const unreadCount = safeNotifications.filter(n => !n.read).length;
  const totalConflictsCount = activeConflictsCount !== undefined ? activeConflictsCount : safeConflicts.length;

  const handleNavigateConflicts = () => {
    if (onNavigateToConflicts) {
      onNavigateToConflicts();
    } else if (onNavigate) {
      onNavigate('conflicts');
    }
  };

  const handleMarkRead = (id: string) => {
    if (onMarkNotificationRead) onMarkNotificationRead(id);
    else if (onMarkNotificationAsRead) onMarkNotificationAsRead(id);
  };

  const handleClearAll = () => {
    if (onMarkAllNotificationsRead) onMarkAllNotificationsRead();
    else if (onClearNotifications) onClearNotifications();
  };

  const role = currentUser?.role || 'docente';

  // Primary navigation links for the signature UniLicungo Blue Bar (.nav-bar)
  const topNavLinks = [
    {
      id: 'dashboard',
      label: role === 'docente' ? 'Meu Painel' : 'Página Inicial',
      icon: LayoutDashboard,
      visible: true,
    },
    {
      id: 'schedules',
      label: role === 'docente' ? 'Meu Horário' : role === 'estudante' ? 'Horário do Curso' : 'Horários',
      icon: Calendar,
      visible: true,
    },
    {
      id: 'teachers',
      label: 'Docentes',
      icon: Users,
      visible: ['admin', 'gestor', 'diretor', 'coordenador'].includes(role),
    },
    {
      id: 'subjects',
      label: 'Disciplinas',
      icon: BookOpen,
      visible: role === 'estudante',
    },
    {
      id: 'rooms',
      label: 'Salas',
      icon: School,
      visible: true,
    },
    {
      id: 'reports',
      label: 'Relatórios',
      icon: FileBarChart,
      visible: ['admin', 'gestor', 'diretor', 'coordenador'].includes(role),
    },
  ].filter(link => link.visible);

  const getRoleLabel = (r: string) => {
    switch (r) {
      case 'admin': return 'Administrador';
      case 'gestor': return 'Gestor Geral';
      case 'diretor': return 'Diretor Dep.';
      case 'coordenador': return 'Coordenador';
      case 'docente': return 'Docente';
      case 'estudante': return 'Estudante';
      default: return r.toUpperCase();
    }
  };

  return (
    <div className="sticky top-0 z-30 print:hidden">
      {/* TIER 1: White Institutional Top Header (.top-header) */}
      <header className="bg-white dark:bg-slate-900 border-b border-[#e5e7eb] dark:border-slate-800 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between min-h-[68px] py-2 gap-4">
            {/* Brand Zone: UniLicungo Emblem + Title */}
            <div className="flex items-center gap-3 min-w-0">
              {onToggleMobileMenu && (
                <button
                  id="btn-navbar-mobile-menu"
                  type="button"
                  onClick={onToggleMobileMenu}
                  className="lg:hidden min-h-[40px] min-w-[40px] -ml-1 rounded-[4px] text-[#111827] dark:text-slate-200 hover:bg-[#f2f4f7] dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label={isMobileMenuOpen ? 'Fechar menu de navegação' : 'Abrir menu de consultas e opções'}
                  aria-expanded={isMobileMenuOpen}
                >
                  {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigate?.('dashboard')}
                className="flex items-center gap-3 text-left cursor-pointer group min-w-0"
              >
                <img
                  src="/ul-logo.png"
                  alt="Universidade Licungo"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 sm:w-11 sm:h-11 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-[15px] sm:text-[16px] font-bold text-[#111827] dark:text-white leading-tight whitespace-nowrap truncate group-hover:text-[#086ea1] dark:group-hover:text-[#59bfd8] transition-colors">
                    Universidade Licungo
                  </div>
                  <div className="text-[11.5px] text-[#4b5563] dark:text-slate-400 leading-tight truncate">
                    Sistema de Gestão de Horários Académicos
                  </div>
                </div>
              </button>
            </div>

            {/* Right Utility & User Box (.top-author-box) */}
            <div className="flex items-center gap-2 shrink-0">

              {/* Live Conflicts Warning */}
              {totalConflictsCount > 0 && (
                <button
                  id="btn-navbar-conflicts"
                  onClick={handleNavigateConflicts}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 border border-rose-200 dark:border-rose-900 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  title={`${totalConflictsCount} conflitos detetados`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span className="hidden sm:inline tabular-nums">
                    {totalConflictsCount} {totalConflictsCount === 1 ? 'Conflito' : 'Conflitos'}
                  </span>
                  <span className="sm:hidden font-bold tabular-nums">{totalConflictsCount}</span>
                </button>
              )}

              {/* Notifications Popover */}
              <div className="relative">
                <button
                  id="btn-navbar-notifications"
                  onClick={() => {
                    setShowNotifications(!showNotifications);
                    setShowRoleMenu(false);
                  }}
                  className="relative p-2 text-[#4b5563] dark:text-slate-300 hover:text-[#086ea1] dark:hover:text-white hover:bg-[#eaf6fc] dark:hover:bg-slate-800 rounded-[4px] transition-colors cursor-pointer"
                  title="Notificações Internas"
                >
                  <Bell className="w-[18px] h-[18px]" />
                  {unreadCount > 0 && (
                    <span className="absolute top-0.5 right-0.5 px-1 min-w-4 h-4 rounded-full bg-[#ef4444] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {showNotifications && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 rounded-[5px] shadow-xl border border-[#e5e7eb] dark:border-slate-800 p-4 z-50">
                    <div className="flex items-center justify-between pb-3 border-b border-[#edf1f5] dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#111827] dark:text-white text-sm">Notificações</span>
                        {unreadCount > 0 && (
                          <span className="text-xs text-[#086ea1] dark:text-[#7dd3fc] font-semibold tabular-nums">
                            · {unreadCount} novas
                          </span>
                        )}
                      </div>
                      {unreadCount > 0 && (
                        <button
                          onClick={handleClearAll}
                          className="text-xs text-[#0d8fd1] hover:underline font-semibold cursor-pointer"
                        >
                          Marcar todas como lidas
                        </button>
                      )}
                    </div>

                    <div className="max-h-72 overflow-y-auto divide-y divide-[#edf1f5] dark:divide-slate-800 mt-2">
                      {safeNotifications.length === 0 ? (
                        <p className="text-xs text-[#6b7280] dark:text-slate-400 py-6 text-center">Nenhuma notificação</p>
                      ) : (
                        safeNotifications.map(notif => (
                          <div
                            key={notif.id}
                            onClick={() => handleMarkRead(notif.id)}
                            className={`p-3 rounded-[4px] hover:bg-[#eaf6fc] dark:hover:bg-slate-800/80 cursor-pointer transition-colors text-left ${!notif.read ? 'bg-[#eaf6fc]/60 dark:bg-[#0d8fd1]/10' : ''}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-semibold text-[#111827] dark:text-slate-200">{notif.title}</span>
                            </div>
                            <p className="text-xs text-[#4b5563] dark:text-slate-400 mt-1 leading-relaxed">{notif.message}</p>
                            <span className="text-[10px] text-[#6b7280] dark:text-slate-500 mt-1.5 block tabular-nums">
                              {new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Simulated Institutional Emails */}
              {onOpenSimulatedEmails && (
                <button
                  id="btn-navbar-emails"
                  onClick={onOpenSimulatedEmails}
                  className="relative p-2 text-[#4b5563] dark:text-slate-300 hover:text-[#086ea1] dark:hover:text-white hover:bg-[#eaf6fc] dark:hover:bg-slate-800 rounded-[4px] transition-colors cursor-pointer"
                  title="E-mails aos Docentes (Serviço da Universidade Licungo)"
                >
                  <Mail className="w-[18px] h-[18px]" />
                  {simulatedEmailsCount > 0 && (
                    <span className="absolute top-0.5 right-0.5 px-1 min-w-4 h-4 rounded-full bg-[#0d8fd1] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {simulatedEmailsCount > 99 ? '99+' : simulatedEmailsCount}
                    </span>
                  )}
                </button>
              )}

              <ThemeToggle />

              {onLockSession && (
                <button
                  id="btn-navbar-lock-screen"
                  onClick={onLockSession}
                  className="p-2 text-[#4b5563] dark:text-slate-400 hover:text-[#086ea1] dark:hover:text-[#59bfd8] hover:bg-[#eaf6fc] dark:hover:bg-slate-800 rounded-[4px] transition-colors hidden sm:flex items-center cursor-pointer"
                  title="Bloquear Sessão (Inatividade automática: 30 minutos)"
                >
                  <Lock className="w-4 h-4" />
                </button>
              )}

              {onResetData && (
                <button
                  id="btn-navbar-reset"
                  onClick={onResetData}
                  className="p-2 text-[#4b5563] dark:text-slate-400 hover:text-[#111827] dark:hover:text-slate-200 hover:bg-[#f2f4f7] dark:hover:bg-slate-800 rounded-[4px] transition-colors hidden md:flex items-center cursor-pointer"
                  title="Restaurar Dados de Exemplo"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}

              {/* Signature .top-author-box with Gold Avatar (#f6c105) */}
              <div className="relative">
                <button
                  id="btn-navbar-user-switcher"
                  onClick={() => {
                    setShowRoleMenu(!showRoleMenu);
                    setShowNotifications(false);
                  }}
                  className="flex items-center gap-2 bg-white dark:bg-slate-800 border border-[#e5e7eb] dark:border-slate-700 hover:border-[#0d8fd1] rounded-[5px] p-1 pr-2.5 transition-colors text-left cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-full bg-[#f6c105] text-[#111827] flex items-center justify-center font-extrabold text-xs uppercase shrink-0">
                    {currentUser?.name?.charAt(0) || 'U'}
                  </div>
                  <div className="hidden sm:block max-w-[170px]">
                    <div className="text-[12px] font-bold text-[#111827] dark:text-slate-100 leading-tight truncate">
                      {currentUser?.name || 'Utilizador'}
                    </div>
                    <div className="text-[10.5px] text-[#6b7280] dark:text-slate-400 leading-tight truncate">
                      {getRoleLabel(role)}
                      {currentUser?.departmentId ? ` · ${currentUser.departmentId.replace('dep-', '').toUpperCase()}` : ''}
                    </div>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                </button>

                {showRoleMenu && (
                  <div className="absolute right-0 mt-2 w-72 bg-white dark:bg-slate-900 rounded-[5px] shadow-xl border border-[#e5e7eb] dark:border-slate-800 p-3 z-50">
                    <div className="flex items-start gap-3 pb-3 border-b border-[#edf1f5] dark:border-slate-800">
                      <div className="w-10 h-10 rounded-full bg-[#f6c105] text-[#111827] flex items-center justify-center font-extrabold text-sm uppercase shrink-0">
                        {currentUser?.name?.charAt(0) || 'U'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-xs text-[#111827] dark:text-slate-100 truncate">
                          {currentUser?.name || 'Utilizador'}
                        </div>
                        {currentUser?.email && (
                          <div className="text-[11px] text-[#6b7280] dark:text-slate-400 truncate mt-0.5">
                            {currentUser.email}
                          </div>
                        )}
                        <div className="text-[11px] text-[#086ea1] dark:text-[#7dd3fc] font-semibold mt-1">
                          {currentUser?.roleTitle || getRoleLabel(role)}
                        </div>
                      </div>
                    </div>

                    <div className="py-2 px-1 text-[11px] text-[#6b7280] dark:text-slate-400 leading-snug">
                      Sessão individual validada no sistema da Universidade Licungo.
                    </div>

                    <div className="pt-2 border-t border-[#edf1f5] dark:border-slate-800 space-y-1">
                      {(currentUser.role === 'admin' || currentUser.role === 'gestor') && onNavigate && (
                        <button
                          id="btn-navbar-menu-admin-panel"
                          type="button"
                          onClick={() => {
                            setShowRoleMenu(false);
                            onNavigate('admin_panel');
                          }}
                          className="w-full text-left px-3 py-2 rounded-[4px] text-xs font-semibold text-[#086ea1] dark:text-[#7dd3fc] hover:bg-[#eaf6fc] dark:hover:bg-slate-800 flex items-center justify-between transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Shield className="w-3.5 h-3.5" />
                            Painel de Administração
                          </span>
                        </button>
                      )}

                      {onLockSession && (
                        <button
                          id="btn-navbar-menu-lock"
                          type="button"
                          onClick={() => {
                            setShowRoleMenu(false);
                            onLockSession();
                          }}
                          className="w-full text-left px-3 py-2 rounded-[4px] text-xs font-semibold text-[#1f2937] dark:text-slate-200 hover:bg-[#eaf6fc] dark:hover:bg-slate-800 flex items-center justify-between transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Lock className="w-3.5 h-3.5 text-[#0d8fd1]" />
                            Bloquear Ecrã
                          </span>
                          <span className="text-[10px] text-[#6b7280]">30m</span>
                        </button>
                      )}

                      {onLogout && (
                        <button
                          id="btn-navbar-menu-logout"
                          type="button"
                          onClick={() => {
                            setShowRoleMenu(false);
                            onLogout();
                          }}
                          className="w-full text-left px-3 py-2 rounded-[4px] text-xs font-semibold text-[#ef4444] hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-between transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <LogOut className="w-3.5 h-3.5" />
                            Terminar Sessão
                          </span>
                        </button>
                      )}

                      <div className="px-2 pt-1 text-[10px] text-[#6b7280] dark:text-slate-500 flex items-center gap-1.5">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>Bloqueio automático após 30m inativo</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Signature Gold / Logout CTA button in top-header */}
              {onLogout && (
                <button
                  id="btn-navbar-quick-logout"
                  onClick={onLogout}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] bg-[#f6c105] hover:bg-[#e5b400] text-[#111827] font-bold text-[12px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Terminar Sessão / Sair"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{role === 'estudante' ? 'Alterar Curso' : 'Sair'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* TIER 2: Signature UniLicungo Blue Navigation Bar (.nav-bar) */}
      <nav
        aria-label="Navegação principal"
        className="hidden md:block bg-[#0d8fd1] dark:bg-[#086ea1] text-white shadow-[0_2px_4px_rgba(0,0,0,0.08)]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-12 flex items-center justify-between gap-6">
          <ul className="flex items-center gap-1 list-none m-0 p-0">
            {topNavLinks.map(link => {
              const Icon = link.icon;
              const isActive = currentTab === link.id;
              return (
                <li key={link.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate?.(link.id)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-[4px] text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'text-white/95 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{link.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center gap-3 shrink-0 text-[12px] text-[#eaf6fc] whitespace-nowrap">
            <span>
              {activePeriod
                ? `${activePeriod.academicYear} · ${activePeriod.semester} (${activePeriod.weeksCount ?? (activePeriod.semester.includes('2') ? 15 : 16)} Semanas)`
                : `${new Date().getFullYear()} · 1.º Semestre (16 Semanas)`}
            </span>
          </div>
        </div>
      </nav>
    </div>
  );
};
