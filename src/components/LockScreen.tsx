import React, { useState, useEffect } from 'react';
import {
  Lock, Unlock, Clock, Eye, EyeOff, LogOut, AlertTriangle
} from 'lucide-react';
import { User } from '../types';
import { ThemeToggle } from './ThemeToggle';
import { hasSqlAuthToken, loginWithSql } from '../services/sqlApiService';
import {
  checkClientAuthRateLimit,
  recordClientAuthFailure,
  resetClientAuthRateLimit,
} from '../services/authRateLimitService';

interface LockScreenProps {
  currentUser: User;
  users: User[];
  onUnlock: () => void;
  onSwitchUser: (user: User) => void;
  onLogout?: () => void;
  idleDurationMinutes?: number;
}

export const LockScreen: React.FC<LockScreenProps> = ({
  currentUser,
  onUnlock,
  onLogout,
  idleDurationMinutes = 30,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
      setLockoutSeconds(prev => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const acctId = currentUser.username || currentUser.email || currentUser.id;

  useEffect(() => {
    if (!hasSqlAuthToken()) {
      const check = checkClientAuthRateLimit(acctId);
      if (!check.allowed) {
        setLockoutSeconds(check.retryAfterSeconds);
      }
    }
  }, [acctId]);

  const formatLockout = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleUnlockSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage(null);

    if (lockoutSeconds > 0) {
      setErrorMessage(`Demasiadas tentativas falhadas. Aguarde ${formatLockout(lockoutSeconds)} antes de tentar novamente.`);
      return;
    }

    if (!password.trim()) {
      setErrorMessage('Por favor, introduza a palavra-passe para desbloquear a sessão.');
      return;
    }

    if (hasSqlAuthToken()) {
      setIsUnlocking(true);
      try {
        await loginWithSql(acctId, password.trim());
        setLockoutSeconds(0);
        onUnlock();
      } catch (err: any) {
        if (typeof err?.retryAfterSeconds === 'number' && err.retryAfterSeconds > 0) {
          setLockoutSeconds(err.retryAfterSeconds);
        }
        setErrorMessage(err?.message || 'Palavra-passe incorreta! Verifique as credenciais da conta.');
      } finally {
        setIsUnlocking(false);
      }
      return;
    }

    const clientCheck = checkClientAuthRateLimit(acctId);
    if (!clientCheck.allowed) {
      setLockoutSeconds(clientCheck.retryAfterSeconds);
      setErrorMessage(clientCheck.message || 'Acesso temporariamente bloqueado.');
      return;
    }

    const expectedPassword = currentUser.password || 'admin123';
    if (password !== expectedPassword) {
      const fail = recordClientAuthFailure(acctId);
      if (fail.locked) {
        setLockoutSeconds(fail.retryAfterSeconds);
        setErrorMessage(
          `Sessão temporariamente bloqueada após várias tentativas incorretas. Aguarde ${Math.ceil(fail.retryAfterSeconds / 60)} minuto(s).`
        );
      } else {
        const suffix = fail.remainingAttempts <= 2
          ? ` (${fail.remainingAttempts} tentativa(s) restante(s))`
          : '';
        setErrorMessage(`Palavra-passe incorreta! Verifique as credenciais da conta.${suffix}`);
      }
      return;
    }

    resetClientAuthRateLimit(acctId);
    setLockoutSeconds(0);
    setIsUnlocking(true);
    setTimeout(() => {
      onUnlock();
      setIsUnlocking(false);
    }, 250);
  };

  const timeString = currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const dateString = currentTime.toLocaleDateString('pt-PT', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div
      id="screen-lock-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#e5f3f9]/95 dark:bg-[#0b1922]/95 backdrop-blur-sm overflow-y-auto"
    >
      <div className="fixed top-4 right-4 bg-white/90 dark:bg-slate-900/90 border border-[#d9e4ec] dark:border-slate-700 rounded-[4px] p-1 shadow-xs">
        <ThemeToggle />
      </div>

      <div className="relative w-full max-w-[390px] my-8">
        <div
          aria-hidden="true"
          className="hidden sm:block absolute inset-0 bg-white dark:bg-slate-800 shadow-[0_8px_22px_rgba(0,0,0,0.14)] -translate-x-2 translate-y-3.5 opacity-45 rounded-[3px]"
        />
        <div
          aria-hidden="true"
          className="hidden sm:block absolute inset-0 bg-white dark:bg-slate-800 shadow-[0_8px_22px_rgba(0,0,0,0.14)] translate-x-2 translate-y-5.5 opacity-35 rounded-[3px]"
        />

        <div className="relative bg-white dark:bg-slate-900 border border-[#e5e7eb] dark:border-slate-800 rounded-[4px] shadow-[0_8px_24px_rgba(0,0,0,0.10)] p-6 text-center">
          <div className="flex justify-center mb-2">
            <img
              src="/ul-logo.png"
              alt="Universidade Licungo"
              referrerPolicy="no-referrer"
              className="w-[100px] h-auto object-contain"
            />
          </div>

          <div className="text-2xl font-extrabold text-[#111827] dark:text-white tracking-tight font-mono tabular-nums">
            {timeString}
          </div>
          <div className="text-[11.5px] text-[#6b7280] dark:text-slate-400 capitalize mb-3">
            {dateString}
          </div>

          <div className="bg-[#e8f0fe] dark:bg-[#0d8fd1]/15 border border-[#cfe1ff] dark:border-[#0d8fd1]/35 text-[#1a73e8] dark:text-[#7dd3fc] text-[12px] px-3 py-2 mb-3 rounded-[3px] flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold">
              <Lock className="w-3.5 h-3.5" />
              Sessão Bloqueada
            </span>
            <span className="flex items-center gap-1 text-[11px]">
              <Clock className="w-3 h-3" />
              {idleDurationMinutes}m inativo
            </span>
          </div>

          <div className="bg-[#f2f4f7] dark:bg-slate-800/70 border border-[#e5e7eb] dark:border-slate-700 rounded-[4px] p-3 mb-3.5 flex items-center gap-3 text-left">
            <div className="w-10 h-10 rounded-full bg-[#f6c105] text-[#111827] flex items-center justify-center font-extrabold text-sm uppercase shrink-0">
              {currentUser?.name?.charAt(0) || 'U'}
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-bold text-[#111827] dark:text-white text-[13px] truncate">
                {currentUser?.name || 'Utilizador'}
              </h3>
              <p className="text-[11px] text-[#6b7280] dark:text-slate-400 truncate">
                {currentUser?.roleTitle || currentUser?.email}
              </p>
            </div>
          </div>

          {errorMessage && (
            <div
              id="lock-error-alert"
              className="bg-[#fff3cd] dark:bg-amber-950/60 border border-[#ffecb5] dark:border-amber-800 text-[#664d03] dark:text-amber-200 text-[12px] px-3 py-2 mb-3 rounded-[3px] text-left flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#997404]" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleUnlockSubmit} className="text-left space-y-3">
            <div>
              <label
                htmlFor="lock-screen-password"
                className="block text-[11.5px] font-semibold text-[#4b5563] dark:text-slate-300 mb-1"
              >
                Palavra-passe da Conta
              </label>
              <div className="relative">
                <input
                  id="lock-screen-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Introduza a sua senha"
                  autoFocus
                  className="w-full h-[36px] border border-[#c9c9c9] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#333333] dark:text-white pl-2.5 pr-9 text-[13.5px] rounded-[3px] outline-hidden focus:border-[#0d8fd1] focus:ring-2 focus:ring-[#0d8fd1]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#777777] hover:text-[#333333] dark:hover:text-white cursor-pointer"
                  title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                id="btn-lockscreen-unlock"
                type="submit"
                disabled={isUnlocking || lockoutSeconds > 0}
                className="bg-[#0d8fd1] hover:bg-[#086ea1] text-white font-bold text-[13px] px-4 py-2 rounded-[3px] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>
                  {lockoutSeconds > 0
                    ? `Bloqueado (${formatLockout(lockoutSeconds)})`
                    : isUnlocking
                      ? 'A validar...'
                      : 'Desbloquear'}
                </span>
              </button>

              {onLogout && (
                <button
                  id="btn-lockscreen-logout"
                  type="button"
                  onClick={onLogout}
                  className="text-[12px] text-[#0d8fd1] hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sair da Conta</span>
                </button>
              )}
            </div>
          </form>

          <div className="border-t border-[#eeeeee] dark:border-slate-800 mt-4 pt-2.5 text-[11.5px] text-[#777777] dark:text-slate-400">
            © {new Date().getFullYear()} - DTIC · Universidade Licungo
          </div>
        </div>
      </div>
    </div>
  );
};
