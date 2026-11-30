import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { 
  Mail, Lock, Shield, Activity, ChevronRight, AlertCircle, 
  Loader2, KeyRound, CheckCircle2, ArrowLeft, Eye, EyeOff 
} from 'lucide-react';

interface LoginProps {
  forceResetMode?: boolean;
}

const Login = ({ forceResetMode = false }: LoginProps) => {
  const { setIsPasswordRecovery } = useAuth();
  const [mode, setMode] = useState<'login' | 'forgot' | 'reset'>(forceResetMode ? 'reset' : 'login');
  
  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Status states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (forceResetMode) {
      setMode('reset');
    }
  }, [forceResetMode]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMessage(null);

    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });

    if (signInError) {
      setError(signInError.message === 'Invalid login credentials' 
        ? 'Credenciales inválidas. Por favor verifica tu correo y contraseña.' 
        : signInError.message);
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/`
      });

      if (resetError) {
        throw resetError;
      }

      setSuccessMessage(
        '¡Enlace de recuperación enviado! Revisa tu bandeja de entrada (y la carpeta de spam o correo no deseado) para restablecer tu contraseña.'
      );
    } catch (err: any) {
      setError(err.message || 'No fue posible enviar el correo de recuperación. Intenta nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMessage(null);

    if (newPassword.length < 6) {
      setError('La nueva contraseña debe tener al menos 6 caracteres.');
      setLoading(false);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Las contraseñas no coinciden. Por favor verifícalas.');
      setLoading(false);
      return;
    }

    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (updateError) {
        throw updateError;
      }

      setSuccessMessage('¡Contraseña restablecida exitosamente! Redirigiendo al sistema...');
      
      // Clean recovery state and hash
      window.history.replaceState(null, '', window.location.pathname);
      setTimeout(() => {
        setIsPasswordRecovery(false);
        setMode('login');
      }, 1500);
    } catch (err: any) {
      setError(err.message || 'Error al restablecer la contraseña. Solicita un nuevo enlace.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#030712] relative overflow-hidden font-sans">
      {/* Background elements */}
      <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-orange-500/10 via-transparent to-transparent opacity-50 blur-[120px]"></div>
      <div className="absolute -bottom-24 -right-24 w-[500px] h-[500px] bg-indigo-500/5 rounded-full blur-[100px]"></div>
      
      {/* Login Card */}
      <div className="relative w-full max-w-md bg-white/5 backdrop-blur-2xl border border-white/10 rounded-[2.5rem] p-4 md:p-6 lg:p-10 shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden">
        {/* Glow behind logo */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-48 bg-orange-400/20 blur-[80px] -z-10 rounded-full"></div>
        
        <header className="text-center mb-8">
          <div className="inline-flex p-4 bg-gradient-to-br from-orange-500/20 to-amber-500/5 rounded-3xl border border-orange-500/20 shadow-[0_0_20px_rgba(245,158,11,0.2)] mb-4">
            {mode === 'login' ? (
              <Activity className="text-orange-400 w-10 h-10" />
            ) : mode === 'forgot' ? (
              <KeyRound className="text-amber-400 w-10 h-10" />
            ) : (
              <Shield className="text-emerald-400 w-10 h-10" />
            )}
          </div>
          <h2 className="text-2xl md:text-3xl lg:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 to-amber-500 drop-shadow-[0_0_10px_rgba(253,224,71,0.2)] tracking-tight">
            BioMed HUSJ
          </h2>
          <p className="text-sm text-white/50 mt-2 font-light tracking-wide">
            {mode === 'login' && '"Estandarización y Precisión Biomédica"'}
            {mode === 'forgot' && 'Recuperación de Contraseña'}
            {mode === 'reset' && 'Crear Nueva Contraseña'}
          </p>
        </header>

        {error && (
          <div className="mb-6 bg-rose-500/10 border border-rose-500/20 text-rose-300 px-4 py-3 rounded-2xl flex items-center gap-3 text-sm animate-in fade-in slide-in-from-top-4 duration-300">
            <AlertCircle size={18} className="shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="mb-6 bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 px-4 py-3 rounded-2xl flex items-center gap-3 text-sm animate-in fade-in slide-in-from-top-4 duration-300">
            <CheckCircle2 size={18} className="shrink-0 text-emerald-400" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* 1. MODO INICIO DE SESIÓN */}
        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-6">
            <div className="space-y-2">
              <label className="text-[11px] uppercase tracking-widest text-white/50 font-semibold ml-1">
                Email Institucional
              </label>
              <div className="relative group">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30 group-focus-within:text-orange-400 transition-colors" size={18} />
                <input 
                  type="email" 
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-black/20 border border-white/10 rounded-2xl py-4 pl-12 pr-4 text-white placeholder:text-white/20 focus:outline-none focus:border-orange-400/50 focus:ring-1 focus:ring-orange-400/50 transition-all font-light"
                  placeholder="ejemplo@husj.com"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between ml-1">
                <label className="text-[11px] uppercase tracking-widest text-white/50 font-semibold">
                  Contraseña
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError(null);
                    setSuccessMessage(null);
                  }}
                  className="text-[11px] text-amber-400/90 hover:text-amber-300 transition-colors font-medium hover:underline"
                >
                  ¿Olvidó su contraseña?
                </button>
              </div>
              <div className="relative group">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30 group-focus-within:text-orange-400 transition-colors" size={18} />
                <input 
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-black/20 border border-white/10 rounded-2xl py-4 pl-12 pr-12 text-white placeholder:text-white/20 focus:outline-none focus:border-orange-400/50 focus:ring-1 focus:ring-orange-400/50 transition-all font-light"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 hover:text-white transition-colors"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button 
              type="submit" 
              disabled={loading}
              className="w-full py-4 bg-gradient-to-r from-orange-400 to-amber-500 text-white rounded-2xl font-bold tracking-wide hover:scale-[1.02] active:scale-95 transition-all shadow-[0_10px_30px_rgba(245,158,11,0.3)] border border-orange-300/30 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Entrar al Sistema'}
              {!loading && <ChevronRight size={18} />}
            </button>
          </form>
        )}

        {/* 2. MODO RECUPERAR CONTRASEÑA (SOLICITAR ENLACE) */}
        {mode === 'forgot' && (
          <form onSubmit={handleForgotPassword} className="space-y-6">
            <p className="text-xs text-white/60 font-light leading-relaxed">
              Ingresa el correo institucional con el que estás registrado. Te enviaremos un enlace seguro para que puedas definir una nueva contraseña.
            </p>

            <div className="space-y-2">
              <label className="text-[11px] uppercase tracking-widest text-white/50 font-semibold ml-1">
                Correo Institucional
              </label>
              <div className="relative group">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30 group-focus-within:text-amber-400 transition-colors" size={18} />
                <input 
                  type="email" 
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-black/20 border border-white/10 rounded-2xl py-4 pl-12 pr-4 text-white placeholder:text-white/20 focus:outline-none focus:border-amber-400/50 focus:ring-1 focus:ring-amber-400/50 transition-all font-light"
                  placeholder="ejemplo@husj.com"
                />
              </div>
            </div>

            <button 
              type="submit" 
              disabled={loading}
              className="w-full py-4 bg-gradient-to-r from-amber-400 to-orange-500 text-white rounded-2xl font-bold tracking-wide hover:scale-[1.02] active:scale-95 transition-all shadow-[0_10px_30px_rgba(245,158,11,0.3)] border border-amber-300/30 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Enviando enlace...</span>
                </>
              ) : (
                <>
                  <span>Enviar Enlace de Recuperación</span>
                  <ChevronRight size={18} />
                </>
              )}
            </button>

            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setSuccessMessage(null);
                }}
                className="inline-flex items-center gap-2 text-xs text-white/60 hover:text-white transition-colors"
              >
                <ArrowLeft size={14} /> Volver al inicio de sesión
              </button>
            </div>
          </form>
        )}

        {/* 3. MODO RESTABLECER CONTRASEÑA */}
        {mode === 'reset' && (
          <form onSubmit={handleResetPassword} className="space-y-6">
            <p className="text-xs text-white/60 font-light leading-relaxed">
              Define tu nueva contraseña de acceso. Debe tener al menos 6 caracteres.
            </p>

            <div className="space-y-2">
              <label className="text-[11px] uppercase tracking-widest text-white/50 font-semibold ml-1">
                Nueva Contraseña
              </label>
              <div className="relative group">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30 group-focus-within:text-emerald-400 transition-colors" size={18} />
                <input 
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full bg-black/20 border border-white/10 rounded-2xl py-4 pl-12 pr-12 text-white placeholder:text-white/20 focus:outline-none focus:border-emerald-400/50 focus:ring-1 focus:ring-emerald-400/50 transition-all font-light"
                  placeholder="Mínimo 6 caracteres"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 hover:text-white transition-colors"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] uppercase tracking-widest text-white/50 font-semibold ml-1">
                Confirmar Nueva Contraseña
              </label>
              <div className="relative group">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30 group-focus-within:text-emerald-400 transition-colors" size={18} />
                <input 
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full bg-black/20 border border-white/10 rounded-2xl py-4 pl-12 pr-4 text-white placeholder:text-white/20 focus:outline-none focus:border-emerald-400/50 focus:ring-1 focus:ring-emerald-400/50 transition-all font-light"
                  placeholder="Repite la contraseña"
                />
              </div>
            </div>

            <button 
              type="submit" 
              disabled={loading}
              className="w-full py-4 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-2xl font-bold tracking-wide hover:scale-[1.02] active:scale-95 transition-all shadow-[0_10px_30px_rgba(16,185,129,0.3)] border border-emerald-300/30 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Guardando Contraseña...</span>
                </>
              ) : (
                <>
                  <span>Guardar Nueva Contraseña</span>
                  <CheckCircle2 size={18} />
                </>
              )}
            </button>
          </form>
        )}

        <footer className="mt-8 text-center">
          <p className="text-white/20 text-xs tracking-wide">Acceso exclusivo para personal autorizado</p>
        </footer>
      </div>

      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 text-white/10 text-[10px] tracking-[0.2em] uppercase font-bold flex items-center gap-4">
        <Shield size={12} /> Acceso Restringido HUSJ 2025
      </div>
    </div>
  );
};

export default Login;
