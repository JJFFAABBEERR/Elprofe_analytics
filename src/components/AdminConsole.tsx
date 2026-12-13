import React, {useEffect, useState} from 'react';
import {
  Archive,
  BarChart3,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Download,
  Edit2,
  Flag,
  ListChecks,
  Plus,
  Search,
  Shield,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {MatchSheetImporter} from './MatchSheetImporter';
import {getTeamCornerBreakdown, storageService} from '../services/storageService';
import type {
  EventCatalogItem,
  EventCategory,
  Match,
  Player,
  PlayerPosition,
  Team,
  User,
  UserRole,
} from '../types/analytics';

interface AdminConsoleProps {
  section: 'matches' | 'teams' | 'catalog' | 'users';
  matches: Match[];
  teams: Team[];
  catalog: EventCatalogItem[];
  activeMatchId: string;
  currentUser: User;
  currentUserRole: UserRole;
  onMatchSelected: (match: Match, targetTab?: 'capture' | 'stats' | 'tactics') => void;
  onFinishMatch?: (matchId: string) => void;
  onSectionChange?: (section: 'matches' | 'teams') => void;
  onDataChanged: () => void;
}

const TEAM_COLOR_PRESETS = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#1e293b',
];

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  section,
  matches,
  teams,
  catalog,
  activeMatchId,
  currentUser,
  currentUserRole,
  onMatchSelected,
  onFinishMatch,
  onSectionChange,
  onDataChanged,
}) => {
  const [matchSubTab, setMatchSubTab] = useState<'history' | 'teams'>(
    section === 'teams' ? 'teams' : 'history'
  );

  useEffect(() => {
    if (section === 'teams') {
      setMatchSubTab('teams');
    } else if (section === 'matches') {
      setMatchSubTab('history');
    }
  }, [section]);

  const isAdmin =
    currentUserRole === 'Super Administrador' || currentUserRole === 'Administrador';

  // --- Match creation & importer state ---
  const [showNewMatch, setShowNewMatch] = useState(false);
  const [showHistoryImporter, setShowHistoryImporter] = useState(false);
  const [matchFeedback, setMatchFeedback] = useState('');
  const [newLocalId, setNewLocalId] = useState(teams[0]?.id || '');
  const [newVisitorId, setNewVisitorId] = useState(teams[1]?.id || teams[0]?.id || '');
  const [newFecha, setNewFecha] = useState(new Date().toISOString().slice(0, 10));
  const [newHora, setNewHora] = useState('19:30');
  const [newEstadio, setNewEstadio] = useState('Estadio Principal');

  // --- Team & Player management state ---
  const [selectedTeamId, setSelectedTeamId] = useState<string>(teams[0]?.id || '');
  const [teamSearch, setTeamSearch] = useState('');
  const [showTeamForm, setShowTeamForm] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [teamName, setTeamName] = useState('');
  const [teamCrest, setTeamCrest] = useState('');
  const [teamCity, setTeamCity] = useState('');
  const [teamCategory, setTeamCategory] = useState('Profesional A');
  const [teamCoach, setTeamCoach] = useState('');
  const [teamAssistant, setTeamAssistant] = useState('');
  const [teamFitnessCoach, setTeamFitnessCoach] = useState('');
  const [teamColor, setTeamColor] = useState('#6366f1');
  const [teamFeedback, setTeamFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [confirmDeleteTeam, setConfirmDeleteTeam] = useState<Team | null>(null);

  const [showPlayerForm, setShowPlayerForm] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [pName, setPName] = useState('');
  const [pNumber, setPNumber] = useState<number>(10);
  const [pPos, setPPos] = useState<PlayerPosition>('MED');
  const [pFoot, setPFoot] = useState<'Derecho' | 'Izquierdo' | 'Ambos'>('Derecho');
  const [pHeight, setPHeight] = useState<number>(178);
  const [pWeight, setPWeight] = useState<number>(74);
  const [pStarter, setPStarter] = useState<boolean>(true);
  const [csvFeedback, setCsvFeedback] = useState<string>('');
  const [showTeamImporter, setShowTeamImporter] = useState(false);

  // --- Catalog state ---
  const [catName, setCatName] = useState('');
  const [catCategory, setCatCategory] = useState<EventCategory>('attack');
  const [catColor, setCatColor] = useState('#6366f1');
  const [catLoc, setCatLoc] = useState(true);
  const [catTarget, setCatTarget] = useState(false);

  // --- User management state ---
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uRole, setURole] = useState<UserRole>('Analista');
  const [uPass, setUPass] = useState('');

  const allPlayers = storageService.getPlayers();
  const validTeamId = teams.some((t) => t.id === selectedTeamId)
    ? selectedTeamId
    : teams[0]?.id || '';
  const teamPlayers = allPlayers
    .filter((p) => p.teamId === validTeamId)
    .sort((a, b) => Number(b.isStartingDefault) - Number(a.isStartingDefault) || a.numero - b.numero);
  const activeTeam = teams.find((t) => t.id === validTeamId) || teams[0];
  const users = storageService.getUsers();

  const effectiveLocalId = teams.some((t) => t.id === newLocalId)
    ? newLocalId
    : teams[0]?.id || '';
  const effectiveVisitorId =
    teams.some((t) => t.id === newVisitorId && t.id !== effectiveLocalId)
      ? newVisitorId
      : teams.find((t) => t.id !== effectiveLocalId)?.id || teams[0]?.id || '';

  const filteredTeams = teams.filter((t) => {
    const q = teamSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      t.nombre.toLowerCase().includes(q) ||
      t.ciudad.toLowerCase().includes(q) ||
      t.categoria.toLowerCase().includes(q) ||
      t.entrenador.toLowerCase().includes(q) ||
      (t.escudo || '').toLowerCase().includes(q)
    );
  });

  // Handlers: Matches
  const handleCreateMatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveLocalId || !effectiveVisitorId || effectiveLocalId === effectiveVisitorId) return;
    const match: Match = {
      id: `match-${Date.now()}`,
      localTeamId: effectiveLocalId,
      visitorTeamId: effectiveVisitorId,
      fecha: newFecha,
      hora: newHora,
      estadio: newEstadio.trim() || 'Estadio Municipal',
      estado: 'live',
      golesLocal: 0,
      golesVisitante: 0,
      currentPeriod: 1,
      periodDuration: 45,
    };
    storageService.saveMatch(match);
    setShowNewMatch(false);
    onDataChanged();
    onMatchSelected(match);
  };

  const handleDeleteMatch = (id: string) => {
    if (matches.length <= 1) return;
    storageService.deleteMatch(id);
    onDataChanged();
  };

  // Handlers: Teams & Players (Firestore-backed)
  const openCreateTeamForm = () => {
    setEditingTeam(null);
    setTeamName('');
    setTeamCrest('');
    setTeamCity('');
    setTeamCategory('Profesional A');
    setTeamCoach('');
    setTeamAssistant('');
    setTeamFitnessCoach('');
    setTeamColor('#6366f1');
    setShowTeamForm(true);
  };

  const openEditTeamForm = (team: Team) => {
    setSelectedTeamId(team.id);
    setEditingTeam(team);
    setTeamName(team.nombre);
    setTeamCrest(team.escudo || team.nombre.slice(0, 2).toUpperCase());
    setTeamCity(team.ciudad || '');
    setTeamCategory(team.categoria || 'Profesional A');
    setTeamCoach(team.entrenador || '');
    setTeamAssistant(team.asistente || '');
    setTeamFitnessCoach(team.preparador || '');
    setTeamColor(team.colorUniforme || '#6366f1');
    setShowTeamForm(true);
  };

  const handleSaveTeam = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = teamName.trim();
    if (!trimmedName) return;

    const cleanCrest = (teamCrest.trim() || trimmedName.slice(0, 2)).toUpperCase().slice(0, 6);
    const saved: Team = {
      id: editingTeam ? editingTeam.id : `team-${Date.now()}`,
      nombre: trimmedName.slice(0, 100),
      escudo: cleanCrest,
      ciudad: (teamCity.trim() || 'Por definir').slice(0, 80),
      categoria: (teamCategory.trim() || 'Profesional').slice(0, 80),
      entrenador: (teamCoach.trim() || 'Director Técnico').slice(0, 100),
      ...(teamAssistant.trim() ? {asistente: teamAssistant.trim().slice(0, 100)} : {}),
      ...(teamFitnessCoach.trim() ? {preparador: teamFitnessCoach.trim().slice(0, 100)} : {}),
      colorUniforme: /^#[0-9a-fA-F]{6}$/.test(teamColor) ? teamColor : '#6366f1',
    };

    storageService.upsertTeam(saved);
    setSelectedTeamId(saved.id);
    setShowTeamForm(false);
    setEditingTeam(null);
    setTeamFeedback({
      type: 'success',
      message: editingTeam
        ? `Club "${saved.nombre}" actualizado correctamente.`
        : `Club "${saved.nombre}" creado correctamente.`,
    });
    setTimeout(() => setTeamFeedback(null), 4000);
    onDataChanged();
  };

  const handleConfirmDeleteTeam = () => {
    if (!confirmDeleteTeam) return;
    const target = confirmDeleteTeam;
    const res = storageService.deleteTeam(target.id);
    setConfirmDeleteTeam(null);
    if (!res.ok) {
      setTeamFeedback({
        type: 'error',
        message: res.reason || 'No se pudo eliminar el equipo.',
      });
      setTimeout(() => setTeamFeedback(null), 5000);
      return;
    }
    if (selectedTeamId === target.id) {
      const next = teams.find((t) => t.id !== target.id);
      setSelectedTeamId(next?.id || '');
    }
    if (editingTeam?.id === target.id) {
      setEditingTeam(null);
      setShowTeamForm(false);
    }
    setTeamFeedback({
      type: 'success',
      message: `Club "${target.nombre}" eliminado correctamente.`,
    });
    setTimeout(() => setTeamFeedback(null), 4000);
    onDataChanged();
  };

  const handleSavePlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim() || !validTeamId) return;
    if (editingPlayer) {
      const updatedPlayer: Player = {
        ...editingPlayer,
        nombre: pName.trim(),
        numero: pNumber,
        posicion: pPos,
        pieDominante: pFoot,
        estatura: pHeight,
        peso: pWeight,
        isStartingDefault: pStarter,
      };
      storageService.upsertPlayer(updatedPlayer);
    } else {
      const created: Player = {
        id: `p-${Date.now()}`,
        teamId: validTeamId,
        nombre: pName.trim(),
        numero: pNumber,
        posicion: pPos,
        nacionalidad: 'Colombiana',
        pieDominante: pFoot,
        estatura: pHeight,
        peso: pWeight,
        isStartingDefault: pStarter,
      };
      storageService.upsertPlayer(created);
    }
    setEditingPlayer(null);
    setShowPlayerForm(false);
    setPName('');
    onDataChanged();
  };

  const handleToggleStarter = (player: Player) => {
    storageService.upsertPlayer({...player, isStartingDefault: !player.isStartingDefault});
    onDataChanged();
  };

  const handleDeletePlayer = (playerId: string) => {
    storageService.deletePlayer(playerId);
    onDataChanged();
  };

  const handleExportCSV = () => {
    if (!activeTeam) return;
    const header = 'numero,nombre,posicion,nacionalidad,pieDominante,estatura,peso,titular\n';
    const rows = teamPlayers
      .map(
        (p) =>
          `${p.numero},"${p.nombre}",${p.posicion},${p.nacionalidad},${p.pieDominante},${p.estatura},${p.peso},${
            p.isStartingDefault ? 'SI' : 'NO'
          }`
      )
      .join('\n');
    const blob = new Blob([header + rows], {type: 'text/csv;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plantilla_${activeTeam.nombre.replace(/\s+/g, '_').toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Handlers: Catalog
  const handleAddCatalog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    const id = catName
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_');
    const created: EventCatalogItem = {
      id: `${id}_${Date.now().toString().slice(-4)}`,
      nombre: catName.trim(),
      categoria: catCategory,
      icon: 'Activity',
      color: catColor,
      requiereUbicacion: catLoc,
      requiereJugadorObjetivo: catTarget,
      modificaMarcador: false,
      sumaEstadisticas: true,
    };
    storageService.upsertCatalogItem(created);
    setCatName('');
    onDataChanged();
  };

  const handleDeleteCatalog = (id: string) => {
    storageService.deleteCatalogItem(id);
    onDataChanged();
  };

  // Handlers: Users
  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uName.trim() || !uEmail.trim() || !uPass) return;
    const created: User = {
      id: `user-${Date.now()}`,
      nombre: uName.trim(),
      correo: uEmail.trim().toLowerCase(),
      rol: uRole,
      organizacionId: 'org-1',
      contrasena: uPass,
    };
    storageService.saveUsers([...users, created]);
    setUName('');
    setUEmail('');
    setUPass('');
    onDataChanged();
  };

  const handleDeleteUser = (id: string) => {
    if (id === currentUser.id) return;
    storageService.saveUsers(users.filter((u) => u.id !== id));
    onDataChanged();
  };

  if (section === 'catalog') {
    return (
      <div className="bg-[#101726] border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-6">
        <div className="border-b border-slate-800 pb-4">
          <h2 className="text-base sm:text-lg font-display font-bold text-white flex items-center gap-2">
            <ListChecks className="w-5 h-5 text-indigo-400" />
            <span>Catálogo de Incidencias Tácticas</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Configura las acciones disponibles en el panel de captura y sus requisitos espaciales.
          </p>
        </div>

        {isAdmin && (
          <form
            onSubmit={handleAddCatalog}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 bg-[#090D16] border border-slate-800 p-4 rounded-xl items-end"
          >
            <div className="lg:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Nombre de incidencia</label>
              <input
                type="text"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Ej. Presión Alta Exitosa"
                className="w-full min-h-[42px] bg-[#101726] border border-slate-800 rounded-xl px-3 text-xs text-white"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Categoría</label>
              <select
                value={catCategory}
                onChange={(e) => setCatCategory(e.target.value as EventCategory)}
                className="w-full min-h-[42px] bg-[#101726] border border-slate-800 rounded-xl px-3 text-xs text-white"
              >
                <option value="attack">Ataque</option>
                <option value="defense">Defensa</option>
                <option value="discipline">Disciplina</option>
                <option value="goalkeeper">Portería</option>
                <option value="set_piece">Balón Parado</option>
                <option value="var">VAR</option>
              </select>
            </div>

            <div className="flex items-center gap-3 min-h-[42px]">
              <input
                type="color"
                value={catColor}
                onChange={(e) => setCatColor(e.target.value)}
                className="w-10 h-10 rounded-lg bg-transparent border border-slate-700 cursor-pointer"
              />
              <label className="text-xs text-slate-300 flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={catLoc}
                  onChange={(e) => setCatLoc(e.target.checked)}
                />
                Cancha
              </label>
              <label className="text-xs text-slate-300 flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={catTarget}
                  onChange={(e) => setCatTarget(e.target.checked)}
                />
                Receptor
              </label>
            </div>

            <button
              type="submit"
              className="lg:col-span-2 min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar Incidencia</span>
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {catalog.map((item) => (
            <div
              key={item.id}
              className="bg-[#090D16] border border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{backgroundColor: item.color}}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{item.nombre}</p>
                  <p className="text-[11px] text-slate-400">
                    {item.categoria}
                    {item.requiereUbicacion ? ' · Mapa' : ''}
                    {item.requiereJugadorObjetivo ? ' · Receptor' : ''}
                  </p>
                </div>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleDeleteCatalog(item.id)}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                  aria-label={`Eliminar ${item.nombre}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'users') {
    return (
      <div className="bg-[#101726] border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-6">
        <div className="border-b border-slate-800 pb-4">
          <h2 className="text-base sm:text-lg font-display font-bold text-white flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-indigo-400" />
            <span>Gestión de Usuarios y Roles</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Control de acceso para analistas, editores, administradores e invitados.
          </p>
        </div>

        <form
          onSubmit={handleAddUser}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-[#090D16] border border-slate-800 p-4 rounded-xl items-end"
        >
          <div>
            <label className="block text-xs text-slate-400 mb-1">Nombre</label>
            <input
              type="text"
              value={uName}
              onChange={(e) => setUName(e.target.value)}
              placeholder="Nombre completo"
              className="w-full min-h-[42px] bg-[#101726] border border-slate-800 rounded-xl px-3 text-xs text-white"
              required
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Correo</label>
            <input
              type="email"
              value={uEmail}
              onChange={(e) => setUEmail(e.target.value)}
              placeholder="correo@club.com"
              className="w-full min-h-[42px] bg-[#101726] border border-slate-800 rounded-xl px-3 text-xs text-white"
              required
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Rol</label>
            <select
              value={uRole}
              onChange={(e) => setURole(e.target.value as UserRole)}
              className="w-full min-h-[42px] bg-[#101726] border border-slate-800 rounded-xl px-3 text-xs text-white"
            >
              <option value="Administrador">Administrador</option>
              <option value="Analista">Analista</option>
              <option value="Editor">Editor</option>
              <option value="Invitado">Invitado</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Contraseña</label>
            <input
              type="password"
              value={uPass}
              onChange={(e) => setUPass(e.target.value)}
              placeholder="Contraseña"
              className="w-full min-h-[42px] bg-[#101726] border border-slate-800 rounded-xl px-3 text-xs text-white"
              required
            />
          </div>
          <button
            type="submit"
            className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Crear Usuario</span>
          </button>
        </form>

        <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-[#090D16]">
          {users.map((u) => (
            <div key={u.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-white truncate">{u.nombre}</p>
                <p className="text-slate-400 truncate">
                  {u.correo} · <span className="text-indigo-300">{u.rol}</span>
                </p>
              </div>
              {u.id !== currentUser.id && (
                <button
                  type="button"
                  onClick={() => handleDeleteUser(u.id)}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                  aria-label={`Eliminar a ${u.nombre}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#101726] border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-base sm:text-lg font-display font-bold text-white">
            Gestión de Partidos y Plantillas
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Administra encuentros, clubes, cuerpos técnicos y carga masiva de jugadores en CSV.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setMatchSubTab('history');
              onSectionChange?.('matches');
            }}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              matchSubTab === 'history' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Partidos</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMatchSubTab('teams');
              onSectionChange?.('teams');
            }}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              matchSubTab === 'teams' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Equipos y Plantillas</span>
          </button>
        </div>
      </div>

      {matchSubTab === 'history' ? (
        <div className="space-y-4">
          {isAdmin && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowHistoryImporter((prev) => !prev);
                  setShowNewMatch(false);
                }}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer border ${
                  showHistoryImporter
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-emerald-950/60 border-emerald-700/70 hover:bg-emerald-900/50 text-emerald-200'
                }`}
              >
                <Camera className="w-4 h-4" />
                <span>
                  {showHistoryImporter ? 'Cerrar Importador' : 'Importar Planilla (Imagen / CSV)'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowNewMatch((prev) => !prev);
                  setShowHistoryImporter(false);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{showNewMatch ? 'Cerrar Formulario' : 'Programar Nuevo Partido'}</span>
              </button>
            </div>
          )}

          {matchFeedback && (
            <div className="rounded-xl bg-emerald-950/60 border border-emerald-700/60 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center justify-between gap-2">
              <span>{matchFeedback}</span>
              <button
                type="button"
                onClick={() => setMatchFeedback('')}
                className="text-emerald-300 hover:text-white cursor-pointer"
                aria-label="Cerrar aviso"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {showHistoryImporter && isAdmin && (
            <MatchSheetImporter
              teams={teams}
              activeTeam={activeTeam}
              defaultContext="matches"
              onClose={() => setShowHistoryImporter(false)}
              onTeamSaved={(teamId, msg) => {
                setSelectedTeamId(teamId);
                setMatchFeedback(msg);
                setShowHistoryImporter(false);
                setTimeout(() => setMatchFeedback(''), 5000);
                onDataChanged();
              }}
              onMatchCreated={(match, openCapture, msg) => {
                setMatchFeedback(msg);
                setShowHistoryImporter(false);
                setTimeout(() => setMatchFeedback(''), 5000);
                onDataChanged();
                onMatchSelected(match, openCapture ? 'capture' : undefined);
              }}
            />
          )}

          {showNewMatch && isAdmin && (
            <form
              onSubmit={handleCreateMatch}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-[#090D16] border border-slate-800 p-4 rounded-xl items-end"
            >
              <div>
                <label className="block text-xs text-slate-400 mb-1">Equipo Local</label>
                <select
                  value={effectiveLocalId}
                  onChange={(e) => setNewLocalId(e.target.value)}
                  className="w-full min-h-[42px] bg-[#101726] border border-slate-800 rounded-xl px-3 text-xs text-white"
                >
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Equipo Visitante</label>
                <select
                  value={effectiveVisitorId}
                  onChange={(e) => setNewVisitorId(e.target.value)}
                  className="w-full min-h-[42px] bg-[#101726] border border-slate-800 rounded-xl px-3 text-xs text-white"
                >
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Fecha</label>
                <input
                  type="date"
                  value={newFecha}
                  onChange={(e) => setNewFecha(e.target.value)}
                  className="w-full min-h-[42px] bg-[#101726] border border-slate-800 rounded-xl px-3 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Estadio</label>
                <input
                  type="text"
                  value={newEstadio}
                  onChange={(e) => setNewEstadio(e.target.value)}
                  className="w-full min-h-[42px] bg-[#101726] border border-slate-800 rounded-xl px-3 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
              >
                Crear y Activar
              </button>
            </form>
          )}

          {(() => {
            const activeMatches = matches.filter((m) => m.estado !== 'finished');
            const finishedMatches = matches.filter((m) => m.estado === 'finished');
            const canArchive = currentUserRole !== 'Invitado';

            return (
              <div className="space-y-6">
                {/* Active and Scheduled Matches */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-display font-bold text-white">
                      Partidos en Curso y Programados ({activeMatches.length})
                    </h3>
                  </div>

                  {activeMatches.length === 0 ? (
                    <div className="rounded-2xl border border-slate-800 bg-[#090D16] p-5 text-center space-y-2">
                      <p className="text-xs text-slate-400">
                        No hay partidos activos en este momento. Todos los encuentros han sido archivados.
                      </p>
                      {isAdmin && !showNewMatch && (
                        <button
                          type="button"
                          onClick={() => setShowNewMatch(true)}
                          className="min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Programar Nuevo Partido</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {activeMatches.map((m) => {
                        const local = teams.find((t) => t.id === m.localTeamId);
                        const visitor = teams.find((t) => t.id === m.visitorTeamId);
                        const isActive = m.id === activeMatchId;
                        return (
                          <div
                            key={m.id}
                            className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                              isActive
                                ? 'bg-[#151F35] border-indigo-500'
                                : 'bg-[#090D16] border-slate-800'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="text-xs text-slate-400">
                                  {m.fecha} · {m.hora} · {m.estadio}
                                </p>
                                <p className="text-sm sm:text-base font-display font-bold text-white mt-1 tabular-nums">
                                  {local?.nombre || 'Local'} {m.golesLocal} - {m.golesVisitante}{' '}
                                  {visitor?.nombre || 'Visitante'}
                                </p>
                              </div>
                              <span className="text-xs font-medium text-emerald-400 shrink-0">
                                {m.estado === 'live' ? 'En vivo' : 'Programado'}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onMatchSelected(m, 'capture')}
                                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                                    isActive
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{isActive ? 'Partido Activo' : 'Abrir Partido'}</span>
                                </button>

                                {canArchive && onFinishMatch && (
                                  <button
                                    type="button"
                                    onClick={() => onFinishMatch(m.id)}
                                    className="min-h-[40px] px-3 rounded-xl border border-rose-800/70 bg-rose-950/40 hover:bg-rose-900/50 text-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Flag className="w-3.5 h-3.5" />
                                    <span>Finalizar y Archivar</span>
                                  </button>
                                )}
                              </div>

                              {isAdmin && matches.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMatch(m.id)}
                                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                                  aria-label="Eliminar partido"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Archived Finished Matches List */}
                <div className="space-y-3 pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-display font-bold text-white flex items-center gap-2">
                      <Archive className="w-4 h-4 text-slate-400" />
                      <span>Archivo de Partidos Terminados ({finishedMatches.length})</span>
                    </h3>
                  </div>

                  {finishedMatches.length === 0 ? (
                    <div className="rounded-2xl border border-slate-800 bg-[#090D16] px-4 py-6 text-center text-xs text-slate-400">
                      Aún no hay partidos archivados. Al finalizar un encuentro quedará registrado aquí como Terminado.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800 rounded-2xl border border-slate-800 bg-[#090D16]">
                      {finishedMatches.map((m) => {
                        const local = teams.find((t) => t.id === m.localTeamId);
                        const visitor = teams.find((t) => t.id === m.visitorTeamId);
                        const isActive = m.id === activeMatchId;
                        const mEvents = storageService.getEvents(m.id);
                        const locCorners = getTeamCornerBreakdown(mEvents, m.localTeamId).total;
                        const visCorners = getTeamCornerBreakdown(mEvents, m.visitorTeamId).total;
                        const possL = Number(m.possessionLocalSeconds || 0);
                        const possV = Number(m.possessionVisitorSeconds || 0);
                        const possTotal = possL + possV;
                        const pctL = possTotal > 0 ? Math.round((possL / possTotal) * 100) : null;

                        return (
                          <div
                            key={m.id}
                            className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              isActive ? 'bg-[#151F35]/70' : ''
                            }`}
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  Terminado
                                </span>
                                <span className="text-slate-600" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-slate-400">
                                  {m.fecha} · {m.hora} · {m.estadio}
                                </span>
                              </div>
                              <p className="text-sm sm:text-base font-display font-bold text-white tabular-nums">
                                {local?.nombre || 'Local'} {m.golesLocal} - {m.golesVisitante}{' '}
                                {visitor?.nombre || 'Visitante'}
                              </p>
                              <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                                Córners: {locCorners} - {visCorners}
                                {pctL !== null ? ` · Posesión: ${pctL}% - ${100 - pctL}%` : ''}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => onMatchSelected(m, 'stats')}
                                className="min-h-[40px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                              >
                                <BarChart3 className="w-3.5 h-3.5" />
                                <span>Ver Stats</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onMatchSelected(m, 'capture')}
                                className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                                  isActive
                                    ? 'bg-slate-700 text-white'
                                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                                }`}
                              >
                                {isActive ? 'En Pantalla' : 'Ver Acta'}
                              </button>
                              {isAdmin && matches.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMatch(m.id)}
                                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                                  aria-label="Eliminar partido archivado"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      ) : (
        <div className="space-y-4">
          {teamFeedback && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 border ${
                teamFeedback.type === 'error'
                  ? 'bg-rose-950/60 border-rose-800/70 text-rose-200'
                  : 'bg-emerald-950/60 border-emerald-700/60 text-emerald-200'
              }`}
            >
              <span>{teamFeedback.message}</span>
              <button
                type="button"
                onClick={() => setTeamFeedback(null)}
                className="opacity-75 hover:opacity-100 cursor-pointer"
                aria-label="Cerrar mensaje"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Team Directory (Create / Read / Update / Delete) */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Shield className="w-4 h-4 text-indigo-400" />
                  <span className="tabular-nums">Equipos Registrados ({teams.length})</span>
                </h3>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      if (showTeamForm && !editingTeam) {
                        setShowTeamForm(false);
                      } else {
                        openCreateTeamForm();
                      }
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {showTeamForm && !editingTeam ? (
                      <>
                        <X className="w-3.5 h-3.5" />
                        <span>Cerrar</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Nuevo Equipo</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Search bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={teamSearch}
                  onChange={(e) => setTeamSearch(e.target.value)}
                  placeholder="Buscar equipo, ciudad, categoría o DT..."
                  className="w-full min-h-[40px] bg-[#090D16] border border-slate-800 focus:border-indigo-500 rounded-xl pl-9 pr-8 text-xs text-white placeholder:text-slate-500 focus:outline-none"
                />
                {teamSearch && (
                  <button
                    type="button"
                    onClick={() => setTeamSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1 cursor-pointer"
                    aria-label="Limpiar búsqueda"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Create / Edit Team Form */}
              {showTeamForm && isAdmin && (
                <form
                  onSubmit={handleSaveTeam}
                  className="bg-[#090D16] border border-indigo-500/60 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
                    <h4 className="text-xs font-display font-bold text-white">
                      {editingTeam ? `Editar Equipo: ${editingTeam.nombre}` : 'Registrar Nuevo Equipo'}
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setShowTeamForm(false);
                        setEditingTeam(null);
                      }}
                      className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer"
                      aria-label="Cerrar formulario de equipo"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-8">
                      <label className="block text-[11px] text-slate-400 mb-1">Nombre del club *</label>
                      <input
                        type="text"
                        value={teamName}
                        onChange={(e) => setTeamName(e.target.value)}
                        placeholder="Ej. Atlético Nacional"
                        maxLength={100}
                        className="w-full min-h-[40px] bg-[#101726] border border-slate-800 focus:border-indigo-500 rounded-lg px-3 text-xs text-white focus:outline-none"
                        required
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[11px] text-slate-400 mb-1">Siglas / Escudo</label>
                      <input
                        type="text"
                        value={teamCrest}
                        onChange={(e) => setTeamCrest(e.target.value.toUpperCase())}
                        placeholder="AN"
                        maxLength={6}
                        className="w-full min-h-[40px] bg-[#101726] border border-slate-800 focus:border-indigo-500 rounded-lg px-3 text-xs font-mono uppercase text-white focus:outline-none"
                      />
                    </div>

                    <div className="col-span-6">
                      <label className="block text-[11px] text-slate-400 mb-1">Ciudad</label>
                      <input
                        type="text"
                        value={teamCity}
                        onChange={(e) => setTeamCity(e.target.value)}
                        placeholder="Medellín"
                        maxLength={80}
                        className="w-full min-h-[40px] bg-[#101726] border border-slate-800 focus:border-indigo-500 rounded-lg px-3 text-xs text-white focus:outline-none"
                      />
                    </div>
                    <div className="col-span-6">
                      <label className="block text-[11px] text-slate-400 mb-1">Categoría</label>
                      <input
                        type="text"
                        value={teamCategory}
                        onChange={(e) => setTeamCategory(e.target.value)}
                        placeholder="Profesional A"
                        maxLength={80}
                        className="w-full min-h-[40px] bg-[#101726] border border-slate-800 focus:border-indigo-500 rounded-lg px-3 text-xs text-white focus:outline-none"
                      />
                    </div>

                    <div className="col-span-12">
                      <label className="block text-[11px] text-slate-400 mb-1">Director Técnico (DT)</label>
                      <input
                        type="text"
                        value={teamCoach}
                        onChange={(e) => setTeamCoach(e.target.value)}
                        placeholder="Nombre del entrenador principal"
                        maxLength={100}
                        className="w-full min-h-[40px] bg-[#101726] border border-slate-800 focus:border-indigo-500 rounded-lg px-3 text-xs text-white focus:outline-none"
                      />
                    </div>

                    <div className="col-span-6">
                      <label className="block text-[11px] text-slate-400 mb-1">Asistente técnico</label>
                      <input
                        type="text"
                        value={teamAssistant}
                        onChange={(e) => setTeamAssistant(e.target.value)}
                        placeholder="Opcional"
                        maxLength={100}
                        className="w-full min-h-[40px] bg-[#101726] border border-slate-800 focus:border-indigo-500 rounded-lg px-3 text-xs text-white focus:outline-none"
                      />
                    </div>
                    <div className="col-span-6">
                      <label className="block text-[11px] text-slate-400 mb-1">Preparador físico</label>
                      <input
                        type="text"
                        value={teamFitnessCoach}
                        onChange={(e) => setTeamFitnessCoach(e.target.value)}
                        placeholder="Opcional"
                        maxLength={100}
                        className="w-full min-h-[40px] bg-[#101726] border border-slate-800 focus:border-indigo-500 rounded-lg px-3 text-xs text-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] text-slate-400">Color del uniforme</label>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {teamColor.toUpperCase()}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {TEAM_COLOR_PRESETS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setTeamColor(hex)}
                          className={`w-7 h-7 rounded-lg border cursor-pointer transition-transform ${
                            teamColor.toLowerCase() === hex
                              ? 'border-white scale-110'
                              : 'border-slate-700 hover:scale-105'
                          }`}
                          style={{backgroundColor: hex}}
                          aria-label={`Color ${hex}`}
                        />
                      ))}
                      <input
                        type="color"
                        value={teamColor}
                        onChange={(e) => setTeamColor(e.target.value)}
                        className="w-8 h-7 rounded-lg bg-transparent border border-slate-700 cursor-pointer ml-auto"
                        aria-label="Elegir color personalizado"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setShowTeamForm(false);
                        setEditingTeam(null);
                      }}
                      className="min-h-[40px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      {editingTeam ? 'Guardar Cambios' : 'Crear Equipo'}
                    </button>
                  </div>
                </form>
              )}

              {/* Club List */}
              {filteredTeams.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-[#090D16] p-5 text-center text-xs text-slate-400">
                  No hay clubes que coincidan con "{teamSearch}".
                </div>
              ) : (
                <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                  {filteredTeams.map((t) => {
                    const pCount = allPlayers.filter((p) => p.teamId === t.id).length;
                    const mCount = matches.filter(
                      (m) => m.localTeamId === t.id || m.visitorTeamId === t.id
                    ).length;
                    const selected = validTeamId === t.id;
                    return (
                      <div
                        key={t.id}
                        className={`rounded-xl border transition-colors flex items-center justify-between gap-2 p-3 ${
                          selected
                            ? 'bg-[#151F35] border-indigo-500'
                            : 'bg-[#090D16] border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedTeamId(t.id)}
                          className="flex-1 min-w-0 text-left flex items-center gap-3 cursor-pointer min-h-[44px]"
                        >
                          <span
                            className="w-9 h-9 rounded-lg flex items-center justify-center font-display font-bold text-xs text-white shrink-0 border border-white/10"
                            style={{backgroundColor: t.colorUniforme || '#6366f1'}}
                          >
                            {t.escudo || t.nombre.slice(0, 2).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">{t.nombre}</p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {t.ciudad} · {t.categoria} · DT {t.entrenador}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                              {pCount} jug. · {mCount} part.
                            </p>
                          </div>
                        </button>

                        {isAdmin && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditTeamForm(t)}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-indigo-300 hover:bg-slate-800/80 cursor-pointer"
                              aria-label={`Editar equipo ${t.nombre}`}
                              title="Editar equipo"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTeam(t)}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800/80 cursor-pointer"
                              aria-label={`Eliminar equipo ${t.nombre}`}
                              title="Eliminar equipo"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active Club Details, Roster & Imports */}
            <div className="lg:col-span-7 space-y-4">
              {activeTeam && (
                <div className="bg-[#090D16] border border-slate-800 rounded-2xl p-4 space-y-4">
                  <div className="flex flex-col gap-3 pb-3 border-b border-slate-800">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-11 h-11 rounded-xl flex items-center justify-center font-display font-bold text-sm text-white shrink-0 border border-white/15"
                          style={{backgroundColor: activeTeam.colorUniforme || '#6366f1'}}
                        >
                          {activeTeam.escudo || activeTeam.nombre.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-base font-display font-bold text-white truncate tabular-nums">
                            {activeTeam.nombre} ({teamPlayers.length} jugadores)
                          </h3>
                          <p className="text-xs text-slate-400">
                            {activeTeam.ciudad} · {activeTeam.categoria} · DT: {activeTeam.entrenador}
                          </p>
                          {(activeTeam.asistente || activeTeam.preparador) && (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {activeTeam.asistente ? `AT: ${activeTeam.asistente}` : ''}
                              {activeTeam.asistente && activeTeam.preparador ? ' · ' : ''}
                              {activeTeam.preparador ? `PF: ${activeTeam.preparador}` : ''}
                            </p>
                          )}
                        </div>
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditTeamForm(activeTeam)}
                            className="min-h-[38px] px-3 rounded-xl border border-slate-700 bg-[#101726] hover:bg-slate-800 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5 text-indigo-400" />
                            <span>Editar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTeam(activeTeam)}
                            className="min-h-[38px] px-2.5 rounded-xl border border-rose-900/60 bg-rose-950/30 hover:bg-rose-900/40 text-xs font-semibold text-rose-300 flex items-center gap-1 cursor-pointer"
                            aria-label={`Eliminar ${activeTeam.nombre}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleExportCSV}
                        className="min-h-[40px] px-3 rounded-xl border border-slate-700 bg-[#101726] hover:bg-slate-800 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> CSV
                      </button>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => setShowTeamImporter((prev) => !prev)}
                            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                              showTeamImporter
                                ? 'bg-emerald-600 border-emerald-500 text-white'
                                : 'border-emerald-700/70 bg-emerald-950/50 hover:bg-emerald-900/50 text-emerald-200'
                            }`}
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {showTeamImporter ? 'Cerrar Importador' : 'Importar Imagen / CSV'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPlayer(null);
                              setPName('');
                              setShowPlayerForm(!showPlayerForm);
                            }}
                            className="min-h-[40px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" /> Jugador
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                {showTeamImporter && isAdmin && (
                  <MatchSheetImporter
                    teams={teams}
                    activeTeam={activeTeam}
                    defaultContext="teams"
                    onClose={() => setShowTeamImporter(false)}
                    onTeamSaved={(teamId, msg) => {
                      setSelectedTeamId(teamId);
                      setCsvFeedback(msg);
                      setShowTeamImporter(false);
                      setTimeout(() => setCsvFeedback(''), 5000);
                      onDataChanged();
                    }}
                    onMatchCreated={(match, openCapture, msg) => {
                      setCsvFeedback(msg);
                      setShowTeamImporter(false);
                      setTimeout(() => setCsvFeedback(''), 5000);
                      onDataChanged();
                      if (openCapture) {
                        onMatchSelected(match, 'capture');
                      }
                    }}
                  />
                )}

                {csvFeedback && (
                  <div className="rounded-xl bg-emerald-950/60 border border-emerald-700/60 px-3.5 py-2 text-xs text-emerald-200">
                    {csvFeedback}
                  </div>
                )}

                {showPlayerForm && isAdmin && (
                  <form
                    onSubmit={handleSavePlayer}
                    className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#101726] border border-slate-800 p-4 rounded-xl"
                  >
                    <div className="col-span-2">
                      <label className="block text-xs text-slate-400 mb-1">Nombre</label>
                      <input
                        type="text"
                        value={pName}
                        onChange={(e) => setPName(e.target.value)}
                        placeholder="Nombre completo"
                        className="w-full min-h-[40px] bg-[#090D16] border border-slate-800 rounded-lg px-3 text-xs text-white"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Dorsal</label>
                      <input
                        type="number"
                        value={pNumber}
                        onChange={(e) => setPNumber(Number(e.target.value))}
                        className="w-full min-h-[40px] bg-[#090D16] border border-slate-800 rounded-lg px-3 text-xs text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Posición</label>
                      <select
                        value={pPos}
                        onChange={(e) => setPPos(e.target.value as PlayerPosition)}
                        className="w-full min-h-[40px] bg-[#090D16] border border-slate-800 rounded-lg px-3 text-xs text-white"
                      >
                        <option value="POR">POR</option>
                        <option value="DEF">DEF</option>
                        <option value="MED">MED</option>
                        <option value="DEL">DEL</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Pie</label>
                      <select
                        value={pFoot}
                        onChange={(e) => setPFoot(e.target.value as typeof pFoot)}
                        className="w-full min-h-[40px] bg-[#090D16] border border-slate-800 rounded-lg px-3 text-xs text-white"
                      >
                        <option value="Derecho">Derecho</option>
                        <option value="Izquierdo">Izquierdo</option>
                        <option value="Ambos">Ambos</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Estatura (cm)</label>
                      <input
                        type="number"
                        value={pHeight}
                        onChange={(e) => setPHeight(Number(e.target.value))}
                        className="w-full min-h-[40px] bg-[#090D16] border border-slate-800 rounded-lg px-3 text-xs text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Peso (kg)</label>
                      <input
                        type="number"
                        value={pWeight}
                        onChange={(e) => setPWeight(Number(e.target.value))}
                        className="w-full min-h-[40px] bg-[#090D16] border border-slate-800 rounded-lg px-3 text-xs text-white font-mono"
                      />
                    </div>
                    <div className="flex items-end">
                      <label className="min-h-[40px] flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pStarter}
                          onChange={(e) => setPStarter(e.target.checked)}
                        />
                        Titular
                      </label>
                    </div>
                    <div className="col-span-2 sm:col-span-4 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowPlayerForm(false)}
                        className="min-h-[40px] px-3.5 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="min-h-[40px] px-4 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        {editingPlayer ? 'Actualizar' : 'Agregar Jugador'}
                      </button>
                    </div>
                  </form>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[460px] overflow-y-auto pr-1">
                  {teamPlayers.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl bg-[#101726] border border-slate-800 p-3 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center font-mono text-xs font-bold text-white shrink-0 tabular-nums">
                          {p.numero}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{p.nombre}</p>
                          <p className="text-[11px] text-slate-400">
                            {p.posicion} · {p.pieDominante} · {p.estatura}cm
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isAdmin ? (
                          <button
                            type="button"
                            onClick={() => handleToggleStarter(p)}
                            className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                              p.isStartingDefault
                                ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {p.isStartingDefault ? 'Titular' : 'Sup.'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {p.isStartingDefault ? 'Titular' : 'Suplente'}
                          </span>
                        )}
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPlayer(p);
                                setPName(p.nombre);
                                setPNumber(p.numero);
                                setPPos(p.posicion);
                                setPFoot(p.pieDominante);
                                setPHeight(p.estatura);
                                setPWeight(p.peso);
                                setPStarter(Boolean(p.isStartingDefault));
                                setShowPlayerForm(true);
                              }}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-indigo-400 cursor-pointer"
                              aria-label={`Editar ${p.nombre}`}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePlayer(p.id)}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                              aria-label={`Eliminar ${p.nombre}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        </div>
      )}

      {/* Delete Team Confirmation Dialog */}
      {confirmDeleteTeam && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setConfirmDeleteTeam(null)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#101726] border border-slate-800 p-6 pb-8 sm:pb-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-display font-bold text-white">
                  Eliminar equipo
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  {confirmDeleteTeam.nombre} ({confirmDeleteTeam.ciudad})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDeleteTeam(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(() => {
              const linkedCount = matches.filter(
                (m) =>
                  m.localTeamId === confirmDeleteTeam.id ||
                  m.visitorTeamId === confirmDeleteTeam.id
              ).length;
              const rosterCount = allPlayers.filter(
                (p) => p.teamId === confirmDeleteTeam.id
              ).length;
              const blockedByMin = teams.length <= 2;
              const blockedByMatches = linkedCount > 0;

              if (blockedByMin || blockedByMatches) {
                return (
                  <>
                    <div className="rounded-xl bg-amber-950/50 border border-amber-700/60 p-3.5 text-xs text-amber-200 space-y-1.5">
                      {blockedByMatches ? (
                        <p>
                          Este club participa en <strong className="tabular-nums">{linkedCount}</strong> partido(s) registrado(s). Para evitar inconsistencias históricas, elimina primero sus partidos antes de borrar el equipo.
                        </p>
                      ) : (
                        <p>
                          La plataforma requiere al menos 2 equipos activos para crear encuentros. Crea otro equipo antes de eliminar este club.
                        </p>
                      )}
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTeam(null)}
                        className="min-h-[42px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
                      >
                        Entendido
                      </button>
                      {blockedByMatches && (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteTeam(null);
                            setMatchSubTab('history');
                            onSectionChange?.('matches');
                          }}
                          className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white cursor-pointer"
                        >
                          Ir a Partidos
                        </button>
                      )}
                    </div>
                  </>
                );
              }

              return (
                <>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    ¿Confirmas que deseas eliminar permanentemente a{' '}
                    <strong className="text-white">{confirmDeleteTeam.nombre}</strong>? También se eliminarán sus{' '}
                    <strong className="tabular-nums text-white">{rosterCount}</strong> jugador(es) asociado(s) en el navegador y en Firebase Firestore.
                  </p>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTeam(null)}
                      className="min-h-[42px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmDeleteTeam}
                      className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
                    >
                      Confirmar Eliminación
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
