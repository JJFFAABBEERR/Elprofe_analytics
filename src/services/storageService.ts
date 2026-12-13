import type {
  CalculatedMatchStats,
  EventCatalogItem,
  Lineup,
  Match,
  MatchEvent,
  Organization,
  Player,
  PlayerStats,
  SavedAIReport,
  Team,
  TeamStats,
  User,
} from '../types/analytics';
import {firebaseService} from './firebaseClient';

const KEYS = {
  ORGANIZATIONS: 'elprofe_organizations',
  USERS: 'elprofe_users',
  TEAMS: 'elprofe_teams',
  PLAYERS: 'elprofe_players',
  MATCHES: 'elprofe_matches',
  LINEUPS: 'elprofe_lineups',
  EVENTS: 'elprofe_events',
  CATALOG: 'elprofe_catalog',
  REPORTS: 'elprofe_reports',
  LOGGED_USER: 'elprofe_logged_in_user',
};

let activeFirebaseUid: string | null = null;
let onSyncErrorCallback: ((msg: string) => void) | null = null;

export function setActiveFirebaseUid(uid: string | null, onSyncError?: (msg: string) => void) {
  activeFirebaseUid = uid;
  onSyncErrorCallback = onSyncError || null;
}

function fireAndForgetFirestore(op: () => Promise<void>) {
  if (!activeFirebaseUid) return;
  op().catch((err) => {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Firebase sync error:', msg);
    if (onSyncErrorCallback) onSyncErrorCallback(msg);
  });
}

const SEED_ORG: Organization[] = [{id: 'org-1', nombre: 'LFP - Liga de Fútbol Pro'}];

const SEED_USERS: User[] = [
  {
    id: 'user-1',
    nombre: 'Prof. Juan Fernando',
    correo: 'jfcortez@unitecnica.net',
    rol: 'Super Administrador',
    organizacionId: 'org-1',
    contrasena: 'super123',
  },
  {
    id: 'user-2',
    nombre: 'Juan Administrador',
    correo: 'admin@elprofe.com',
    rol: 'Administrador',
    organizacionId: 'org-1',
    contrasena: 'admin123',
  },
  {
    id: 'user-3',
    nombre: 'Carlos Analista',
    correo: 'carlos@elprofe.com',
    rol: 'Analista',
    organizacionId: 'org-1',
    contrasena: 'carlos123',
  },
  {
    id: 'user-4',
    nombre: 'Sofía Editora',
    correo: 'editor@elprofe.com',
    rol: 'Editor',
    organizacionId: 'org-1',
    contrasena: 'editor123',
  },
  {
    id: 'user-5',
    nombre: 'Invitado Especial',
    correo: 'invitado@elprofe.com',
    rol: 'Invitado',
    organizacionId: 'org-1',
    contrasena: 'invitado123',
  },
];

const SEED_CATALOG: EventCatalogItem[] = [
  {id: 'gol', nombre: 'Gol', categoria: 'attack', icon: 'Goal', color: '#10B981', requiereUbicacion: true, requiereJugadorObjetivo: false, modificaMarcador: true, sumaEstadisticas: true, scoreEffect: 'auto'},
  {id: 'remate_arco', nombre: 'Remate al Arco', categoria: 'attack', icon: 'Target', color: '#3B82F6', requiereUbicacion: true, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'remate_fuera', nombre: 'Remate Fuera', categoria: 'attack', icon: 'TrendingUp', color: '#6B7280', requiereUbicacion: true, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'pase_completado', nombre: 'Pase Completado', categoria: 'attack', icon: 'Shuffle', color: '#34D399', requiereUbicacion: true, requiereJugadorObjetivo: true, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'pase_fallado', nombre: 'Pase Fallado', categoria: 'attack', icon: 'XCircle', color: '#EF4444', requiereUbicacion: true, requiereJugadorObjetivo: true, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'centro', nombre: 'Centro', categoria: 'attack', icon: 'Compass', color: '#8B5CF6', requiereUbicacion: true, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'regate', nombre: 'Regate', categoria: 'attack', icon: 'Zap', color: '#F59E0B', requiereUbicacion: true, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'asistencia', nombre: 'Asistencia', categoria: 'attack', icon: 'Award', color: '#10B981', requiereUbicacion: false, requiereJugadorObjetivo: true, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'recuperacion', nombre: 'Recuperación', categoria: 'defense', icon: 'ShieldAlert', color: '#10B981', requiereUbicacion: true, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'entrada', nombre: 'Entrada (Tackle)', categoria: 'defense', icon: 'GitCommit', color: '#2563EB', requiereUbicacion: true, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'intercepcion', nombre: 'Intercepción', categoria: 'defense', icon: 'Eye', color: '#8B5CF6', requiereUbicacion: true, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'despeje', nombre: 'Despeje', categoria: 'defense', icon: 'Shield', color: '#6B7280', requiereUbicacion: true, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'falta', nombre: 'Falta Cometida', categoria: 'discipline', icon: 'Flame', color: '#F59E0B', requiereUbicacion: true, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'tarjeta_amarilla', nombre: 'Tarjeta Amarilla', categoria: 'discipline', icon: 'AlertCircle', color: '#FBBF24', requiereUbicacion: false, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'tarjeta_roja', nombre: 'Tarjeta Roja', categoria: 'discipline', icon: 'Octagon', color: '#EF4444', requiereUbicacion: false, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'cambio', nombre: 'Cambio (Sustitución)', categoria: 'discipline', icon: 'RefreshCw', color: '#10B981', requiereUbicacion: false, requiereJugadorObjetivo: true, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'atajada', nombre: 'Atajada', categoria: 'goalkeeper', icon: 'Hand', color: '#10B981', requiereUbicacion: true, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'salida', nombre: 'Salida del Portero', categoria: 'goalkeeper', icon: 'CornerUpRight', color: '#2563EB', requiereUbicacion: true, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'corner', nombre: 'Tiro de Esquina', categoria: 'set_piece', icon: 'Flag', color: '#8B5CF6', requiereUbicacion: false, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'penal', nombre: 'Tiro Penal', categoria: 'set_piece', icon: 'Activity', color: '#EF4444', requiereUbicacion: false, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'tiro_libre', nombre: 'Tiro Libre', categoria: 'set_piece', icon: 'Wind', color: '#F59E0B', requiereUbicacion: true, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: true},
  {id: 'var_revision', nombre: 'Revisión VAR', categoria: 'var', icon: 'Tv', color: '#6366F1', requiereUbicacion: false, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: false},
  {id: 'var_confirmado', nombre: 'Decisión Confirmada', categoria: 'var', icon: 'CheckSquare', color: '#10B981', requiereUbicacion: false, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: false},
  {id: 'var_anulado', nombre: 'Decisión Anulada (Gol Cancelado)', categoria: 'var', icon: 'Slash', color: '#EF4444', requiereUbicacion: false, requiereJugadorObjetivo: false, modificaMarcador: false, sumaEstadisticas: false},
];

const SEED_TEAMS: Team[] = [
  {
    id: 'team-local',
    nombre: 'Real Profe FC',
    escudo: 'RP',
    ciudad: 'Medellín',
    categoria: 'Profesional A',
    entrenador: 'Juan Fernando Cortez',
    asistente: 'Mauricio Restrepo',
    preparador: 'Andrés Saldarriaga',
    colorUniforme: '#6366f1',
  },
  {
    id: 'team-visitor',
    nombre: 'Gladiadores de Cali',
    escudo: 'GC',
    ciudad: 'Cali',
    categoria: 'Profesional A',
    entrenador: 'Reinaldo Rueda',
    asistente: 'Alexis Mendoza',
    preparador: 'Carlos Velasco',
    colorUniforme: '#f59e0b',
  },
];

const SEED_PLAYERS: Player[] = [
  {id: 'p-loc-1', teamId: 'team-local', nombre: 'David Ospina', numero: 1, posicion: 'POR', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 183, peso: 80, isStartingDefault: true},
  {id: 'p-loc-2', teamId: 'team-local', nombre: 'Andrés Llinás', numero: 4, posicion: 'DEF', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 188, peso: 82, isStartingDefault: true},
  {id: 'p-loc-3', teamId: 'team-local', nombre: 'Pedro Franco', numero: 3, posicion: 'DEF', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 185, peso: 81, isStartingDefault: true},
  {id: 'p-loc-4', teamId: 'team-local', nombre: 'Frank Fabra', numero: 18, posicion: 'DEF', nacionalidad: 'Colombiana', pieDominante: 'Izquierdo', estatura: 174, peso: 78, isStartingDefault: true},
  {id: 'p-loc-5', teamId: 'team-local', nombre: 'Daniel Muñoz', numero: 21, posicion: 'DEF', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 180, peso: 74, isStartingDefault: true},
  {id: 'p-loc-6', teamId: 'team-local', nombre: 'Wilmar Barrios', numero: 5, posicion: 'MED', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 178, peso: 72, isStartingDefault: true},
  {id: 'p-loc-7', teamId: 'team-local', nombre: 'James Rodríguez', numero: 10, posicion: 'MED', nacionalidad: 'Colombiana', pieDominante: 'Izquierdo', estatura: 180, peso: 75, isStartingDefault: true},
  {id: 'p-loc-8', teamId: 'team-local', nombre: 'Juan F. Quintero', numero: 20, posicion: 'MED', nacionalidad: 'Colombiana', pieDominante: 'Izquierdo', estatura: 169, peso: 68, isStartingDefault: true},
  {id: 'p-loc-9', teamId: 'team-local', nombre: 'Luis Díaz', numero: 7, posicion: 'DEL', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 180, peso: 73, isStartingDefault: true},
  {id: 'p-loc-10', teamId: 'team-local', nombre: 'Jhon Durán', numero: 9, posicion: 'DEL', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 185, peso: 80, isStartingDefault: true},
  {id: 'p-loc-11', teamId: 'team-local', nombre: 'Miguel Borja', numero: 19, posicion: 'DEL', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 183, peso: 85, isStartingDefault: true},
  {id: 'p-loc-12', teamId: 'team-local', nombre: 'Álvaro Montero', numero: 12, posicion: 'POR', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 196, peso: 90, isStartingDefault: false},
  {id: 'p-loc-13', teamId: 'team-local', nombre: 'Mateus Uribe', numero: 15, posicion: 'MED', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 182, peso: 78, isStartingDefault: false},
  {id: 'p-loc-14', teamId: 'team-local', nombre: 'Yáser Asprilla', numero: 22, posicion: 'MED', nacionalidad: 'Colombiana', pieDominante: 'Izquierdo', estatura: 176, peso: 70, isStartingDefault: false},
  {id: 'p-loc-15', teamId: 'team-local', nombre: 'Rafael S. Borré', numero: 14, posicion: 'DEL', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 174, peso: 70, isStartingDefault: false},

  {id: 'p-vis-1', teamId: 'team-visitor', nombre: 'Camilo Vargas', numero: 12, posicion: 'POR', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 185, peso: 82, isStartingDefault: true},
  {id: 'p-vis-2', teamId: 'team-visitor', nombre: 'Davinson Sánchez', numero: 23, posicion: 'DEF', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 187, peso: 83, isStartingDefault: true},
  {id: 'p-vis-3', teamId: 'team-visitor', nombre: 'Carlos Cuesta', numero: 2, posicion: 'DEF', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 180, peso: 73, isStartingDefault: true},
  {id: 'p-vis-4', teamId: 'team-visitor', nombre: 'Johan Mojica', numero: 17, posicion: 'DEF', nacionalidad: 'Colombiana', pieDominante: 'Izquierdo', estatura: 185, peso: 77, isStartingDefault: true},
  {id: 'p-vis-5', teamId: 'team-visitor', nombre: 'Santiago Arias', numero: 4, posicion: 'DEF', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 177, peso: 72, isStartingDefault: true},
  {id: 'p-vis-6', teamId: 'team-visitor', nombre: 'Matías Uribe', numero: 8, posicion: 'MED', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 180, peso: 75, isStartingDefault: true},
  {id: 'p-vis-7', teamId: 'team-visitor', nombre: 'Jhon Arias', numero: 11, posicion: 'MED', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 168, peso: 67, isStartingDefault: true},
  {id: 'p-vis-8', teamId: 'team-visitor', nombre: 'Richard Ríos', numero: 6, posicion: 'MED', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 185, peso: 79, isStartingDefault: true},
  {id: 'p-vis-9', teamId: 'team-visitor', nombre: 'Jhon Córdoba', numero: 19, posicion: 'DEL', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 188, peso: 84, isStartingDefault: true},
  {id: 'p-vis-10', teamId: 'team-visitor', nombre: 'Luis Sinisterra', numero: 18, posicion: 'DEL', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 172, peso: 71, isStartingDefault: true},
  {id: 'p-vis-11', teamId: 'team-visitor', nombre: 'Roger Martínez', numero: 9, posicion: 'DEL', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 180, peso: 79, isStartingDefault: true},
  {id: 'p-vis-12', teamId: 'team-visitor', nombre: 'Devis Vásquez', numero: 1, posicion: 'POR', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 195, peso: 88, isStartingDefault: false},
  {id: 'p-vis-13', teamId: 'team-visitor', nombre: 'Yerry Mina', numero: 13, posicion: 'DEF', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 195, peso: 90, isStartingDefault: false},
  {id: 'p-vis-14', teamId: 'team-visitor', nombre: 'Jefferson Lerma', numero: 16, posicion: 'MED', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 179, peso: 78, isStartingDefault: false},
  {id: 'p-vis-15', teamId: 'team-visitor', nombre: 'Mateo Cassierra', numero: 20, posicion: 'DEL', nacionalidad: 'Colombiana', pieDominante: 'Derecho', estatura: 186, peso: 79, isStartingDefault: false},
];

const SEED_MATCH: Match = {
  id: 'match-1',
  localTeamId: 'team-local',
  visitorTeamId: 'team-visitor',
  competitionId: 'comp-1',
  seasonId: 'season-1',
  roundId: 'round-final',
  fecha: '2026-07-20',
  hora: '19:30',
  estadio: 'Atanasio Girardot',
  estado: 'live',
  clima: 'Despejado, 24°C',
  arbitros: ['Wilmar Roldán', 'Alexander Guzmán', 'Miguel Roldán'],
  golesLocal: 2,
  golesVisitante: 1,
  possessionLocalSeconds: 1620,
  possessionVisitorSeconds: 1380,
  currentPeriod: 2,
  periodDuration: 45,
};

const SEED_LINEUPS: Lineup[] = [
  {
    id: 'lineup-local',
    matchId: 'match-1',
    teamId: 'team-local',
    players: SEED_PLAYERS.filter((p) => p.teamId === 'team-local').map((p) => ({
      playerId: p.id,
      isStarting: Boolean(p.isStartingDefault),
      number: p.numero,
      position: p.posicion,
    })),
  },
  {
    id: 'lineup-visitor',
    matchId: 'match-1',
    teamId: 'team-visitor',
    players: SEED_PLAYERS.filter((p) => p.teamId === 'team-visitor').map((p) => ({
      playerId: p.id,
      isStarting: Boolean(p.isStartingDefault),
      number: p.numero,
      position: p.posicion,
    })),
  },
];

const SEED_EVENTS: MatchEvent[] = [
  {id: 'ev-1', matchId: 'match-1', teamId: 'team-local', playerId: 'p-loc-7', minuto: 3, segundo: 42, periodo: 1, tipo: 'pase_completado', resultado: 'exito', x: 45, y: 52, jugadorRelacionadoId: 'p-loc-9', createdAt: new Date(Date.now() - 3600000).toISOString()},
  {id: 'ev-2', matchId: 'match-1', teamId: 'team-local', playerId: 'p-loc-9', minuto: 4, segundo: 10, periodo: 1, tipo: 'regate', resultado: 'exito', x: 65, y: 30, createdAt: new Date(Date.now() - 3550000).toISOString()},
  {id: 'ev-3', matchId: 'match-1', teamId: 'team-local', playerId: 'p-loc-9', minuto: 4, segundo: 15, periodo: 1, tipo: 'centro', resultado: 'exito', x: 82, y: 20, createdAt: new Date(Date.now() - 3540000).toISOString()},
  {id: 'ev-4', matchId: 'match-1', teamId: 'team-local', playerId: 'p-loc-10', minuto: 4, segundo: 17, periodo: 1, tipo: 'gol', resultado: 'exito', x: 91, y: 48, jugadorRelacionadoId: 'p-loc-9', notas: 'Gol de cabeza tras centro perfecto', createdAt: new Date(Date.now() - 3530000).toISOString()},
  {id: 'ev-5', matchId: 'match-1', teamId: 'team-visitor', playerId: 'p-vis-8', minuto: 12, segundo: 5, periodo: 1, tipo: 'pase_completado', resultado: 'exito', x: 40, y: 60, jugadorRelacionadoId: 'p-vis-7', createdAt: new Date(Date.now() - 3200000).toISOString()},
  {id: 'ev-6', matchId: 'match-1', teamId: 'team-visitor', playerId: 'p-vis-7', minuto: 12, segundo: 12, periodo: 1, tipo: 'remate_arco', resultado: 'exito', x: 75, y: 35, createdAt: new Date(Date.now() - 3180000).toISOString()},
  {id: 'ev-7', matchId: 'match-1', teamId: 'team-local', playerId: 'p-loc-1', minuto: 12, segundo: 14, periodo: 1, tipo: 'atajada', resultado: 'exito', x: 5, y: 45, createdAt: new Date(Date.now() - 3170000).toISOString()},
  {id: 'ev-8', matchId: 'match-1', teamId: 'team-visitor', playerId: 'p-vis-3', minuto: 18, segundo: 33, periodo: 1, tipo: 'falta', resultado: 'exito', x: 60, y: 25, createdAt: new Date(Date.now() - 2900000).toISOString()},
  {id: 'ev-9', matchId: 'match-1', teamId: 'team-visitor', playerId: 'p-vis-3', minuto: 18, segundo: 40, periodo: 1, tipo: 'tarjeta_amarilla', resultado: 'neutral', createdAt: new Date(Date.now() - 2890000).toISOString()},
  {id: 'ev-10', matchId: 'match-1', teamId: 'team-local', playerId: 'p-loc-7', minuto: 35, segundo: 50, periodo: 1, tipo: 'tiro_libre', resultado: 'exito', x: 75, y: 65, createdAt: new Date(Date.now() - 2000000).toISOString()},
  {id: 'ev-11', matchId: 'match-1', teamId: 'team-local', playerId: 'p-loc-7', minuto: 35, segundo: 52, periodo: 1, tipo: 'gol', resultado: 'exito', x: 94, y: 38, notas: 'Golazo de tiro libre directo al ángulo', createdAt: new Date(Date.now() - 1990000).toISOString()},
  {id: 'ev-12', matchId: 'match-1', teamId: 'team-local', playerId: 'p-loc-6', minuto: 51, segundo: 20, periodo: 2, tipo: 'recuperacion', resultado: 'exito', x: 35, y: 40, createdAt: new Date(Date.now() - 1200000).toISOString()},
  {id: 'ev-13', matchId: 'match-1', teamId: 'team-visitor', playerId: 'p-vis-6', minuto: 63, segundo: 15, periodo: 2, tipo: 'intercepcion', resultado: 'exito', x: 52, y: 70, createdAt: new Date(Date.now() - 800000).toISOString()},
  {id: 'ev-14', matchId: 'match-1', teamId: 'team-visitor', playerId: 'p-vis-10', minuto: 71, segundo: 45, periodo: 2, tipo: 'centro', resultado: 'exito', x: 80, y: 85, createdAt: new Date(Date.now() - 400000).toISOString()},
  {id: 'ev-15', matchId: 'match-1', teamId: 'team-visitor', playerId: 'p-vis-9', minuto: 71, segundo: 47, periodo: 2, tipo: 'gol', resultado: 'exito', x: 88, y: 51, jugadorRelacionadoId: 'p-vis-10', notas: 'Remate tras ganar la espalda a los centrales', createdAt: new Date(Date.now() - 390000).toISOString()},
  {id: 'ev-p1', matchId: 'match-1', teamId: 'team-local', playerId: 'p-loc-5', minuto: 10, segundo: 0, periodo: 1, tipo: 'pase_completado', resultado: 'exito', x: 30, y: 20, jugadorRelacionadoId: 'p-loc-6', createdAt: new Date(Date.now() - 3400000).toISOString()},
  {id: 'ev-p2', matchId: 'match-1', teamId: 'team-local', playerId: 'p-loc-6', minuto: 10, segundo: 5, periodo: 1, tipo: 'pase_completado', resultado: 'exito', x: 42, y: 30, jugadorRelacionadoId: 'p-loc-7', createdAt: new Date(Date.now() - 3395000).toISOString()},
  {id: 'ev-p3', matchId: 'match-1', teamId: 'team-local', playerId: 'p-loc-7', minuto: 10, segundo: 8, periodo: 1, tipo: 'pase_completado', resultado: 'exito', x: 55, y: 40, jugadorRelacionadoId: 'p-loc-8', createdAt: new Date(Date.now() - 3392000).toISOString()},
  {id: 'ev-p4', matchId: 'match-1', teamId: 'team-local', playerId: 'p-loc-8', minuto: 10, segundo: 12, periodo: 1, tipo: 'pase_fallado', resultado: 'fallo', x: 62, y: 35, createdAt: new Date(Date.now() - 3388000).toISOString()},
  {id: 'ev-p5', matchId: 'match-1', teamId: 'team-visitor', playerId: 'p-vis-5', minuto: 14, segundo: 0, periodo: 1, tipo: 'pase_completado', resultado: 'exito', x: 25, y: 70, jugadorRelacionadoId: 'p-vis-8', createdAt: new Date(Date.now() - 3100000).toISOString()},
  {id: 'ev-p6', matchId: 'match-1', teamId: 'team-visitor', playerId: 'p-vis-8', minuto: 14, segundo: 4, periodo: 1, tipo: 'pase_completado', resultado: 'exito', x: 38, y: 65, jugadorRelacionadoId: 'p-vis-7', createdAt: new Date(Date.now() - 3096000).toISOString()},
  {id: 'ev-p7', matchId: 'match-1', teamId: 'team-visitor', playerId: 'p-vis-7', minuto: 14, segundo: 9, periodo: 1, tipo: 'pase_completado', resultado: 'exito', x: 48, y: 80, jugadorRelacionadoId: 'p-vis-9', createdAt: new Date(Date.now() - 3091000).toISOString()},
  {id: 'ev-p8', matchId: 'match-1', teamId: 'team-visitor', playerId: 'p-vis-10', minuto: 14, segundo: 15, periodo: 1, tipo: 'pase_fallado', resultado: 'fallo', x: 70, y: 82, createdAt: new Date(Date.now() - 3085000).toISOString()},
];

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJSON<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export function ensureSeedData(): void {
  if (!localStorage.getItem(KEYS.ORGANIZATIONS)) writeJSON(KEYS.ORGANIZATIONS, SEED_ORG);
  if (!localStorage.getItem(KEYS.USERS)) writeJSON(KEYS.USERS, SEED_USERS);
  if (!localStorage.getItem(KEYS.CATALOG)) writeJSON(KEYS.CATALOG, SEED_CATALOG);
  if (!localStorage.getItem(KEYS.TEAMS)) writeJSON(KEYS.TEAMS, SEED_TEAMS);
  if (!localStorage.getItem(KEYS.PLAYERS)) writeJSON(KEYS.PLAYERS, SEED_PLAYERS);
  if (!localStorage.getItem(KEYS.MATCHES)) writeJSON(KEYS.MATCHES, [SEED_MATCH]);
  if (!localStorage.getItem(KEYS.LINEUPS)) writeJSON(KEYS.LINEUPS, SEED_LINEUPS);
  if (!localStorage.getItem(KEYS.EVENTS)) writeJSON(KEYS.EVENTS, SEED_EVENTS);
  if (!localStorage.getItem(KEYS.REPORTS)) writeJSON(KEYS.REPORTS, []);
}

export const storageService = {
  init: ensureSeedData,

  getWorkspaceSeedPayload() {
    ensureSeedData();
    return {
      teams: this.getTeams(),
      players: this.getPlayers(),
      matches: this.getMatches(),
      lineups: this.getAllLineups(),
      events: this.getAllEvents(),
      catalog: this.getCatalog(),
      reports: this.getReports(),
    };
  },

  replaceLocalTeams(teams: Team[]) {
    writeJSON(KEYS.TEAMS, teams);
  },
  replaceLocalPlayers(players: Player[]) {
    writeJSON(KEYS.PLAYERS, players);
  },
  replaceLocalMatches(matches: Match[]) {
    writeJSON(KEYS.MATCHES, matches);
  },
  replaceLocalLineups(lineups: Lineup[]) {
    writeJSON(KEYS.LINEUPS, lineups);
  },
  replaceLocalEvents(events: MatchEvent[]) {
    writeJSON(KEYS.EVENTS, events);
  },
  replaceLocalCatalog(catalog: EventCatalogItem[]) {
    writeJSON(KEYS.CATALOG, catalog);
  },
  replaceLocalReports(reports: SavedAIReport[]) {
    writeJSON(KEYS.REPORTS, reports);
  },

  getLoggedInUser(): User | null {
    ensureSeedData();
    return readJSON<User | null>(KEYS.LOGGED_USER, null);
  },
  setLoggedInUser(user: User | null): void {
    if (user) {
      writeJSON(KEYS.LOGGED_USER, user);
    } else {
      localStorage.removeItem(KEYS.LOGGED_USER);
    }
  },

  getUsers(): User[] {
    ensureSeedData();
    return readJSON<User[]>(KEYS.USERS, SEED_USERS);
  },
  saveUsers(users: User[]): void {
    writeJSON(KEYS.USERS, users);
  },

  getTeams(): Team[] {
    ensureSeedData();
    return readJSON<Team[]>(KEYS.TEAMS, SEED_TEAMS);
  },
  saveTeams(teams: Team[]): void {
    writeJSON(KEYS.TEAMS, teams);
  },
  upsertTeam(team: Team): void {
    const teams = this.getTeams();
    const exists = teams.some((t) => t.id === team.id);
    const updated = exists ? teams.map((t) => (t.id === team.id ? team : t)) : [...teams, team];
    this.saveTeams(updated);
    fireAndForgetFirestore(() => firebaseService.upsertTeam(activeFirebaseUid!, team));
  },
  deleteTeam(teamId: string): {ok: boolean; reason?: string} {
    const teams = this.getTeams();
    if (teams.length <= 2) {
      return {
        ok: false,
        reason: 'Deben existir al menos 2 equipos registrados para gestionar partidos.',
      };
    }
    const linkedMatches = this.getMatches().filter(
      (m) => m.localTeamId === teamId || m.visitorTeamId === teamId
    );
    if (linkedMatches.length > 0) {
      return {
        ok: false,
        reason: `Este equipo participa en ${linkedMatches.length} partido(s). Elimina primero esos partidos antes de borrar el club.`,
      };
    }
    const teamPlayers = this.getPlayers(teamId);
    const playerIds = teamPlayers.map((p) => p.id);
    this.saveTeams(teams.filter((t) => t.id !== teamId));
    this.savePlayers(this.getPlayers().filter((p) => p.teamId !== teamId));
    fireAndForgetFirestore(() =>
      firebaseService.deleteTeamWithPlayers(activeFirebaseUid!, teamId, playerIds)
    );
    return {ok: true};
  },

  getPlayers(teamId?: string): Player[] {
    ensureSeedData();
    const all = readJSON<Player[]>(KEYS.PLAYERS, SEED_PLAYERS);
    return teamId ? all.filter((p) => p.teamId === teamId) : all;
  },
  savePlayers(players: Player[]): void {
    writeJSON(KEYS.PLAYERS, players);
  },
  upsertPlayer(player: Player): void {
    const all = this.getPlayers();
    const exists = all.some((p) => p.id === player.id);
    const updated = exists ? all.map((p) => (p.id === player.id ? player : p)) : [...all, player];
    this.savePlayers(updated);
    fireAndForgetFirestore(() => firebaseService.upsertPlayer(activeFirebaseUid!, player));
  },
  upsertPlayersBatch(newPlayers: Player[]): void {
    const all = this.getPlayers();
    const map = new Map(all.map((p) => [p.id, p]));
    newPlayers.forEach((p) => map.set(p.id, p));
    this.savePlayers(Array.from(map.values()));
    fireAndForgetFirestore(() => firebaseService.upsertPlayersBatch(activeFirebaseUid!, newPlayers));
  },
  deletePlayer(playerId: string): void {
    const all = this.getPlayers().filter((p) => p.id !== playerId);
    this.savePlayers(all);
    fireAndForgetFirestore(() => firebaseService.deletePlayer(activeFirebaseUid!, playerId));
  },

  getCatalog(): EventCatalogItem[] {
    ensureSeedData();
    return readJSON<EventCatalogItem[]>(KEYS.CATALOG, SEED_CATALOG);
  },
  saveCatalog(catalog: EventCatalogItem[]): void {
    writeJSON(KEYS.CATALOG, catalog);
  },
  upsertCatalogItem(item: EventCatalogItem): void {
    const all = this.getCatalog();
    const exists = all.some((c) => c.id === item.id);
    const updated = exists ? all.map((c) => (c.id === item.id ? item : c)) : [...all, item];
    this.saveCatalog(updated);
    fireAndForgetFirestore(() => firebaseService.upsertCatalog(activeFirebaseUid!, item));
  },
  deleteCatalogItem(catalogId: string): void {
    const all = this.getCatalog().filter((c) => c.id !== catalogId);
    this.saveCatalog(all);
    fireAndForgetFirestore(() => firebaseService.deleteCatalog(activeFirebaseUid!, catalogId));
  },

  getMatches(): Match[] {
    ensureSeedData();
    return readJSON<Match[]>(KEYS.MATCHES, [SEED_MATCH]);
  },
  saveMatches(matches: Match[]): void {
    writeJSON(KEYS.MATCHES, matches);
  },
  saveMatch(match: Match): void {
    const matches = this.getMatches();
    const exists = matches.some((m) => m.id === match.id);
    const updated = exists ? matches.map((m) => (m.id === match.id ? match : m)) : [match, ...matches];
    this.saveMatches(updated);
    fireAndForgetFirestore(() => firebaseService.upsertMatch(activeFirebaseUid!, match));
    this.ensureMatchLineups(match);
  },
  updateMatchPossession(
    matchId: string,
    possessionLocalSeconds: number,
    possessionVisitorSeconds: number,
    persistCloud = true
  ): void {
    const matches = this.getMatches().map((m) =>
      m.id === matchId
        ? {
            ...m,
            possessionLocalSeconds,
            possessionVisitorSeconds,
          }
        : m
    );
    this.saveMatches(matches);
    if (persistCloud) {
      fireAndForgetFirestore(() =>
        firebaseService.updateMatchPossession(
          activeFirebaseUid!,
          matchId,
          possessionLocalSeconds,
          possessionVisitorSeconds
        )
      );
    }
  },
  finishMatch(matchId: string): Match | null {
    const matches = this.getMatches();
    const target = matches.find((m) => m.id === matchId);
    if (!target) return null;
    const finished: Match = {
      ...target,
      estado: 'finished',
    };
    this.saveMatches(matches.map((m) => (m.id === matchId ? finished : m)));
    fireAndForgetFirestore(() =>
      firebaseService.finishMatch(activeFirebaseUid!, matchId, {
        golesLocal: finished.golesLocal,
        golesVisitante: finished.golesVisitante,
        possessionLocalSeconds: Number(finished.possessionLocalSeconds || 0),
        possessionVisitorSeconds: Number(finished.possessionVisitorSeconds || 0),
      })
    );
    return finished;
  },
  deleteMatch(matchId: string): void {
    const matches = this.getMatches().filter((m) => m.id !== matchId);
    this.saveMatches(matches);
    const events = this.getAllEvents().filter((e) => e.matchId !== matchId);
    writeJSON(KEYS.EVENTS, events);
    const lineups = this.getAllLineups().filter((l) => l.matchId !== matchId);
    writeJSON(KEYS.LINEUPS, lineups);
    fireAndForgetFirestore(() => firebaseService.deleteMatch(activeFirebaseUid!, matchId));
  },

  getAllLineups(): Lineup[] {
    ensureSeedData();
    return readJSON<Lineup[]>(KEYS.LINEUPS, SEED_LINEUPS);
  },
  getLineups(matchId: string): Lineup[] {
    return this.getAllLineups().filter((l) => l.matchId === matchId);
  },
  saveLineup(lineup: Lineup): void {
    const all = this.getAllLineups();
    const exists = all.some((l) => l.id === lineup.id);
    const updated = exists ? all.map((l) => (l.id === lineup.id ? lineup : l)) : [...all, lineup];
    writeJSON(KEYS.LINEUPS, updated);
    fireAndForgetFirestore(() => firebaseService.upsertLineup(activeFirebaseUid!, lineup));
  },
  ensureMatchLineups(match: Match): void {
    const existing = this.getLineups(match.id);
    const allPlayers = this.getPlayers();
    const createForTeam = (teamId: string): Lineup => {
      const roster = allPlayers.filter((p) => p.teamId === teamId);
      return {
        id: `lineup-${match.id}-${teamId}`,
        matchId: match.id,
        teamId,
        players: roster.map((p, idx) => ({
          playerId: p.id,
          isStarting: p.isStartingDefault !== undefined ? p.isStartingDefault : idx < 11,
          number: p.numero,
          position: p.posicion,
        })),
      };
    };
    if (!existing.some((l) => l.teamId === match.localTeamId)) {
      this.saveLineup(createForTeam(match.localTeamId));
    }
    if (!existing.some((l) => l.teamId === match.visitorTeamId)) {
      this.saveLineup(createForTeam(match.visitorTeamId));
    }
  },

  getAllEvents(): MatchEvent[] {
    ensureSeedData();
    return readJSON<MatchEvent[]>(KEYS.EVENTS, SEED_EVENTS);
  },
  getEvents(matchId: string): MatchEvent[] {
    return this.getAllEvents().filter((e) => e.matchId === matchId);
  },
  syncMatchScore(matchId: string): void {
    const matches = this.getMatches();
    const match = matches.find((m) => m.id === matchId);
    if (!match) return;
    const events = this.getEvents(matchId);
    const golesLocal = events.filter((e) => e.tipo === 'gol' && e.teamId === match.localTeamId).length;
    const golesVisitante = events.filter((e) => e.tipo === 'gol' && e.teamId === match.visitorTeamId).length;
    const updatedMatch = {...match, golesLocal, golesVisitante};
    this.saveMatches(matches.map((m) => (m.id === matchId ? updatedMatch : m)));
    fireAndForgetFirestore(() => firebaseService.upsertMatch(activeFirebaseUid!, updatedMatch));
  },
  addEvent(event: MatchEvent): void {
    const all = this.getAllEvents();
    writeJSON(KEYS.EVENTS, [...all, event]);
    fireAndForgetFirestore(() => firebaseService.upsertEvent(activeFirebaseUid!, event));
    if (event.tipo === 'gol') {
      this.syncMatchScore(event.matchId);
    }
  },
  updateEvent(event: MatchEvent): void {
    const all = this.getAllEvents();
    writeJSON(
      KEYS.EVENTS,
      all.map((e) => (e.id === event.id ? event : e))
    );
    fireAndForgetFirestore(() => firebaseService.upsertEvent(activeFirebaseUid!, event));
    this.syncMatchScore(event.matchId);
  },
  deleteEvent(eventId: string): void {
    const all = this.getAllEvents();
    const target = all.find((e) => e.id === eventId);
    writeJSON(
      KEYS.EVENTS,
      all.filter((e) => e.id !== eventId)
    );
    fireAndForgetFirestore(() => firebaseService.deleteEvent(activeFirebaseUid!, eventId));
    if (target) {
      this.syncMatchScore(target.matchId);
    }
  },

  getReports(matchId?: string): SavedAIReport[] {
    ensureSeedData();
    const all = readJSON<SavedAIReport[]>(KEYS.REPORTS, []);
    return matchId ? all.filter((r) => r.matchId === matchId) : all;
  },
  saveReport(report: SavedAIReport): void {
    const all = this.getReports();
    writeJSON(KEYS.REPORTS, [report, ...all].slice(0, 30));
    fireAndForgetFirestore(() => firebaseService.upsertReport(activeFirebaseUid!, report));
  },
};

export function formatPossessionTime(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getTeamCornerBreakdown(
  events: MatchEvent[],
  teamId: string
): {p1: number; p2: number; extra: number; total: number} {
  let p1 = 0;
  let p2 = 0;
  let extra = 0;
  events.forEach((ev) => {
    if (ev.tipo !== 'corner' || ev.teamId !== teamId) return;
    const p = ev.periodo ?? (ev.minuto <= 45 ? 1 : 2);
    if (p <= 1) p1 += 1;
    else if (p === 2) p2 += 1;
    else extra += 1;
  });
  return {p1, p2, extra, total: p1 + p2 + extra};
}

export function calculateMatchStats(matchId: string): CalculatedMatchStats | null {
  const match = storageService.getMatches().find((m) => m.id === matchId);
  if (!match) return null;

  const events = storageService.getEvents(matchId);
  const allPlayers = storageService.getPlayers();
  const localId = match.localTeamId;
  const visitorId = match.visitorTeamId;

  const localSec = Number(match.possessionLocalSeconds || 0);
  const visitorSec = Number(match.possessionVisitorSeconds || 0);

  const initTeam = (teamId: string, sec: number): TeamStats => ({
    teamId,
    goles: 0,
    posesion: 50,
    posesionSegundos: sec,
    posesionFuente: 'pases',
    rematesTotales: 0,
    rematesArco: 0,
    rematesFuera: 0,
    pasesCompletados: 0,
    pasesFallados: 0,
    pasesTotales: 0,
    precisionPase: 0,
    corners: 0,
    faltas: 0,
    tarjetasAmarillas: 0,
    tarjetasRojas: 0,
    recuperaciones: 0,
    entradas: 0,
    intercepciones: 0,
    despejes: 0,
  });

  const local = initTeam(localId, localSec);
  const visitor = initTeam(visitorId, visitorSec);

  const playerMap: Record<string, PlayerStats> = {};
  allPlayers
    .filter((p) => p.teamId === localId || p.teamId === visitorId)
    .forEach((p) => {
      playerMap[p.id] = {
        playerId: p.id,
        teamId: p.teamId,
        nombre: p.nombre,
        numero: p.numero,
        posicion: p.posicion,
        goles: 0,
        asistencias: 0,
        rematesArco: 0,
        rematesFuera: 0,
        pasesCompletados: 0,
        pasesFallados: 0,
        pasesTotales: 0,
        precisionPase: 0,
        recuperaciones: 0,
        entradas: 0,
        intercepciones: 0,
        despejes: 0,
        faltasCometidas: 0,
        tarjetaAmarilla: false,
        tarjetaRoja: false,
        rating: 6,
      };
    });

  events.forEach((ev) => {
    const teamStat = ev.teamId === localId ? local : visitor;
    switch (ev.tipo) {
      case 'gol':
        teamStat.goles++;
        teamStat.rematesArco++;
        teamStat.rematesTotales++;
        break;
      case 'remate_arco':
        teamStat.rematesArco++;
        teamStat.rematesTotales++;
        break;
      case 'remate_fuera':
        teamStat.rematesFuera++;
        teamStat.rematesTotales++;
        break;
      case 'pase_completado':
        teamStat.pasesCompletados++;
        teamStat.pasesTotales++;
        break;
      case 'pase_fallado':
        teamStat.pasesFallados++;
        teamStat.pasesTotales++;
        break;
      case 'corner':
        teamStat.corners++;
        break;
      case 'falta':
        teamStat.faltas++;
        break;
      case 'tarjeta_amarilla':
        teamStat.tarjetasAmarillas++;
        break;
      case 'tarjeta_roja':
        teamStat.tarjetasRojas++;
        break;
      case 'recuperacion':
        teamStat.recuperaciones++;
        break;
      case 'entrada':
        teamStat.entradas++;
        break;
      case 'intercepcion':
        teamStat.intercepciones++;
        break;
      case 'despeje':
        teamStat.despejes++;
        break;
    }

    if (ev.playerId && playerMap[ev.playerId]) {
      const ps = playerMap[ev.playerId];
      switch (ev.tipo) {
        case 'gol':
          ps.goles++;
          ps.rematesArco++;
          break;
        case 'remate_arco':
          ps.rematesArco++;
          break;
        case 'remate_fuera':
          ps.rematesFuera++;
          break;
        case 'pase_completado':
          ps.pasesCompletados++;
          ps.pasesTotales++;
          break;
        case 'pase_fallado':
          ps.pasesFallados++;
          ps.pasesTotales++;
          break;
        case 'recuperacion':
          ps.recuperaciones++;
          break;
        case 'entrada':
          ps.entradas++;
          break;
        case 'intercepcion':
          ps.intercepciones++;
          break;
        case 'despeje':
          ps.despejes++;
          break;
        case 'falta':
          ps.faltasCometidas++;
          break;
        case 'tarjeta_amarilla':
          ps.tarjetaAmarilla = true;
          break;
        case 'tarjeta_roja':
          ps.tarjetaRoja = true;
          break;
      }
    }

    if (ev.jugadorRelacionadoId && playerMap[ev.jugadorRelacionadoId]) {
      const rel = playerMap[ev.jugadorRelacionadoId];
      if (ev.tipo === 'gol' || ev.tipo === 'asistencia') {
        rel.asistencias++;
      }
    }
  });

  if (local.pasesTotales > 0) {
    local.precisionPase = Math.round((local.pasesCompletados / local.pasesTotales) * 100);
  }
  if (visitor.pasesTotales > 0) {
    visitor.precisionPase = Math.round((visitor.pasesCompletados / visitor.pasesTotales) * 100);
  }

  // Prefer live possession timer seconds when tracked; fallback to completed pass ratio
  const totalPossessionSec = localSec + visitorSec;
  if (totalPossessionSec > 0) {
    local.posesion = Math.round((localSec / totalPossessionSec) * 100);
    visitor.posesion = 100 - local.posesion;
    local.posesionFuente = 'tiempo';
    visitor.posesionFuente = 'tiempo';
  } else {
    const totalCompletedPasses = local.pasesCompletados + visitor.pasesCompletados;
    if (totalCompletedPasses > 0) {
      local.posesion = Math.round((local.pasesCompletados / totalCompletedPasses) * 100);
      visitor.posesion = 100 - local.posesion;
    }
  }

  Object.values(playerMap).forEach((ps) => {
    if (ps.pasesTotales > 0) {
      ps.precisionPase = Math.round((ps.pasesCompletados / ps.pasesTotales) * 100);
    }
    let rating = 6.0;
    rating += ps.goles * 1.5;
    rating += ps.asistencias * 1.0;
    rating += ps.rematesArco * 0.3;
    rating += ps.rematesFuera * 0.1;
    rating += ps.pasesCompletados * 0.05;
    rating -= ps.pasesFallados * 0.08;
    rating += ps.recuperaciones * 0.25;
    rating += ps.entradas * 0.2;
    rating += ps.intercepciones * 0.2;
    rating += ps.despejes * 0.15;
    rating -= ps.faltasCometidas * 0.2;
    if (ps.tarjetaAmarilla) rating -= 1.0;
    if (ps.tarjetaRoja) rating -= 2.5;
    ps.rating = Math.max(1, Math.min(10, Math.round(rating * 10) / 10));
  });

  return {
    local,
    visitor,
    players: Object.values(playerMap),
  };
}
