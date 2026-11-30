import React, { useState } from 'react';
import { 
  User, Lock, KeyRound, CheckCircle2, AlertCircle, 
  ShieldCheck, Mail, Briefcase, FileSignature, Loader2, Eye, EyeOff 
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { findEngineerByEmail } from '../utils/engineerRegistry';
import { supabase } from '../lib/supabase';

const Settings = () => {
  const { user } = useAuth();
  const engineer = user?.email ? findEngineerByEmail(user.email) : undefined;

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const displayName = engineer?.name || user?.user_metadata?.name || user?.email?.split('@')[0]?.toUpperCase() || 'USUARIO';
  const displayCargo = engineer?.cargo || user?.user_metadata?.cargo || 'INGENIERO BIOMÉDICO';

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (newPassword.length < 6) {
      setErrorMessage('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('Las contraseñas no coinciden. Por favor verifícalas.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (error) {
        throw error;
      }

      setSuccessMessage('¡Contraseña actualizada exitosamente! Tu nueva clave ya está activa.');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setErrorMessage(err.message || 'Error al actualizar la contraseña. Intente nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-10 space-y-8 custom-scrollbar">
      {/* Header */}
      <header className="border-b border-white/10 pb-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-3 bg-gradient-to-br from-amber-400/20 to-orange-500/10 rounded-2xl border border-amber-500/20 shadow-[0_0_15px_rgba(245,158,11,0.2)]">
            <User className="text-amber-400 w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">
              Perfil & Configuración
            </h1>
            <p className="text-sm text-white/50 font-light">
              Administración de credenciales de acceso, datos personales y firma institucional
            </p>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-6xl">
        {/* Profile Card */}
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-6 md:p-8 space-y-6 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-cyan-500/5 rounded-full blur-[80px] pointer-events-none"></div>

          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <h2 className="text-base font-bold text-white flex items-center gap-2 tracking-wide uppercase text-xs">
              <ShieldCheck size={18} className="text-cyan-400" /> Datos del Profesional
            </h2>
            <span className="text-[10px] uppercase font-bold tracking-widest px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-full">
              Cuenta Activa
            </span>
          </div>

          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-black/20 border border-white/5 space-y-1">
              <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest flex items-center gap-1.5">
                <User size={12} className="text-cyan-400" /> Nombre Completo
              </label>
              <p className="text-base font-semibold text-white tracking-wide">
                {displayName}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-black/20 border border-white/5 space-y-1">
              <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest flex items-center gap-1.5">
                <Briefcase size={12} className="text-cyan-400" /> Cargo Institucional
              </label>
              <p className="text-sm font-medium text-white/90 tracking-wide">
                {displayCargo}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-black/20 border border-white/5 space-y-1">
              <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest flex items-center gap-1.5">
                <Mail size={12} className="text-cyan-400" /> Correo Institucional
              </label>
              <p className="text-sm font-medium text-white/90 tracking-wide font-mono">
                {user?.email}
              </p>
            </div>

            {/* Signature Preview */}
            <div className="p-4 rounded-2xl bg-black/20 border border-white/5 space-y-2">
              <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest flex items-center gap-1.5">
                <FileSignature size={12} className="text-cyan-400" /> Firma Digital Vinculada a Reportes
              </label>
              {engineer?.firma ? (
                <div className="bg-white/90 rounded-xl p-3 flex items-center justify-center border border-white/20 shadow-inner h-24">
                  <img 
                    src={engineer.firma} 
                    alt={`Firma de ${displayName}`} 
                    className="max-h-20 object-contain drop-shadow" 
                  />
                </div>
              ) : (
                <div className="bg-black/40 rounded-xl p-4 text-center border border-dashed border-white/10">
                  <p className="text-xs text-white/40 font-light">Sin firma asignada en el registro estático</p>
                </div>
              )}
              <p className="text-[11px] text-white/30 italic">
                * Esta firma se incrusta automáticamente en todos los protocolos y actas generadas bajo tu usuario.
              </p>
            </div>
          </div>
        </div>

        {/* Change Password Card */}
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-6 md:p-8 space-y-6 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/5 rounded-full blur-[80px] pointer-events-none"></div>

          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <h2 className="text-base font-bold text-white flex items-center gap-2 tracking-wide uppercase text-xs">
              <KeyRound size={18} className="text-amber-400" /> Seguridad & Cambio de Contraseña
            </h2>
          </div>

          {successMessage && (
            <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 px-4 py-3 rounded-2xl flex items-center gap-3 text-sm animate-in fade-in duration-300">
              <CheckCircle2 size={18} className="shrink-0 text-emerald-400" />
              <span>{successMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="bg-rose-500/10 border border-rose-500/20 text-rose-300 px-4 py-3 rounded-2xl flex items-center gap-3 text-sm animate-in fade-in duration-300">
              <AlertCircle size={18} className="shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleUpdatePassword} className="space-y-5">
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest flex items-center gap-1.5 ml-1">
                <Lock size={12} className="text-amber-400" /> Nueva Contraseña
              </label>
              <div className="relative group">
                <input 
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full bg-black/20 border border-white/10 rounded-2xl py-3.5 pl-4 pr-12 text-white placeholder:text-white/20 focus:outline-none focus:border-amber-400/50 focus:ring-1 focus:ring-amber-400/50 transition-all font-light text-sm"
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
              <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest flex items-center gap-1.5 ml-1">
                <Lock size={12} className="text-amber-400" /> Confirmar Nueva Contraseña
              </label>
              <div className="relative group">
                <input 
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite la nueva contraseña"
                  className="w-full bg-black/20 border border-white/10 rounded-2xl py-3.5 pl-4 pr-4 text-white placeholder:text-white/20 focus:outline-none focus:border-amber-400/50 focus:ring-1 focus:ring-amber-400/50 transition-all font-light text-sm"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-white rounded-2xl font-bold tracking-wide hover:scale-[1.01] active:scale-95 transition-all shadow-[0_10px_25px_rgba(245,158,11,0.25)] border border-amber-300/30 flex items-center justify-center gap-2 text-sm disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Actualizando Contraseña...</span>
                  </>
                ) : (
                  <>
                    <KeyRound size={16} />
                    <span>Guardar Nueva Contraseña</span>
                  </>
                )}
              </button>
            </div>
          </form>

          <div className="bg-amber-500/5 border border-amber-500/10 rounded-2xl p-4 text-xs text-white/50 space-y-1">
            <p className="font-semibold text-amber-400/80">Recomendaciones de Seguridad:</p>
            <ul className="list-disc list-inside space-y-0.5 text-[11px] text-white/40">
              <li>Usa al menos 6 caracteres con números y símbolos combinados.</li>
              <li>No compartas tus credenciales institucionales.</li>
              <li>Tu sesión se mantendrá activa tras actualizar la contraseña.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;
