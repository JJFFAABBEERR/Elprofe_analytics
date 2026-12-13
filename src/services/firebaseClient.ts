import {initializeApp} from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  EventCatalogItem,
  Lineup,
  Match,
  MatchEvent,
  Player,
  SavedAIReport,
  Team,
  UserRole,
} from '../types/analytics';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

function sanitizeId(id: string): string {
  const cleaned = (id || '').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

function clampStr(val: string | undefined, max: number, fallback = ''): string {
  return String(val ?? fallback).trim().slice(0, max);
}

function clampNum(val: number | undefined, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export async function signInWithGoogleFirebase(): Promise<FirebaseUser> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(callback: (user: FirebaseUser | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export interface WorkspaceSeedPayload {
  teams: Team[];
  players: Player[];
  matches: Match[];
  lineups: Lineup[];
  events: MatchEvent[];
  catalog: EventCatalogItem[];
  reports: SavedAIReport[];
}

function buildTeamPayload(uid: string, t: Team, isCreate: boolean) {
  const id = sanitizeId(t.id);
  const payload: Record<string, unknown> = {
    id,
    ownerId: uid,
    nombre: clampStr(t.nombre, 100, 'Club'),
    ciudad: clampStr(t.ciudad, 80, 'Ciudad'),
    categoria: clampStr(t.categoria, 80, 'Profesional'),
    entrenador: clampStr(t.entrenador, 100, 'Director Técnico'),
    colorUniforme: clampStr(t.colorUniforme, 16, '#6366f1'),
    updatedAt: serverTimestamp(),
  };
  if (t.escudo && t.escudo.trim()) {
    payload.escudo = clampStr(t.escudo, 16);
  } else if (!isCreate) {
    payload.escudo = deleteField();
  }
  if (t.asistente && t.asistente.trim()) {
    payload.asistente = clampStr(t.asistente, 100);
  } else if (!isCreate) {
    payload.asistente = deleteField();
  }
  if (t.preparador && t.preparador.trim()) {
    payload.preparador = clampStr(t.preparador, 100);
  } else if (!isCreate) {
    payload.preparador = deleteField();
  }
  if (isCreate) payload.createdAt = serverTimestamp();
  return {id, payload};
}

function buildPlayerPayload(uid: string, p: Player, isCreate: boolean) {
  const id = sanitizeId(p.id);
  const pos = ['POR', 'DEF', 'MED', 'DEL'].includes(p.posicion) ? p.posicion : 'MED';
  const foot = ['Derecho', 'Izquierdo', 'Ambos'].includes(p.pieDominante)
    ? p.pieDominante
    : 'Derecho';
  const payload: Record<string, unknown> = {
    id,
    ownerId: uid,
    teamId: sanitizeId(p.teamId),
    nombre: clampStr(p.nombre, 120, 'Jugador'),
    numero: clampNum(p.numero, 0, 999, 10),
    posicion: pos,
    nacionalidad: clampStr(p.nacionalidad, 80, 'Colombiana'),
    pieDominante: foot,
    estatura: clampNum(p.estatura, 100, 240, 178),
    peso: clampNum(p.peso, 30, 160, 74),
    isStartingDefault: Boolean(p.isStartingDefault),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return {id, payload};
}

function buildMatchPayload(uid: string, m: Match, isCreate: boolean) {
  const id = sanitizeId(m.id);
  const estado = ['scheduled', 'live', 'finished'].includes(m.estado) ? m.estado : 'live';
  const payload: Record<string, unknown> = {
    id,
    ownerId: uid,
    localTeamId: sanitizeId(m.localTeamId),
    visitorTeamId: sanitizeId(m.visitorTeamId),
    fecha: clampStr(m.fecha, 32, new Date().toISOString().slice(0, 10)),
    hora: clampStr(m.hora, 16, '19:30'),
    estadio: clampStr(m.estadio, 120, 'Estadio Principal'),
    estado,
    golesLocal: clampNum(m.golesLocal, 0, 99, 0),
    golesVisitante: clampNum(m.golesVisitante, 0, 99, 0),
    possessionLocalSeconds: clampNum(m.possessionLocalSeconds, 0, 14400, 0),
    possessionVisitorSeconds: clampNum(m.possessionVisitorSeconds, 0, 14400, 0),
    currentPeriod: clampNum(m.currentPeriod, 1, 6, 1),
    periodDuration: clampNum(m.periodDuration, 5, 90, 45),
    updatedAt: serverTimestamp(),
  };
  if (m.clima) payload.clima = clampStr(m.clima, 80);
  if (isCreate) payload.createdAt = serverTimestamp();
  return {id, payload};
}

function buildLineupPayload(uid: string, l: Lineup, isCreate: boolean) {
  const id = sanitizeId(l.id);
  const players = (l.players || []).slice(0, 30).map((lp) => ({
    playerId: sanitizeId(lp.playerId),
    isStarting: Boolean(lp.isStarting),
    number: clampNum(lp.number, 0, 999, 0),
    position: ['POR', 'DEF', 'MED', 'DEL'].includes(lp.position) ? lp.position : 'MED',
  }));
  const payload: Record<string, unknown> = {
    id,
    ownerId: uid,
    matchId: sanitizeId(l.matchId),
    teamId: sanitizeId(l.teamId),
    players,
    updatedAt: serverTimestamp(),
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return {id, payload};
}

function buildEventPayload(uid: string, ev: MatchEvent, isCreate: boolean) {
  const id = sanitizeId(ev.id);
  const res = ['exito', 'fallo', 'neutral'].includes(ev.resultado) ? ev.resultado : 'exito';
  const payload: Record<string, unknown> = {
    id,
    ownerId: uid,
    matchId: sanitizeId(ev.matchId),
    teamId: sanitizeId(ev.teamId),
    minuto: clampNum(ev.minuto, 0, 150, 0),
    segundo: clampNum(ev.segundo, 0, 59, 0),
    periodo: clampNum(ev.periodo, 1, 6, 1),
    tipo: clampStr(ev.tipo, 64, 'pase_completado'),
    resultado: res,
    updatedAt: serverTimestamp(),
  };
  if (ev.playerId) payload.playerId = sanitizeId(ev.playerId);
  if (ev.x !== undefined) payload.x = clampNum(ev.x, 0, 100, 50);
  if (ev.y !== undefined) payload.y = clampNum(ev.y, 0, 100, 50);
  if (ev.jugadorRelacionadoId) payload.jugadorRelacionadoId = sanitizeId(ev.jugadorRelacionadoId);
  if (ev.notas) payload.notas = clampStr(ev.notas, 400);
  if (isCreate) payload.createdAt = serverTimestamp();
  return {id, payload};
}

function buildCatalogPayload(uid: string, c: EventCatalogItem, isCreate: boolean) {
  const id = sanitizeId(c.id);
  const cat = ['attack', 'defense', 'discipline', 'goalkeeper', 'set_piece', 'var'].includes(
    c.categoria
  )
    ? c.categoria
    : 'attack';
  const payload: Record<string, unknown> = {
    id,
    ownerId: uid,
    nombre: clampStr(c.nombre, 80, 'Evento'),
    categoria: cat,
    icon: clampStr(c.icon, 40, 'Activity'),
    color: clampStr(c.color, 16, '#6366f1'),
    requiereUbicacion: Boolean(c.requiereUbicacion),
    requiereJugadorObjetivo: Boolean(c.requiereJugadorObjetivo),
    modificaMarcador: Boolean(c.modificaMarcador),
    sumaEstadisticas: Boolean(c.sumaEstadisticas),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return {id, payload};
}

function buildReportPayload(uid: string, r: SavedAIReport, isCreate: boolean) {
  const id = sanitizeId(r.id);
  const focus = ['tactical', 'scouting', 'journalistic', 'defensive'].includes(r.focus)
    ? r.focus
    : 'tactical';
  const payload: Record<string, unknown> = {
    id,
    ownerId: uid,
    matchId: sanitizeId(r.matchId),
    focus,
    content: clampStr(r.content, 20000, 'Informe'),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return {id, payload};
}

export const firebaseService = {
  async ensureUserAndSeedWorkspace(
    fbUser: FirebaseUser,
    seed: WorkspaceSeedPayload
  ): Promise<{role: UserRole; nombre: string}> {
    const uid = sanitizeId(fbUser.uid);
    const userPath = `users/${uid}`;
    const userRef = doc(db, 'users', uid);

    let role: UserRole =
      fbUser.email?.toLowerCase() === 'jfcortez@unitecnica.net'
        ? 'Super Administrador'
        : 'Administrador';
    let nombre = clampStr(fbUser.displayName || fbUser.email?.split('@')[0] || 'Analista', 120);

    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid,
          nombre,
          correo: clampStr(fbUser.email || `${uid}@elprofe.app`, 160),
          rol: role,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const data = snap.data();
        if (data?.rol) role = data.rol as UserRole;
        if (data?.nombre) nombre = String(data.nombre);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }

    // Check if teams collection already has data; if empty, seed initial workspace into Firestore
    const teamsPath = `users/${uid}/teams`;
    try {
      const existingTeams = await getDocs(collection(db, 'users', uid, 'teams'));
      if (existingTeams.empty) {
        const batch = writeBatch(db);
        seed.teams.forEach((t) => {
          const {id, payload} = buildTeamPayload(uid, t, true);
          batch.set(doc(db, 'users', uid, 'teams', id), payload);
        });
        seed.players.forEach((p) => {
          const {id, payload} = buildPlayerPayload(uid, p, true);
          batch.set(doc(db, 'users', uid, 'players', id), payload);
        });
        seed.matches.forEach((m) => {
          const {id, payload} = buildMatchPayload(uid, m, true);
          batch.set(doc(db, 'users', uid, 'matches', id), payload);
        });
        seed.lineups.forEach((l) => {
          const {id, payload} = buildLineupPayload(uid, l, true);
          batch.set(doc(db, 'users', uid, 'lineups', id), payload);
        });
        seed.events.forEach((ev) => {
          const {id, payload} = buildEventPayload(uid, ev, true);
          batch.set(doc(db, 'users', uid, 'events', id), payload);
        });
        seed.catalog.forEach((c) => {
          const {id, payload} = buildCatalogPayload(uid, c, true);
          batch.set(doc(db, 'users', uid, 'catalog', id), payload);
        });
        seed.reports.forEach((r) => {
          const {id, payload} = buildReportPayload(uid, r, true);
          batch.set(doc(db, 'users', uid, 'reports', id), payload);
        });
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, teamsPath);
    }

    return {role, nombre};
  },

  subscribeWorkspace(
    uid: string,
    handlers: {
      onTeams: (teams: Team[]) => void;
      onPlayers: (players: Player[]) => void;
      onMatches: (matches: Match[]) => void;
      onLineups: (lineups: Lineup[]) => void;
      onEvents: (events: MatchEvent[]) => void;
      onCatalog: (catalog: EventCatalogItem[]) => void;
      onReports: (reports: SavedAIReport[]) => void;
    },
    onError: (err: Error) => void
  ): () => void {
    const cleanUid = sanitizeId(uid);
    const unsubs: Unsubscribe[] = [];

    const listen = <T>(colName: string, mapDoc: (d: Record<string, unknown>) => T, cb: (rows: T[]) => void) => {
      const path = `users/${cleanUid}/${colName}`;
      const unsub = onSnapshot(
        collection(db, 'users', cleanUid, colName),
        (snapshot) => {
          const rows = snapshot.docs.map((d) => mapDoc(d.data() as Record<string, unknown>));
          cb(rows);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, path);
          } catch (wrapped) {
            onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
          }
        }
      );
      unsubs.push(unsub);
    };

    listen<Team>('teams', (d) => ({
      id: String(d.id),
      nombre: String(d.nombre || ''),
      escudo: d.escudo ? String(d.escudo) : undefined,
      ciudad: String(d.ciudad || ''),
      categoria: String(d.categoria || ''),
      entrenador: String(d.entrenador || ''),
      asistente: d.asistente ? String(d.asistente) : undefined,
      preparador: d.preparador ? String(d.preparador) : undefined,
      colorUniforme: String(d.colorUniforme || '#6366f1'),
    }), handlers.onTeams);

    listen<Player>('players', (d) => ({
      id: String(d.id),
      teamId: String(d.teamId),
      nombre: String(d.nombre || ''),
      numero: Number(d.numero || 0),
      posicion: (d.posicion as Player['posicion']) || 'MED',
      nacionalidad: String(d.nacionalidad || 'Colombiana'),
      pieDominante: (d.pieDominante as Player['pieDominante']) || 'Derecho',
      estatura: Number(d.estatura || 178),
      peso: Number(d.peso || 74),
      isStartingDefault: Boolean(d.isStartingDefault),
    }), handlers.onPlayers);

    listen<Match>('matches', (d) => ({
      id: String(d.id),
      localTeamId: String(d.localTeamId),
      visitorTeamId: String(d.visitorTeamId),
      fecha: String(d.fecha || ''),
      hora: String(d.hora || '19:30'),
      estadio: String(d.estadio || ''),
      estado: (d.estado as Match['estado']) || 'live',
      clima: d.clima ? String(d.clima) : undefined,
      golesLocal: Number(d.golesLocal || 0),
      golesVisitante: Number(d.golesVisitante || 0),
      possessionLocalSeconds: Number(d.possessionLocalSeconds || 0),
      possessionVisitorSeconds: Number(d.possessionVisitorSeconds || 0),
      currentPeriod: Number(d.currentPeriod || 1),
      periodDuration: Number(d.periodDuration || 45),
    }), handlers.onMatches);

    listen<Lineup>('lineups', (d) => ({
      id: String(d.id),
      matchId: String(d.matchId),
      teamId: String(d.teamId),
      players: Array.isArray(d.players) ? (d.players as Lineup['players']) : [],
    }), handlers.onLineups);

    listen<MatchEvent>('events', (d) => ({
      id: String(d.id),
      matchId: String(d.matchId),
      teamId: String(d.teamId),
      playerId: d.playerId ? String(d.playerId) : undefined,
      minuto: Number(d.minuto || 0),
      segundo: Number(d.segundo || 0),
      periodo: Number(d.periodo || 1),
      tipo: String(d.tipo || ''),
      resultado: (d.resultado as MatchEvent['resultado']) || 'exito',
      x: d.x !== undefined ? Number(d.x) : undefined,
      y: d.y !== undefined ? Number(d.y) : undefined,
      jugadorRelacionadoId: d.jugadorRelacionadoId ? String(d.jugadorRelacionadoId) : undefined,
      notas: d.notas ? String(d.notas) : undefined,
      createdAt:
        typeof d.createdAt === 'string'
          ? d.createdAt
          : new Date().toISOString(),
    }), handlers.onEvents);

    listen<EventCatalogItem>('catalog', (d) => ({
      id: String(d.id),
      nombre: String(d.nombre || ''),
      categoria: (d.categoria as EventCatalogItem['categoria']) || 'attack',
      icon: String(d.icon || 'Activity'),
      color: String(d.color || '#6366f1'),
      requiereUbicacion: Boolean(d.requiereUbicacion),
      requiereJugadorObjetivo: Boolean(d.requiereJugadorObjetivo),
      modificaMarcador: Boolean(d.modificaMarcador),
      sumaEstadisticas: Boolean(d.sumaEstadisticas),
    }), handlers.onCatalog);

    listen<SavedAIReport>('reports', (d) => ({
      id: String(d.id),
      matchId: String(d.matchId),
      focus: (d.focus as SavedAIReport['focus']) || 'tactical',
      content: String(d.content || ''),
      createdAt:
        typeof d.createdAt === 'string'
          ? d.createdAt
          : new Date().toISOString(),
    }), handlers.onReports);

    return () => {
      unsubs.forEach((u) => u());
    };
  },

  async updateProfileName(uid: string, nombre: string): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const path = `users/${cleanUid}`;
    try {
      await updateDoc(doc(db, 'users', cleanUid), {
        nombre: clampStr(nombre, 120, 'Usuario'),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async upsertTeam(uid: string, team: Team): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const {id, payload} = buildTeamPayload(cleanUid, team, true);
    const path = `users/${cleanUid}/teams/${id}`;
    try {
      const ref = doc(db, 'users', cleanUid, 'teams', id);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const {payload: upd} = buildTeamPayload(cleanUid, team, false);
        await updateDoc(ref, upd);
      } else {
        await setDoc(ref, payload);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteTeamWithPlayers(uid: string, teamId: string, playerIds: string[]): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const id = sanitizeId(teamId);
    const path = `users/${cleanUid}/teams/${id}`;
    try {
      const refs = [
        doc(db, 'users', cleanUid, 'teams', id),
        ...playerIds.map((pid) => doc(db, 'users', cleanUid, 'players', sanitizeId(pid))),
      ];
      for (let i = 0; i < refs.length; i += 450) {
        const batch = writeBatch(db);
        refs.slice(i, i + 450).forEach((r) => batch.delete(r));
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async upsertPlayersBatch(uid: string, players: Player[]): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const path = `users/${cleanUid}/players`;
    try {
      const batch = writeBatch(db);
      players.forEach((p) => {
        const {id, payload} = buildPlayerPayload(cleanUid, p, true);
        batch.set(doc(db, 'users', cleanUid, 'players', id), payload, {merge: false});
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async upsertPlayer(uid: string, player: Player): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const {id} = buildPlayerPayload(cleanUid, player, true);
    const path = `users/${cleanUid}/players/${id}`;
    try {
      const ref = doc(db, 'users', cleanUid, 'players', id);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const {payload: upd} = buildPlayerPayload(cleanUid, player, false);
        await updateDoc(ref, upd);
      } else {
        const {payload} = buildPlayerPayload(cleanUid, player, true);
        await setDoc(ref, payload);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deletePlayer(uid: string, playerId: string): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const id = sanitizeId(playerId);
    const path = `users/${cleanUid}/players/${id}`;
    try {
      await deleteDoc(doc(db, 'users', cleanUid, 'players', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async upsertMatch(uid: string, match: Match): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const {id} = buildMatchPayload(cleanUid, match, true);
    const path = `users/${cleanUid}/matches/${id}`;
    try {
      const ref = doc(db, 'users', cleanUid, 'matches', id);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const {payload: upd} = buildMatchPayload(cleanUid, match, false);
        await updateDoc(ref, upd);
      } else {
        const {payload} = buildMatchPayload(cleanUid, match, true);
        await setDoc(ref, payload);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async updateMatchPossession(
    uid: string,
    matchId: string,
    possessionLocalSeconds: number,
    possessionVisitorSeconds: number
  ): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const id = sanitizeId(matchId);
    const path = `users/${cleanUid}/matches/${id}`;
    try {
      await updateDoc(doc(db, 'users', cleanUid, 'matches', id), {
        possessionLocalSeconds: clampNum(possessionLocalSeconds, 0, 14400, 0),
        possessionVisitorSeconds: clampNum(possessionVisitorSeconds, 0, 14400, 0),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async finishMatch(
    uid: string,
    matchId: string,
    data: {
      golesLocal: number;
      golesVisitante: number;
      possessionLocalSeconds: number;
      possessionVisitorSeconds: number;
    }
  ): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const id = sanitizeId(matchId);
    const path = `users/${cleanUid}/matches/${id}`;
    try {
      await updateDoc(doc(db, 'users', cleanUid, 'matches', id), {
        estado: 'finished',
        golesLocal: clampNum(data.golesLocal, 0, 99, 0),
        golesVisitante: clampNum(data.golesVisitante, 0, 99, 0),
        possessionLocalSeconds: clampNum(data.possessionLocalSeconds, 0, 14400, 0),
        possessionVisitorSeconds: clampNum(data.possessionVisitorSeconds, 0, 14400, 0),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteMatch(uid: string, matchId: string): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const id = sanitizeId(matchId);
    const path = `users/${cleanUid}/matches/${id}`;
    try {
      await deleteDoc(doc(db, 'users', cleanUid, 'matches', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async upsertLineup(uid: string, lineup: Lineup): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const {id} = buildLineupPayload(cleanUid, lineup, true);
    const path = `users/${cleanUid}/lineups/${id}`;
    try {
      const ref = doc(db, 'users', cleanUid, 'lineups', id);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const {payload: upd} = buildLineupPayload(cleanUid, lineup, false);
        await updateDoc(ref, upd);
      } else {
        const {payload} = buildLineupPayload(cleanUid, lineup, true);
        await setDoc(ref, payload);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async upsertEvent(uid: string, ev: MatchEvent): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const {id} = buildEventPayload(cleanUid, ev, true);
    const path = `users/${cleanUid}/events/${id}`;
    try {
      const ref = doc(db, 'users', cleanUid, 'events', id);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const {payload: upd} = buildEventPayload(cleanUid, ev, false);
        await updateDoc(ref, upd);
      } else {
        const {payload} = buildEventPayload(cleanUid, ev, true);
        await setDoc(ref, payload);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteEvent(uid: string, eventId: string): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const id = sanitizeId(eventId);
    const path = `users/${cleanUid}/events/${id}`;
    try {
      await deleteDoc(doc(db, 'users', cleanUid, 'events', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async upsertCatalog(uid: string, item: EventCatalogItem): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const {id} = buildCatalogPayload(cleanUid, item, true);
    const path = `users/${cleanUid}/catalog/${id}`;
    try {
      const ref = doc(db, 'users', cleanUid, 'catalog', id);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const {payload: upd} = buildCatalogPayload(cleanUid, item, false);
        await updateDoc(ref, upd);
      } else {
        const {payload} = buildCatalogPayload(cleanUid, item, true);
        await setDoc(ref, payload);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteCatalog(uid: string, catalogId: string): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const id = sanitizeId(catalogId);
    const path = `users/${cleanUid}/catalog/${id}`;
    try {
      await deleteDoc(doc(db, 'users', cleanUid, 'catalog', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async upsertReport(uid: string, report: SavedAIReport): Promise<void> {
    const cleanUid = sanitizeId(uid);
    const {id, payload} = buildReportPayload(cleanUid, report, true);
    const path = `users/${cleanUid}/reports/${id}`;
    try {
      await setDoc(doc(db, 'users', cleanUid, 'reports', id), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },
};
