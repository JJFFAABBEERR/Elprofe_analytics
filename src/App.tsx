import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Activity,
  BarChart3,
  Calendar,
  Cloud,
  Compass,
  ListChecks,
  LogOut,
  Sparkles,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import {AdminConsole} from './components/AdminConsole';
import {AIReportsPanel} from './components/AIReportsPanel';
import {LiveCapturePanel} from './components/LiveCapturePanel';
import {LoginScreen} from './components/LoginScreen';
import {OfflineIndicator, PWAInstallButton} from './components/PWAControls';
import {StatsDashboard} from './components/StatsDashboard';
import {TacticalVisualizer} from './components/TacticalVisualizer';
import {
  firebaseService,
  signInWithGoogleFirebase,
  signOutFirebase,
  subscribeAuth,
} from './services/firebaseClient';
import {setActiveFirebaseUid, storageService} from './services/storageService';
import type {
  EventCatalogItem,
  Match,
  MatchEvent,
  Player,
  Team,
  User,
} from './types/analytics';

type ActiveTab =
  | 'capture'
  | 'tactics'
  | 'stats'
  | 'ai_reports'
  | 'matches'
  | 'teams'
  | 'catalog'
  | 'users';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(() =>
    storageService.getLoggedInUser()
  );
  const [matches, setMatches] = useState<Match[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [catalog, setCatalog] = useState<EventCatalogItem[]>([]);
  const [activeMatch, setActiveMatch] = useState<Match | null>(null);
  const [events, setEvents] = useState<MatchEvent[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    currentUser?.rol === 'Invitado' ? 'stats' : 'capture'
  );

  // Match clock state
  const [isPlaying, setIsPlaying] = useState(false);
  const [minutes, setMinutes] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [addedTime, setAddedTime] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Profile modal state
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profilePassword, setProfilePassword] = useState('');
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  // Firebase sync state
  const [firebaseSyncError, setFirebaseSyncError] = useState<string | null>(null);
  const [syncingFirebase, setSyncingFirebase] = useState(false);
  const activeMatchIdRef = useRef<string | undefined>(undefined);
  const currentUserRef = useRef<User | null>(currentUser);

  useEffect(() => {
    activeMatchIdRef.current = activeMatch?.id;
  }, [activeMatch?.id]);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const loadData = useCallback((preferredMatchId?: string) => {
    const m = storageService.getMatches();
    const t = storageService.getTeams();
    const p = storageService.getPlayers();
    const c = storageService.getCatalog();
    setMatches(m);
    setTeams(t);
    setPlayers(p);
    setCatalog(c);

    if (m.length > 0) {
      const targetId = preferredMatchId || activeMatchIdRef.current;
      const found = targetId ? m.find((x) => x.id === targetId) : undefined;
      const nextMatch = found || m[0];
      setActiveMatch(nextMatch);
      setEvents(storageService.getEvents(nextMatch.id));
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Subscribe to Firebase Auth & Firestore Workspace
  useEffect(() => {
    let unsubWorkspace: (() => void) | null = null;
    let cancelled = false;

    const unsubAuth = subscribeAuth(async (fbUser) => {
      if (unsubWorkspace) {
        unsubWorkspace();
        unsubWorkspace = null;
      }

      if (!fbUser) {
        setActiveFirebaseUid(null);
        if (currentUserRef.current?.firebaseUid) {
          storageService.setLoggedInUser(null);
          setCurrentUser(null);
        }
        return;
      }

      setSyncingFirebase(true);
      setFirebaseSyncError(null);
      try {
        setActiveFirebaseUid(fbUser.uid, (msg) => setFirebaseSyncError(msg));
        const profile = await firebaseService.ensureUserAndSeedWorkspace(
          fbUser,
          storageService.getWorkspaceSeedPayload()
        );
        if (cancelled) return;

        const mappedUser: User = {
          id: fbUser.uid,
          firebaseUid: fbUser.uid,
          nombre: profile.nombre,
          correo: fbUser.email || '',
          rol: profile.role,
          organizacionId: 'org-1',
        };
        storageService.setLoggedInUser(mappedUser);
        setCurrentUser(mappedUser);

        unsubWorkspace = firebaseService.subscribeWorkspace(
          fbUser.uid,
          {
            onTeams: (nextTeams) => {
              if (nextTeams.length > 0) {
                storageService.replaceLocalTeams(nextTeams);
                setTeams(nextTeams);
              }
            },
            onPlayers: (nextPlayers) => {
              storageService.replaceLocalPlayers(nextPlayers);
              setPlayers(nextPlayers);
            },
            onMatches: (nextMatches) => {
              if (nextMatches.length > 0) {
                storageService.replaceLocalMatches(nextMatches);
                setMatches(nextMatches);
                const targetId = activeMatchIdRef.current;
                const matched = targetId
                  ? nextMatches.find((m) => m.id === targetId)
                  : undefined;
                const resolved = matched || nextMatches[0];
                setActiveMatch(resolved);
                setEvents(storageService.getEvents(resolved.id));
              }
            },
            onLineups: (nextLineups) => {
              storageService.replaceLocalLineups(nextLineups);
            },
            onEvents: (nextEvents) => {
              storageService.replaceLocalEvents(nextEvents);
              const matchId = activeMatchIdRef.current;
              if (matchId) {
                setEvents(nextEvents.filter((e) => e.matchId === matchId));
              }
            },
            onCatalog: (nextCatalog) => {
              if (nextCatalog.length > 0) {
                storageService.replaceLocalCatalog(nextCatalog);
                setCatalog(nextCatalog);
              }
            },
            onReports: (nextReports) => {
              storageService.replaceLocalReports(nextReports);
            },
          },
          (err) => {
            setFirebaseSyncError(err.message);
          }
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setFirebaseSyncError(msg);
      } finally {
        if (!cancelled) setSyncingFirebase(false);
      }
    });

    return () => {
      cancelled = true;
      unsubAuth();
      if (unsubWorkspace) unsubWorkspace();
    };
  }, []);

  useEffect(() => {
    if (isPlaying) {
      timerRef.current = setInterval(() => {
        setSeconds((prev) => {
          if (prev >= 59) {
            setMinutes((m) => m + 1);
            return 0;
          }
          return prev + 1;
        });
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying]);

  useEffect(() => {
    if (!currentUser) return;
    if (activeTab === 'capture' && currentUser.rol === 'Invitado') {
      setActiveTab('stats');
    }
    if (
      (activeTab === 'catalog' || activeTab === 'users') &&
      currentUser.rol !== 'Super Administrador' &&
      currentUser.rol !== 'Administrador'
    ) {
      setActiveTab('matches');
    }
  }, [currentUser, activeTab]);

  const handleLogin = (user: User) => {
    storageService.setLoggedInUser(user);
    setCurrentUser(user);
    setActiveTab(user.rol === 'Invitado' ? 'stats' : 'capture');
    loadData();
  };

  const handleLogout = async () => {
    setIsPlaying(false);
    setActiveFirebaseUid(null);
    if (currentUser?.firebaseUid) {
      try {
        await signOutFirebase();
      } catch (err) {
        console.error(err);
      }
    }
    storageService.setLoggedInUser(null);
    setCurrentUser(null);
  };

  const handleConnectFirebase = async () => {
    setFirebaseSyncError(null);
    try {
      await signInWithGoogleFirebase();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('popup-closed-by-user')) {
        setFirebaseSyncError(`No se pudo conectar con Firebase: ${msg}`);
      }
    }
  };

  const handlePossessionChanged = useCallback((localSeconds: number, visitorSeconds: number) => {
    setActiveMatch((prev) =>
      prev
        ? {
            ...prev,
            possessionLocalSeconds: localSeconds,
            possessionVisitorSeconds: visitorSeconds,
          }
        : prev
    );
    setMatches((prev) =>
      prev.map((m) =>
        m.id === activeMatchIdRef.current
          ? {
              ...m,
              possessionLocalSeconds: localSeconds,
              possessionVisitorSeconds: visitorSeconds,
            }
          : m
      )
    );
  }, []);

  const handleSelectMatch = (match: Match, targetTab?: 'capture' | 'stats' | 'tactics') => {
    setActiveMatch(match);
    setEvents(storageService.getEvents(match.id));
    setIsPlaying(false);
    setMinutes(0);
    setSeconds(0);
    setAddedTime(0);
    if (targetTab) {
      setActiveTab(targetTab);
    } else if (match.estado === 'finished') {
      setActiveTab('stats');
    } else {
      setActiveTab(currentUser?.rol === 'Invitado' ? 'stats' : 'capture');
    }
  };

  const handleFinishMatch = (matchId?: string) => {
    const targetId = matchId || activeMatch?.id;
    if (!targetId) return;
    storageService.finishMatch(targetId);
    if (targetId === activeMatch?.id) {
      setIsPlaying(false);
      setMinutes(0);
      setSeconds(0);
      setAddedTime(0);
    }
    loadData(targetId);
    setActiveTab('matches');
  };

  const handleOpenProfile = () => {
    if (!currentUser) return;
    setProfileName(currentUser.nombre);
    setProfilePassword('');
    setProfileSavedMsg('');
    setShowProfileModal(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !profileName.trim()) return;
    const updatedUser: User = {
      ...currentUser,
      nombre: profileName.trim(),
      ...(profilePassword ? {contrasena: profilePassword} : {}),
    };
    const updatedUsers = storageService.getUsers().map((u) =>
      u.id === currentUser.id ? updatedUser : u
    );
    storageService.saveUsers(updatedUsers);
    storageService.setLoggedInUser(updatedUser);
    setCurrentUser(updatedUser);
    if (currentUser.firebaseUid) {
      try {
        await firebaseService.updateProfileName(currentUser.firebaseUid, profileName.trim());
      } catch (err: unknown) {
        setFirebaseSyncError(err instanceof Error ? err.message : String(err));
      }
    }
    setProfileSavedMsg('Perfil actualizado correctamente.');
    setTimeout(() => {
      setProfileSavedMsg('');
      setShowProfileModal(false);
    }, 1000);
  };

  if (!currentUser) {
    return (
      <>
        <LoginScreen onLogin={handleLogin} />
        <OfflineIndicator />
      </>
    );
  }

  if (!activeMatch || teams.length < 2) {
    return (
      <div className="min-h-screen bg-[#090D16] text-slate-300 flex items-center justify-center p-6 text-sm">
        Inicializando datos deportivos...
      </div>
    );
  }

  const localTeam = teams.find((t) => t.id === activeMatch.localTeamId) || teams[0];
  const visitorTeam = teams.find((t) => t.id === activeMatch.visitorTeamId) || teams[1];
  const isAdmin =
    currentUser.rol === 'Super Administrador' || currentUser.rol === 'Administrador';

  const navItems: Array<{id: ActiveTab; label: string; shortLabel: string; icon: React.ReactNode}> = [
    ...(currentUser.rol !== 'Invitado'
      ? [
          {
            id: 'capture' as ActiveTab,
            label: 'Captura en Vivo',
            shortLabel: 'Captura',
            icon: <Activity className="w-5 h-5" />,
          },
        ]
      : []),
    {
      id: 'tactics',
      label: 'Visualizador Táctico',
      shortLabel: 'Táctica',
      icon: <Compass className="w-5 h-5" />,
    },
    {
      id: 'stats',
      label: 'Estadísticas',
      shortLabel: 'Stats',
      icon: <BarChart3 className="w-5 h-5" />,
    },
    {
      id: 'ai_reports',
      label: 'Reportes IA',
      shortLabel: 'IA',
      icon: <Sparkles className="w-5 h-5" />,
    },
    {
      id: 'matches',
      label: 'Partidos y Clubes',
      shortLabel: 'Partidos',
      icon: <Calendar className="w-5 h-5" />,
    },
  ];

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col">
      {/* Top Bar (3-zone contract on desktop, compact bar on mobile iOS) */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#090D16]/90 backdrop-blur-md pt-safe">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab(currentUser.rol === 'Invitado' ? 'stats' : 'capture')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center font-display font-extrabold text-sm text-white shrink-0">
              P
            </span>
            <span className="font-display font-bold text-base tracking-tight text-white">
              El Profe Analytics
            </span>
          </button>

          {/* Zone 2: Desktop Single-Line Navigation */}
          <nav className="hidden lg:flex items-center gap-5 text-xs font-semibold text-slate-400">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 ${
                  activeTab === item.id
                    ? 'text-white border-indigo-500'
                    : 'border-transparent hover:text-slate-200'
                }`}
              >
                {item.shortLabel}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setActiveTab('teams')}
              className={`py-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 ${
                activeTab === 'teams'
                  ? 'text-white border-indigo-500'
                  : 'border-transparent hover:text-slate-200'
              }`}
            >
              Equipos
            </button>
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('catalog')}
                  className={`py-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 ${
                    activeTab === 'catalog'
                      ? 'text-white border-indigo-500'
                      : 'border-transparent hover:text-slate-200'
                  }`}
                >
                  Incidencias
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('users')}
                  className={`py-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 ${
                    activeTab === 'users'
                      ? 'text-white border-indigo-500'
                      : 'border-transparent hover:text-slate-200'
                  }`}
                >
                  Usuarios
                </button>
              </>
            )}
          </nav>

          {/* Zone 3: Single Primary Utility Cluster */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={handleOpenProfile}
              className="min-h-[40px] px-3 rounded-xl bg-[#101726] border border-slate-800 hover:border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              title="Mi perfil"
            >
              <UserIcon className="w-4 h-4 text-indigo-400 shrink-0" />
              <span className="hidden sm:inline max-w-[120px] truncate">{currentUser.nombre}</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-800 bg-[#101726] hover:text-rose-400 text-slate-400 cursor-pointer shrink-0"
              aria-label="Cerrar sesión"
              title="Salir"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6 pb-24 lg:pb-8 space-y-5">
        {firebaseSyncError && (
          <div className="rounded-xl bg-rose-950/60 border border-rose-800/70 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-3">
            <span className="truncate">Error de sincronización Firebase: {firebaseSyncError}</span>
            <button
              type="button"
              onClick={() => setFirebaseSyncError(null)}
              className="text-rose-300 hover:text-white cursor-pointer shrink-0"
              aria-label="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Match Selector & Role Context Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#101726] border border-slate-800 rounded-2xl px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 min-w-0">
            <span className="font-semibold text-white truncate">{currentUser.nombre}</span>
            <span aria-hidden="true">·</span>
            <span className="text-indigo-300 shrink-0">{currentUser.rol}</span>
            <span aria-hidden="true">·</span>
            {currentUser.firebaseUid ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium shrink-0">
                <Cloud className="w-3.5 h-3.5" />
                {syncingFirebase ? 'Sincronizando...' : 'Firebase Cloud'}
              </span>
            ) : (
              <button
                type="button"
                onClick={handleConnectFirebase}
                className="inline-flex items-center gap-1.5 text-amber-300 hover:text-white underline cursor-pointer shrink-0"
              >
                <Cloud className="w-3.5 h-3.5" />
                Conectar Firebase
              </button>
            )}
            <div className="flex lg:hidden items-center gap-2 ml-1">
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setActiveTab('teams')}
                className="text-slate-300 underline cursor-pointer"
              >
                Equipos
              </button>
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTab('catalog')}
                    className="text-slate-300 underline cursor-pointer"
                  >
                    Catálogo
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('users')}
                    className="text-slate-300 underline cursor-pointer"
                  >
                    Usuarios
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <label htmlFor="match-select" className="text-xs text-slate-400 shrink-0">
              Partido:
            </label>
            <select
              id="match-select"
              value={activeMatch.id}
              onChange={(e) => {
                const found = matches.find((m) => m.id === e.target.value);
                if (found) handleSelectMatch(found);
              }}
              className="flex-1 sm:w-auto min-h-[40px] bg-[#090D16] border border-slate-800 rounded-xl px-3 text-xs font-semibold text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              {matches.some((m) => m.estado !== 'finished') && (
                <optgroup label="Activos y Programados">
                  {matches
                    .filter((m) => m.estado !== 'finished')
                    .map((m) => {
                      const l = teams.find((t) => t.id === m.localTeamId)?.nombre || 'Local';
                      const v = teams.find((t) => t.id === m.visitorTeamId)?.nombre || 'Visitante';
                      return (
                        <option key={m.id} value={m.id}>
                          {l} {m.golesLocal}-{m.golesVisitante} {v} ({m.fecha})
                        </option>
                      );
                    })}
                </optgroup>
              )}
              {matches.some((m) => m.estado === 'finished') && (
                <optgroup label="Archivados (Terminados)">
                  {matches
                    .filter((m) => m.estado === 'finished')
                    .map((m) => {
                      const l = teams.find((t) => t.id === m.localTeamId)?.nombre || 'Local';
                      const v = teams.find((t) => t.id === m.visitorTeamId)?.nombre || 'Visitante';
                      return (
                        <option key={m.id} value={m.id}>
                          [Terminado] {l} {m.golesLocal}-{m.golesVisitante} {v} ({m.fecha})
                        </option>
                      );
                    })}
                </optgroup>
              )}
            </select>
          </div>
        </div>

        {/* Active View */}
        {activeTab === 'capture' && (
          <LiveCapturePanel
            match={activeMatch}
            localTeam={localTeam}
            visitorTeam={visitorTeam}
            catalog={catalog}
            events={events}
            onEventAdded={() => loadData(activeMatch.id)}
            onPossessionChanged={handlePossessionChanged}
            currentUserRole={currentUser.rol}
            isPlaying={isPlaying}
            setIsPlaying={setIsPlaying}
            minutes={minutes}
            setMinutes={setMinutes}
            seconds={seconds}
            setSeconds={setSeconds}
            addedTime={addedTime}
            setAddedTime={setAddedTime}
            onFinishMatch={() => handleFinishMatch(activeMatch.id)}
          />
        )}

        {activeTab === 'tactics' && (
          <TacticalVisualizer
            match={activeMatch}
            localTeam={localTeam}
            visitorTeam={visitorTeam}
            players={players}
            events={events}
            catalog={catalog}
          />
        )}

        {activeTab === 'stats' && (
          <StatsDashboard
            match={activeMatch}
            localTeam={localTeam}
            visitorTeam={visitorTeam}
            players={players}
            events={events}
          />
        )}

        {activeTab === 'ai_reports' && (
          <AIReportsPanel
            match={activeMatch}
            localTeam={localTeam}
            visitorTeam={visitorTeam}
            events={events}
          />
        )}

        {(activeTab === 'matches' ||
          activeTab === 'teams' ||
          activeTab === 'catalog' ||
          activeTab === 'users') && (
          <AdminConsole
            section={activeTab}
            matches={matches}
            teams={teams}
            catalog={catalog}
            activeMatchId={activeMatch.id}
            currentUser={currentUser}
            currentUserRole={currentUser.rol}
            onMatchSelected={handleSelectMatch}
            onFinishMatch={handleFinishMatch}
            onSectionChange={(sec) => setActiveTab(sec)}
            onDataChanged={() => loadData(activeMatch.id)}
          />
        )}
      </main>

      {/* Mobile iOS Fixed Bottom Tab Bar (Thumb-Zone Navigation, <= 15% Viewport Height) */}
      <nav
        aria-label="Navegación móvil"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#090D16]/95 backdrop-blur-md border-t border-slate-800 pb-safe"
      >
        <div
          className="grid items-center h-16 px-1"
          style={{gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))`}}
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors cursor-pointer ${
                  active ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.icon}
                <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Profile Modal */}
      {showProfileModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowProfileModal(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#101726] border border-slate-800 p-6 pb-8 sm:pb-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-400" />
                <span>Mi Perfil</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {profileSavedMsg && (
              <div className="rounded-xl bg-emerald-950/60 border border-emerald-700/60 px-3.5 py-2.5 text-xs text-emerald-200">
                {profileSavedMsg}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Nombre completo</label>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 rounded-xl px-3.5 text-sm text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Correo electrónico</label>
                <input
                  type="email"
                  value={currentUser.correo}
                  disabled
                  className="w-full min-h-[44px] bg-[#090D16]/60 border border-slate-800 rounded-xl px-3.5 text-sm text-slate-500 cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Nueva contraseña (opcional)
                </label>
                <input
                  type="password"
                  value={profilePassword}
                  onChange={(e) => setProfilePassword(e.target.value)}
                  placeholder="Dejar vacío para conservar actual"
                  className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 rounded-xl px-3.5 text-sm text-white"
                />
              </div>

              {isAdmin && (
                <div className="flex items-center gap-2 pt-1 text-xs text-slate-400">
                  <ListChecks className="w-4 h-4 text-indigo-400" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileModal(false);
                      setActiveTab('catalog');
                    }}
                    className="underline text-indigo-300 cursor-pointer"
                  >
                    Catálogo de Incidencias
                  </button>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileModal(false);
                      setActiveTab('users');
                    }}
                    className="underline text-indigo-300 cursor-pointer"
                  >
                    Gestión de Usuarios
                  </button>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="min-h-[44px] px-4 rounded-xl bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white cursor-pointer"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
