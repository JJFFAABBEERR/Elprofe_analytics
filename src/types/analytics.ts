export type UserRole =
  | 'Super Administrador'
  | 'Administrador'
  | 'Analista'
  | 'Editor'
  | 'Invitado';

export interface Organization {
  id: string;
  nombre: string;
}

export interface User {
  id: string;
  nombre: string;
  correo: string;
  rol: UserRole;
  organizacionId: string;
  contrasena?: string;
  firebaseUid?: string;
}

export interface Team {
  id: string;
  nombre: string;
  escudo?: string;
  ciudad: string;
  categoria: string;
  entrenador: string;
  asistente?: string;
  preparador?: string;
  colorUniforme: string;
}

export type PlayerPosition = 'POR' | 'DEF' | 'MED' | 'DEL';

export interface Player {
  id: string;
  teamId: string;
  nombre: string;
  numero: number;
  posicion: PlayerPosition;
  nacionalidad: string;
  pieDominante: 'Derecho' | 'Izquierdo' | 'Ambos';
  estatura: number;
  peso: number;
  isStartingDefault?: boolean;
}

export interface Match {
  id: string;
  localTeamId: string;
  visitorTeamId: string;
  competitionId?: string;
  seasonId?: string;
  roundId?: string;
  fecha: string;
  hora: string;
  estadio: string;
  estado: 'scheduled' | 'live' | 'finished';
  clima?: string;
  arbitros?: string[];
  golesLocal: number;
  golesVisitante: number;
  possessionLocalSeconds?: number;
  possessionVisitorSeconds?: number;
  currentPeriod: number;
  periodDuration: number;
}

export interface LineupPlayer {
  playerId: string;
  isStarting: boolean;
  number: number;
  position: PlayerPosition;
  subOutMin?: number;
  subInMin?: number;
}

export interface Lineup {
  id: string;
  matchId: string;
  teamId: string;
  players: LineupPlayer[];
}

export type EventCategory =
  | 'attack'
  | 'defense'
  | 'discipline'
  | 'goalkeeper'
  | 'set_piece'
  | 'var';

export interface EventCatalogItem {
  id: string;
  nombre: string;
  categoria: EventCategory;
  icon: string;
  color: string;
  requiereUbicacion: boolean;
  requiereJugadorObjetivo: boolean;
  modificaMarcador: boolean;
  sumaEstadisticas: boolean;
  scoreEffect?: 'auto' | 'none';
}

export interface MatchEvent {
  id: string;
  matchId: string;
  teamId: string;
  playerId?: string;
  minuto: number;
  segundo: number;
  periodo?: number;
  tipo: string;
  resultado: 'exito' | 'fallo' | 'neutral';
  x?: number;
  y?: number;
  jugadorRelacionadoId?: string;
  notas?: string;
  createdAt: string;
}

export interface TeamStats {
  teamId: string;
  goles: number;
  posesion: number;
  posesionSegundos: number;
  posesionFuente: 'tiempo' | 'pases';
  rematesTotales: number;
  rematesArco: number;
  rematesFuera: number;
  pasesCompletados: number;
  pasesFallados: number;
  pasesTotales: number;
  precisionPase: number;
  corners: number;
  faltas: number;
  tarjetasAmarillas: number;
  tarjetasRojas: number;
  recuperaciones: number;
  entradas: number;
  intercepciones: number;
  despejes: number;
}

export interface PlayerStats {
  playerId: string;
  teamId: string;
  nombre: string;
  numero: number;
  posicion: PlayerPosition;
  goles: number;
  asistencias: number;
  rematesArco: number;
  rematesFuera: number;
  pasesCompletados: number;
  pasesFallados: number;
  pasesTotales: number;
  precisionPase: number;
  recuperaciones: number;
  entradas: number;
  intercepciones: number;
  despejes: number;
  faltasCometidas: number;
  tarjetaAmarilla: boolean;
  tarjetaRoja: boolean;
  rating: number;
}

export interface CalculatedMatchStats {
  local: TeamStats;
  visitor: TeamStats;
  players: PlayerStats[];
}

export type ReportFocus = 'tactical' | 'scouting' | 'journalistic' | 'defensive';

export interface SavedAIReport {
  id: string;
  matchId: string;
  focus: ReportFocus;
  content: string;
  createdAt: string;
}
