import React, {useState} from 'react';
import {
  Activity,
  ArrowRight,
  Cloud,
  Edit3,
  Eye,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
  UserPlus,
} from 'lucide-react';
import {signInWithGoogleFirebase} from '../services/firebaseClient';
import {storageService} from '../services/storageService';
import type {User, UserRole} from '../types/analytics';
import {PWAInstallButton} from './PWAControls';

interface LoginScreenProps {
  onLogin: (user: User) => void;
}

const ROLE_CARDS: Array<{
  role: UserRole;
  email: string;
  passwordHint: string;
  desc: string;
  abilities: string;
}> = [
  {
    role: 'Super Administrador',
    email: 'jfcortez@unitecnica.net',
    passwordHint: 'super123',
    desc: 'Acceso completo sin restricciones en toda la liga',
    abilities: 'Partidos · Catálogo · Usuarios · CSV',
  },
  {
    role: 'Administrador',
    email: 'admin@elprofe.com',
    passwordHint: 'admin123',
    desc: 'Gestión completa de su organización y clubes',
    abilities: 'Plantillas · Catálogo · Usuarios · Análisis',
  },
  {
    role: 'Analista',
    email: 'carlos@elprofe.com',
    passwordHint: 'carlos123',
    desc: 'Captura táctica en vivo y mapas espaciales',
    abilities: 'Registro en vivo · Mapas · Estadísticas',
  },
  {
    role: 'Editor',
    email: 'editor@elprofe.com',
    passwordHint: 'editor123',
    desc: 'Corrección histórica de eventos y actas',
    abilities: 'Edición de incidencias · Análisis',
  },
  {
    role: 'Invitado',
    email: 'invitado@elprofe.com',
    passwordHint: 'invitado123',
    desc: 'Visualización de tablero, mapas y reportes IA',
    abilities: 'Estadísticas · Visualizador · IA',
  },
];

function getRoleIcon(role: UserRole) {
  switch (role) {
    case 'Super Administrador':
    case 'Administrador':
      return <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0" />;
    case 'Analista':
      return <Activity className="w-4 h-4 text-emerald-400 shrink-0" />;
    case 'Editor':
      return <Edit3 className="w-4 h-4 text-amber-400 shrink-0" />;
    default:
      return <Eye className="w-4 h-4 text-slate-400 shrink-0" />;
  }
}

export const LoginScreen: React.FC<LoginScreenProps> = ({onLogin}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('jfcortez@unitecnica.net');
  const [password, setPassword] = useState('super123');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);

  const users = storageService.getUsers();

  const handleGoogleLogin = async () => {
    setError('');
    setSuccess('');
    setGoogleLoading(true);
    try {
      await signInWithGoogleFirebase();
      setSuccess('Conectado con Google y Firebase Firestore. Cargando espacio...');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setError('Inicio de sesión cancelado antes de completar la ventana de Google.');
      } else {
        setError(`No se pudo iniciar sesión con Google: ${msg}`);
      }
      setGoogleLoading(false);
    }
  };

  const handleSelectRole = (card: (typeof ROLE_CARDS)[number]) => {
    setMode('login');
    setError('');
    setEmail(card.email);
    setPassword(card.passwordHint);
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const normalized = email.trim().toLowerCase();
    if (!normalized || !password) {
      setError('Ingresa tu correo electrónico y contraseña.');
      return;
    }
    const found = users.find((u) => u.correo.toLowerCase().trim() === normalized);
    if (!found) {
      setError('Correo no registrado. Selecciona una cuenta de prueba o regístrate.');
      return;
    }
    const expected = found.contrasena || '123456';
    if (password !== expected) {
      setError('Contraseña incorrecta. Verifica tus credenciales.');
      return;
    }
    onLogin(found);
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!regName.trim() || !regEmail.trim() || !regPassword) {
      setError('Nombre, correo y contraseña son obligatorios.');
      return;
    }
    const normalized = regEmail.trim().toLowerCase();
    if (users.some((u) => u.correo.toLowerCase().trim() === normalized)) {
      setError('Este correo ya está registrado.');
      return;
    }
    const created: User = {
      id: `user-${Date.now()}`,
      nombre: regName.trim(),
      correo: normalized,
      rol: 'Invitado',
      organizacionId: 'org-1',
      contrasena: regPassword,
    };
    storageService.saveUsers([...users, created]);
    setSuccess('Cuenta creada. Iniciando sesión como Invitado...');
    setTimeout(() => onLogin(created), 700);
  };

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col justify-between px-4 py-6 sm:px-6 lg:px-10 pt-safe pb-safe">
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between gap-4 pb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center font-display font-extrabold text-lg text-white shrink-0">
            P
          </div>
          <span className="font-display font-bold text-lg tracking-tight text-white whitespace-nowrap">
            El Profe Analytics
          </span>
        </div>
        <PWAInstallButton />
      </header>

      <main className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center my-auto">
        <section className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium text-emerald-400">
              iOS Móvil · Escritorio Web · Offline Ready
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-display font-bold tracking-tight text-white [text-wrap:balance]">
              Analítica táctica de fútbol en tiempo real
            </h1>
            <p className="text-sm sm:text-base text-slate-400 max-w-xl leading-relaxed">
              Captura incidencias directamente sobre la cancha, visualiza mapas de calor, redes de
              pases, calificaciones individuales y reportes tácticos con inteligencia artificial.
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-semibold text-slate-300">
              Acceso rápido por perfil (autocompleta credenciales):
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ROLE_CARDS.map((card) => {
                const selected = email.toLowerCase() === card.email.toLowerCase();
                return (
                  <button
                    key={card.role}
                    type="button"
                    onClick={() => handleSelectRole(card)}
                    className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer min-h-[44px] ${
                      selected
                        ? 'bg-[#151F35] border-indigo-500'
                        : 'bg-[#101726] border-slate-800/90 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">{card.role}</span>
                      {getRoleIcon(card.role)}
                    </div>
                    <p className="text-xs text-slate-400 mt-1">{card.desc}</p>
                    <div className="mt-2.5 pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
                      <span className="truncate">{card.email}</span>
                      <span className="text-slate-500 shrink-0">{card.passwordHint}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 bg-[#101726] border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
          <div>
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={googleLoading}
              className="w-full min-h-[48px] px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-70 text-slate-900 text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              ) : (
                <Cloud className="w-4 h-4 text-indigo-600" />
              )}
              <span>
                {googleLoading
                  ? 'Conectando con Firebase...'
                  : 'Continuar con Google (Guardar en Firebase)'}
              </span>
            </button>
            <div className="flex items-center gap-3 my-4">
              <span className="h-px flex-1 bg-slate-800" />
              <span className="text-[11px] text-slate-500">o acceso local / demo</span>
              <span className="h-px flex-1 bg-slate-800" />
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setSuccess('');
              }}
              className={`flex-1 min-h-[42px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'login' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Iniciar Sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
                setSuccess('');
              }}
              className={`flex-1 min-h-[42px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'register' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Crear Cuenta
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-xl bg-rose-950/60 border border-rose-800/70 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}
          {success && (
            <div className="mb-4 rounded-xl bg-emerald-950/60 border border-emerald-800/70 px-3.5 py-2.5 text-xs text-emerald-200">
              {success}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ejemplo@elprofe.com"
                    className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 focus:border-indigo-500 rounded-xl pl-10 pr-3.5 text-sm text-white placeholder:text-slate-600 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 focus:border-indigo-500 rounded-xl pl-10 pr-3.5 text-sm text-white placeholder:text-slate-600 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Entrar a la Plataforma</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Nombre completo
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Ej. Laura Gómez"
                    className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 focus:border-indigo-500 rounded-xl pl-10 pr-3.5 text-sm text-white placeholder:text-slate-600 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="correo@club.com"
                    className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 focus:border-indigo-500 rounded-xl pl-10 pr-3.5 text-sm text-white placeholder:text-slate-600 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 focus:border-indigo-500 rounded-xl pl-10 pr-3.5 text-sm text-white placeholder:text-slate-600 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Registrarme como Invitado</span>
              </button>
            </form>
          )}
        </section>
      </main>

      <footer className="max-w-6xl w-full mx-auto pt-6 text-center sm:text-left text-xs text-slate-500">
        El Profe Analytics · Plataforma Táctica Multiplataforma (iOS Safari PWA y Web)
      </footer>
    </div>
  );
};
