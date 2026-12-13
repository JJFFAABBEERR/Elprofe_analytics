import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit2,
  Flag,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatPossessionTime,
  getTeamCornerBreakdown,
  storageService,
} from '../services/storageService';
import type {
  EventCatalogItem,
  EventCategory,
  Lineup,
  Match,
  MatchEvent,
  Player,
  Team,
  UserRole,
} from '../types/analytics';
import {SoccerPitch} from './SoccerPitch';

interface LiveCapturePanelProps {
  match: Match;
  localTeam: Team;
  visitorTeam: Team;
  catalog: EventCatalogItem[];
  events: MatchEvent[];
  onEventAdded: () => void;
  onPossessionChanged?: (localSeconds: number, visitorSeconds: number) => void;
  currentUserRole: UserRole;
  isPlaying: boolean;
  setIsPlaying: (val: boolean) => void;
  minutes: number;
  setMinutes: (val: number | ((prev: number) => number)) => void;
  seconds: number;
  setSeconds: (val: number | ((prev: number) => number)) => void;
  addedTime: number;
  setAddedTime: (val: number | ((prev: number) => number)) => void;
  onFinishMatch: () => void;
}

const CATEGORY_LABELS: Array<{id: EventCategory; label: string}> = [
  {id: 'attack', label: 'Ataque'},
  {id: 'defense', label: 'Defensa'},
  {id: 'discipline', label: 'Disciplina'},
  {id: 'goalkeeper', label: 'Portería'},
  {id: 'set_piece', label: 'Balón Parado'},
  {id: 'var', label: 'VAR'},
];

export const LiveCapturePanel: React.FC<LiveCapturePanelProps> = ({
  match,
  localTeam,
  visitorTeam,
  catalog,
  events,
  onEventAdded,
  onPossessionChanged,
  currentUserRole,
  isPlaying,
  setIsPlaying,
  minutes,
  setMinutes,
  seconds,
  setSeconds,
  addedTime,
  setAddedTime,
  onFinishMatch,
}) => {
  const [selectedTeamId, setSelectedTeamId] = useState<string>(match.localTeamId);
  const [period, setPeriod] = useState<number>(match.currentPeriod || 1);
  const [isHalftime, setIsHalftime] = useState<boolean>(false);
  const [category, setCategory] = useState<EventCategory>('attack');
  const [selectedEvent, setSelectedEvent] = useState<EventCatalogItem | null>(
    catalog.find((c) => c.id === 'pase_completado') || catalog[0] || null
  );
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [targetPlayerId, setTargetPlayerId] = useState<string>('');
  const [outcome, setOutcome] = useState<'exito' | 'fallo' | 'neutral'>('exito');
  const [coordX, setCoordX] = useState<number | undefined>(50);
  const [coordY, setCoordY] = useState<number | undefined>(50);
  const [notes, setNotes] = useState<string>('');
  const [editingEvent, setEditingEvent] = useState<MatchEvent | null>(null);
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  // Team ball possession tracker state
  const [possessionHolder, setPossessionHolder] = useState<'none' | 'local' | 'visitor'>('none');
  const [possLocalSec, setPossLocalSec] = useState<number>(
    Number(match.possessionLocalSeconds || 0)
  );
  const [possVisitorSec, setPossVisitorSec] = useState<number>(
    Number(match.possessionVisitorSeconds || 0)
  );
  const possRef = useRef({local: possLocalSec, visitor: possVisitorSec, matchId: match.id});
  const tickCountRef = useRef(0);

  useEffect(() => {
    const nextL = Number(match.possessionLocalSeconds || 0);
    const nextV = Number(match.possessionVisitorSeconds || 0);
    setPossLocalSec(nextL);
    setPossVisitorSec(nextV);
    setPossessionHolder('none');
    setPeriod(match.currentPeriod || 1);
    possRef.current = {local: nextL, visitor: nextV, matchId: match.id};
  }, [match.id, match.currentPeriod]);

  useEffect(() => {
    if (possessionHolder === 'none') {
      const nextL = Number(match.possessionLocalSeconds || 0);
      const nextV = Number(match.possessionVisitorSeconds || 0);
      setPossLocalSec(nextL);
      setPossVisitorSec(nextV);
      possRef.current.local = nextL;
      possRef.current.visitor = nextV;
    }
  }, [match.possessionLocalSeconds, match.possessionVisitorSeconds, possessionHolder]);

  useEffect(() => {
    if (possessionHolder === 'none' || match.estado === 'finished') return;
    const interval = setInterval(() => {
      tickCountRef.current += 1;
      const nextL = possRef.current.local + (possessionHolder === 'local' ? 1 : 0);
      const nextV = possRef.current.visitor + (possessionHolder === 'visitor' ? 1 : 0);
      possRef.current.local = nextL;
      possRef.current.visitor = nextV;
      setPossLocalSec(nextL);
      setPossVisitorSec(nextV);
      const shouldFlushCloud = tickCountRef.current % 5 === 0;
      storageService.updateMatchPossession(match.id, nextL, nextV, shouldFlushCloud);
      onPossessionChanged?.(nextL, nextV);
    }, 1000);

    return () => {
      clearInterval(interval);
      storageService.updateMatchPossession(
        possRef.current.matchId,
        possRef.current.local,
        possRef.current.visitor,
        true
      );
    };
  }, [possessionHolder, match.id, match.estado, onPossessionChanged]);

  const commitPossession = (
    nextLocal: number,
    nextVisitor: number,
    nextHolder?: 'none' | 'local' | 'visitor'
  ) => {
    const cleanL = Math.max(0, nextLocal);
    const cleanV = Math.max(0, nextVisitor);
    possRef.current.local = cleanL;
    possRef.current.visitor = cleanV;
    setPossLocalSec(cleanL);
    setPossVisitorSec(cleanV);
    if (nextHolder !== undefined) setPossessionHolder(nextHolder);
    storageService.updateMatchPossession(match.id, cleanL, cleanV, true);
    onPossessionChanged?.(cleanL, cleanV);
  };

  const totalPossSec = possLocalSec + possVisitorSec;
  const localPossPct = totalPossSec > 0 ? Math.round((possLocalSec / totalPossSec) * 100) : 50;
  const visitorPossPct = 100 - localPossPct;

  const canEditHistory =
    currentUserRole === 'Super Administrador' ||
    currentUserRole === 'Administrador' ||
    currentUserRole === 'Editor';

  const allPlayers = storageService.getPlayers();
  const lineups = storageService.getLineups(match.id);

  const teamLineup: Lineup | undefined = useMemo(
    () => lineups.find((l) => l.teamId === selectedTeamId),
    [lineups, selectedTeamId]
  );

  const teamPlayers: Array<Player & {isStarting: boolean; subOutMin?: number; subInMin?: number}> =
    useMemo(() => {
      const roster = allPlayers.filter((p) => p.teamId === selectedTeamId);
      return roster
        .map((p) => {
          const lp = teamLineup?.players.find((x) => x.playerId === p.id);
          return {
            ...p,
            isStarting: lp ? lp.isStarting : Boolean(p.isStartingDefault),
            subOutMin: lp?.subOutMin,
            subInMin: lp?.subInMin,
          };
        })
        .sort((a, b) => Number(b.isStarting) - Number(a.isStarting) || a.numero - b.numero);
    }, [allPlayers, selectedTeamId, teamLineup]);

  const starters = teamPlayers.filter((p) => p.isStarting);
  const subs = teamPlayers.filter((p) => !p.isStarting);

  const categoryEvents = useMemo(
    () => catalog.filter((c) => c.categoria === category),
    [catalog, category]
  );

  const recentEvents = useMemo(
    () =>
      [...events]
        .sort((a, b) => (b.minuto !== a.minuto ? b.minuto - a.minuto : b.segundo - a.segundo))
        .slice(0, 10),
    [events]
  );

  const localCorners = useMemo(
    () => getTeamCornerBreakdown(events, match.localTeamId),
    [events, match.localTeamId]
  );
  const visitorCorners = useMemo(
    () => getTeamCornerBreakdown(events, match.visitorTeamId),
    [events, match.visitorTeamId]
  );

  const showFeedback = (type: 'ok' | 'err', text: string) => {
    setFeedback({type, text});
    setTimeout(() => setFeedback(null), 3200);
  };

  const checkSubbedOut = (playerId: string): {subOutMin: number; replacedBy: string} | null => {
    const subEvent = events.find(
      (ev) => ev.tipo === 'cambio' && ev.teamId === selectedTeamId && ev.playerId === playerId
    );
    if (!subEvent) return null;
    const replacement = allPlayers.find((p) => p.id === subEvent.jugadorRelacionadoId);
    return {
      subOutMin: subEvent.minuto,
      replacedBy: replacement?.nombre || 'otro jugador',
    };
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (match.estado === 'finished') {
      showFeedback('err', 'Este partido ya está terminado y archivado en solo lectura.');
      return;
    }
    if (!selectedEvent) {
      showFeedback('err', 'Selecciona un tipo de incidencia.');
      return;
    }

    if (selectedEvent.id === 'cambio') {
      if (!selectedPlayerId || !targetPlayerId) {
        showFeedback('err', 'Selecciona el jugador que sale y el jugador que entra.');
        return;
      }
      const alreadyOut = checkSubbedOut(selectedPlayerId);
      if (alreadyOut) {
        showFeedback(
          'err',
          `Regla IFAB: ese jugador salió al ${alreadyOut.subOutMin}' por ${alreadyOut.replacedBy} y no puede reingresar.`
        );
        return;
      }
      if (teamLineup) {
        const updatedLineupPlayers = teamLineup.players.map((lp) => {
          if (lp.playerId === selectedPlayerId) {
            return {...lp, isStarting: false, subOutMin: minutes};
          }
          if (lp.playerId === targetPlayerId) {
            return {...lp, isStarting: true, subInMin: minutes};
          }
          return lp;
        });
        storageService.saveLineup({...teamLineup, players: updatedLineupPlayers});
      }
    }

    const compiledNotes = `${isHalftime ? '[Descanso] ' : ''}${notes.trim()}`.trim();

    if (editingEvent) {
      const updated: MatchEvent = {
        ...editingEvent,
        teamId: selectedTeamId,
        playerId: selectedPlayerId || undefined,
        minuto: minutes,
        segundo: seconds,
        periodo: period,
        tipo: selectedEvent.id,
        resultado: outcome,
        x: selectedEvent.requiereUbicacion ? coordX ?? 50 : undefined,
        y: selectedEvent.requiereUbicacion ? coordY ?? 50 : undefined,
        jugadorRelacionadoId:
          selectedEvent.requiereJugadorObjetivo && targetPlayerId ? targetPlayerId : undefined,
        notas: compiledNotes || undefined,
      };
      storageService.updateEvent(updated);
      setEditingEvent(null);
      showFeedback('ok', `Incidencia "${selectedEvent.nombre}" actualizada.`);
    } else {
      const created: MatchEvent = {
        id: `ev-${Date.now()}`,
        matchId: match.id,
        teamId: selectedTeamId,
        playerId: selectedPlayerId || undefined,
        minuto: minutes,
        segundo: seconds,
        periodo: period,
        tipo: selectedEvent.id,
        resultado: outcome,
        x: selectedEvent.requiereUbicacion ? coordX ?? 50 : undefined,
        y: selectedEvent.requiereUbicacion ? coordY ?? 50 : undefined,
        jugadorRelacionadoId:
          selectedEvent.requiereJugadorObjetivo && targetPlayerId ? targetPlayerId : undefined,
        notas: compiledNotes || undefined,
        createdAt: new Date().toISOString(),
      };
      storageService.addEvent(created);
      showFeedback('ok', `${selectedEvent.nombre} registrado al ${minutes}'`);
    }

    setNotes('');
    setTargetPlayerId('');
    onEventAdded();
  };

  const handleStartEdit = (ev: MatchEvent) => {
    const catItem = catalog.find((c) => c.id === ev.tipo) || null;
    if (catItem) {
      setCategory(catItem.categoria);
      setSelectedEvent(catItem);
    }
    setEditingEvent(ev);
    setSelectedTeamId(ev.teamId);
    setSelectedPlayerId(ev.playerId || '');
    setTargetPlayerId(ev.jugadorRelacionadoId || '');
    setOutcome(ev.resultado);
    setMinutes(ev.minuto);
    setSeconds(ev.segundo);
    setPeriod(ev.periodo || (ev.minuto <= 45 ? 1 : 2));
    setCoordX(ev.x);
    setCoordY(ev.y);
    setNotes(ev.notas || '');
  };

  const handleCancelEdit = () => {
    setEditingEvent(null);
    setNotes('');
    setTargetPlayerId('');
  };

  const handleDeleteEvent = (id: string) => {
    storageService.deleteEvent(id);
    if (editingEvent?.id === id) setEditingEvent(null);
    onEventAdded();
    showFeedback('ok', 'Evento eliminado del registro.');
  };

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div className="space-y-5">
      {/* Match Scoreboard & Live Clock */}
      <section className="bg-[#101726] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
        {match.estado === 'finished' && (
          <div className="rounded-xl bg-[#090D16] border border-slate-800 px-3.5 py-2 text-xs text-slate-300 flex items-center justify-between gap-2">
            <span>Partido terminado y archivado · Registro de captura en modo solo lectura.</span>
            <span className="font-semibold text-emerald-400 shrink-0">Terminado</span>
          </div>
        )}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Scoreboard with Corners by Half & Total under each team */}
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2.5 sm:gap-5 flex-1 min-w-0">
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                className="w-3 h-10 rounded-full shrink-0 mt-0.5"
                style={{backgroundColor: localTeam.colorUniforme || '#6366f1'}}
              />
              <div className="min-w-0">
                <p className="text-xs text-slate-400">Local</p>
                <p className="text-sm sm:text-base font-display font-bold text-white truncate">
                  {localTeam.nombre}
                </p>
                <p className="text-[11px] text-slate-400 font-mono tabular-nums mt-1 leading-snug">
                  Córners: 1T {localCorners.p1} · 2T {localCorners.p2}
                  {localCorners.extra > 0 ? ` · TE ${localCorners.extra}` : ''} ·{' '}
                  <span className="text-white font-semibold">Total {localCorners.total}</span>
                </p>
              </div>
            </div>

            <div className="px-3.5 sm:px-4 py-2 rounded-xl bg-[#090D16] border border-slate-800 font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums shrink-0 self-center">
              {match.golesLocal} <span className="text-slate-600">-</span> {match.golesVisitante}
            </div>

            <div className="flex items-start justify-end gap-2.5 min-w-0 text-right">
              <div className="min-w-0">
                <p className="text-xs text-slate-400">Visitante</p>
                <p className="text-sm sm:text-base font-display font-bold text-white truncate">
                  {visitorTeam.nombre}
                </p>
                <p className="text-[11px] text-slate-400 font-mono tabular-nums mt-1 leading-snug">
                  Córners: 1T {visitorCorners.p1} · 2T {visitorCorners.p2}
                  {visitorCorners.extra > 0 ? ` · TE ${visitorCorners.extra}` : ''} ·{' '}
                  <span className="text-white font-semibold">Total {visitorCorners.total}</span>
                </p>
              </div>
              <span
                className="w-3 h-10 rounded-full shrink-0 mt-0.5"
                style={{backgroundColor: visitorTeam.colorUniforme || '#f59e0b'}}
              />
            </div>
          </div>

          {/* Stopwatch controls */}
          <div className="flex flex-wrap items-center gap-2 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-800">
            <div className="flex items-center gap-2 bg-[#090D16] border border-slate-800 rounded-xl px-3 py-2">
              <Clock className={`w-4 h-4 ${isPlaying ? 'text-emerald-400' : 'text-slate-400'}`} />
              <span className="font-mono text-lg font-bold text-white tabular-nums">
                {pad(minutes)}:{pad(seconds)}
              </span>
              {addedTime > 0 && (
                <span className="font-mono text-xs font-semibold text-amber-400 tabular-nums">
                  +{addedTime}&apos;
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setPeriod(1);
                  setIsHalftime(false);
                }}
                className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  period === 1 && !isHalftime ? 'bg-indigo-600 text-white' : 'text-slate-400'
                }`}
              >
                1T
              </button>
              <button
                type="button"
                onClick={() => setIsHalftime(!isHalftime)}
                className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  isHalftime ? 'bg-amber-600 text-white' : 'text-slate-400'
                }`}
              >
                ET
              </button>
              <button
                type="button"
                onClick={() => {
                  setPeriod(2);
                  setIsHalftime(false);
                  if (minutes < 45) setMinutes(45);
                }}
                className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  period === 2 && !isHalftime ? 'bg-indigo-600 text-white' : 'text-slate-400'
                }`}
              >
                2T
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsPlaying(!isPlaying)}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                isPlaying
                  ? 'bg-amber-600 hover:bg-amber-500 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isPlaying ? 'Pausar' : 'Iniciar'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMinutes((m) => m + 1)}
              className="min-h-[44px] px-3 rounded-xl bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-xs font-mono text-slate-200 cursor-pointer"
              title="Sumar 1 minuto"
            >
              +1m
            </button>

            <button
              type="button"
              onClick={() => setAddedTime((t) => t + 1)}
              className="min-h-[44px] px-3 rounded-xl bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-xs font-mono text-amber-300 cursor-pointer"
              title="Añadir tiempo de reposición"
            >
              +TA
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setMinutes(0);
                setSeconds(0);
                setAddedTime(0);
              }}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
              title="Reiniciar reloj"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            {match.estado !== 'finished' && (
              <button
                type="button"
                onClick={() => {
                  commitPossession(possRef.current.local, possRef.current.visitor, 'none');
                  onFinishMatch();
                }}
                className="min-h-[44px] px-3.5 rounded-xl border border-rose-800/70 bg-rose-950/40 hover:bg-rose-900/50 text-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Finalizar</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Live Team Ball Possession Controller */}
      <section className="bg-[#101726] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-display font-bold text-white">
              Control de Posesión por Equipo
            </h2>
            <p className="text-xs text-slate-400">
              {match.estado === 'finished'
                ? 'Partido finalizado · Registro de posesión cerrado.'
                : 'Toca el equipo con el balón para cronometrar su posesión en vivo y reflejarla en Stats.'}
            </p>
          </div>
          <div className="flex items-center gap-2 font-mono text-xs sm:text-sm font-bold tabular-nums">
            <span className="text-white">{localPossPct}%</span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-300">{visitorPossPct}%</span>
          </div>
        </div>

        {/* Live Possession Split Bar */}
        <div className="w-full h-2.5 rounded-full bg-[#090D16] border border-slate-800 overflow-hidden flex">
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${localPossPct}%`,
              backgroundColor: localTeam.colorUniforme || '#6366f1',
            }}
          />
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${visitorPossPct}%`,
              backgroundColor: visitorTeam.colorUniforme || '#f59e0b',
            }}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
          {/* Local Possession Button */}
          <div className="md:col-span-5 flex flex-col gap-2">
            <button
              type="button"
              disabled={match.estado === 'finished'}
              onClick={() =>
                commitPossession(
                  possRef.current.local,
                  possRef.current.visitor,
                  possessionHolder === 'local' ? 'none' : 'local'
                )
              }
              className={`flex-1 min-h-[56px] px-4 py-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                possessionHolder === 'local'
                  ? 'bg-indigo-600/25 border-indigo-400 text-white'
                  : 'bg-[#090D16] border-slate-800 hover:border-slate-700 text-slate-200'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-3 h-7 rounded-full shrink-0"
                  style={{backgroundColor: localTeam.colorUniforme || '#6366f1'}}
                />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-white truncate">
                    {localTeam.nombre}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {possessionHolder === 'local' ? 'Posesión activa' : 'Tocar para iniciar'}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono text-base sm:text-lg font-bold text-white tabular-nums">
                  {formatPossessionTime(possLocalSec)}
                </p>
                <p className="font-mono text-[11px] text-indigo-300 tabular-nums">
                  {localPossPct}%
                </p>
              </div>
            </button>
            {match.estado !== 'finished' && (
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    commitPossession(possRef.current.local - 5, possRef.current.visitor)
                  }
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-[11px] font-mono text-slate-300 flex items-center gap-1 cursor-pointer tabular-nums"
                >
                  <Minus className="w-3 h-3" /> 5s
                </button>
                <button
                  type="button"
                  onClick={() =>
                    commitPossession(possRef.current.local + 5, possRef.current.visitor)
                  }
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-[11px] font-mono text-slate-300 flex items-center gap-1 cursor-pointer tabular-nums"
                >
                  <Plus className="w-3 h-3" /> 5s
                </button>
              </div>
            )}
          </div>

          {/* Pause & Reset Center Controls */}
          <div className="md:col-span-2 flex sm:flex-row md:flex-col items-stretch justify-center gap-2">
            <button
              type="button"
              disabled={match.estado === 'finished' || possessionHolder === 'none'}
              onClick={() =>
                commitPossession(possRef.current.local, possRef.current.visitor, 'none')
              }
              className="flex-1 min-h-[44px] px-3 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 disabled:bg-[#090D16] disabled:text-slate-600 border border-amber-600/40 disabled:border-slate-800 text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Pausar</span>
            </button>
            <button
              type="button"
              disabled={match.estado === 'finished'}
              onClick={() => commitPossession(0, 0, 'none')}
              className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Reiniciar posesión a 00:00"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Cero</span>
            </button>
          </div>

          {/* Visitor Possession Button */}
          <div className="md:col-span-5 flex flex-col gap-2">
            <button
              type="button"
              disabled={match.estado === 'finished'}
              onClick={() =>
                commitPossession(
                  possRef.current.local,
                  possRef.current.visitor,
                  possessionHolder === 'visitor' ? 'none' : 'visitor'
                )
              }
              className={`flex-1 min-h-[56px] px-4 py-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                possessionHolder === 'visitor'
                  ? 'bg-amber-600/20 border-amber-400 text-white'
                  : 'bg-[#090D16] border-slate-800 hover:border-slate-700 text-slate-200'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-3 h-7 rounded-full shrink-0"
                  style={{backgroundColor: visitorTeam.colorUniforme || '#f59e0b'}}
                />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-white truncate">
                    {visitorTeam.nombre}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {possessionHolder === 'visitor' ? 'Posesión activa' : 'Tocar para iniciar'}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono text-base sm:text-lg font-bold text-white tabular-nums">
                  {formatPossessionTime(possVisitorSec)}
                </p>
                <p className="font-mono text-[11px] text-amber-300 tabular-nums">
                  {visitorPossPct}%
                </p>
              </div>
            </button>
            {match.estado !== 'finished' && (
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    commitPossession(possRef.current.local, possRef.current.visitor - 5)
                  }
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-[11px] font-mono text-slate-300 flex items-center gap-1 cursor-pointer tabular-nums"
                >
                  <Minus className="w-3 h-3" /> 5s
                </button>
                <button
                  type="button"
                  onClick={() =>
                    commitPossession(possRef.current.local, possRef.current.visitor + 5)
                  }
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-[11px] font-mono text-slate-300 flex items-center gap-1 cursor-pointer tabular-nums"
                >
                  <Plus className="w-3 h-3" /> 5s
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-200'
              : 'bg-rose-950/60 border-rose-700/60 text-rose-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Main 2-column Capture Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Capture Form + Matrix */}
        <form
          onSubmit={handleSaveEvent}
          className="lg:col-span-7 bg-[#101726] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-5"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <h2 className="text-sm sm:text-base font-display font-bold text-white">
              {editingEvent ? 'Editando Incidencia Histórica' : 'Registro Rápido de Incidencias'}
            </h2>
            {editingEvent && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="min-h-[36px] px-3 rounded-lg bg-slate-800 text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Cancelar edición
              </button>
            )}
          </div>

          {/* Team Switch */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-[#090D16] border border-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setSelectedTeamId(match.localTeamId);
                setSelectedPlayerId('');
                setTargetPlayerId('');
              }}
              className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                selectedTeamId === match.localTeamId
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full border border-white/80 shrink-0"
                style={{backgroundColor: localTeam.colorUniforme || '#6366f1'}}
              />
              <span className="truncate">{localTeam.nombre}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedTeamId(match.visitorTeamId);
                setSelectedPlayerId('');
                setTargetPlayerId('');
              }}
              className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                selectedTeamId === match.visitorTeamId
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full border border-white/80 shrink-0"
                style={{backgroundColor: visitorTeam.colorUniforme || '#f59e0b'}}
              />
              <span className="truncate">{visitorTeam.nombre}</span>
            </button>
          </div>

          {/* Category Tabs */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {CATEGORY_LABELS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setCategory(cat.id);
                  const first = catalog.find((c) => c.categoria === cat.id);
                  if (first) setSelectedEvent(first);
                }}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  category === cat.id
                    ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                    : 'bg-[#090D16] border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Event Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {categoryEvents.map((ev) => {
              const active = selectedEvent?.id === ev.id;
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedEvent(ev)}
                  className={`min-h-[46px] px-3 py-2 rounded-xl border text-left text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#162038] border-emerald-500 text-white'
                      : 'bg-[#090D16] border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{backgroundColor: ev.color}}
                  />
                  <span className="truncate">{ev.nombre}</span>
                </button>
              );
            })}
          </div>

          {/* Player Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                {selectedEvent?.id === 'cambio' ? 'Jugador que sale' : 'Jugador protagonista'}
              </label>
              <select
                value={selectedPlayerId}
                onChange={(e) => setSelectedPlayerId(e.target.value)}
                className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 rounded-xl px-3 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
              >
                <option value="">-- Sin jugador específico --</option>
                <optgroup label="Titulares en cancha">
                  {starters.map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.numero} {p.nombre} · {p.posicion}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Suplentes / Banco">
                  {subs.map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.numero} {p.nombre} · {p.posicion}
                      {p.subOutMin !== undefined ? ` (Salió ${p.subOutMin}')` : ''}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            {selectedEvent?.requiereJugadorObjetivo ? (
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  {selectedEvent.id === 'cambio'
                    ? 'Jugador que ingresa'
                    : 'Jugador receptor / relacionado'}
                </label>
                <select
                  value={targetPlayerId}
                  onChange={(e) => setTargetPlayerId(e.target.value)}
                  className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 rounded-xl px-3 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                >
                  <option value="">-- Seleccionar --</option>
                  {(selectedEvent.id === 'cambio' ? subs : teamPlayers).map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.numero} {p.nombre} · {p.posicion}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Resultado</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['exito', 'fallo', 'neutral'] as const).map((res) => (
                    <button
                      key={res}
                      type="button"
                      onClick={() => setOutcome(res)}
                      className={`min-h-[44px] rounded-xl border text-xs font-semibold capitalize cursor-pointer ${
                        outcome === res
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-[#090D16] border-slate-800 text-slate-400'
                      }`}
                    >
                      {res === 'exito' ? 'Éxito' : res === 'fallo' ? 'Fallo' : 'Neutral'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Pitch Capture */}
          {selectedEvent?.requiereUbicacion && (
            <div className="pt-1">
              <SoccerPitch
                mode="capture"
                events={events}
                localTeam={localTeam}
                visitorTeam={visitorTeam}
                players={allPlayers}
                currentX={coordX}
                currentY={coordY}
                onCoordinateSelected={(x, y) => {
                  setCoordX(x);
                  setCoordY(y);
                }}
              />
            </div>
          )}

          {/* Minute override + Notes */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Minuto</label>
              <input
                type="number"
                min={0}
                max={130}
                value={minutes}
                onChange={(e) => setMinutes(Math.max(0, Number(e.target.value)))}
                className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 rounded-xl px-3 text-xs font-mono text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Segundo</label>
              <input
                type="number"
                min={0}
                max={59}
                value={seconds}
                onChange={(e) => setSeconds(Math.min(59, Math.max(0, Number(e.target.value))))}
                className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 rounded-xl px-3 text-xs font-mono text-white tabular-nums"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Nota táctica (opcional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Presión tras pérdida en banda"
                className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 rounded-xl px-3 text-xs text-white placeholder:text-slate-600"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={match.estado === 'finished'}
            className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            <span>
              {match.estado === 'finished'
                ? 'Partido Terminado y Archivado'
                : editingEvent
                ? 'Guardar Corrección'
                : `Registrar ${selectedEvent?.nombre || 'Incidencia'}`}
            </span>
          </button>
        </form>

        {/* Right: Quick Roster Tap & Recent Events */}
        <aside className="lg:col-span-5 space-y-5">
          <div className="bg-[#101726] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-display font-bold text-white">
                Titulares en Cancha ({starters.length})
              </h3>
              <span className="text-xs text-slate-400">Toca para seleccionar</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
              {starters.map((p) => {
                const isSelected = selectedPlayerId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPlayerId(isSelected ? '' : p.id)}
                    className={`min-h-[46px] px-2.5 py-2 rounded-xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-600/20 border-indigo-500 text-white'
                        : 'bg-[#090D16] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-lg bg-slate-800 flex items-center justify-center font-mono text-xs font-bold text-white shrink-0 tabular-nums">
                      {p.numero}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{p.nombre}</p>
                      <p className="text-[11px] text-slate-400">{p.posicion}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-[#101726] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-display font-bold text-white">Últimas Incidencias</h3>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {events.length} totales
              </span>
            </div>

            {recentEvents.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                Aún no hay incidencias registradas en este partido.
              </p>
            ) : (
              <div className="divide-y divide-slate-800/80 max-h-[380px] overflow-y-auto">
                {recentEvents.map((ev) => {
                  const cat = catalog.find((c) => c.id === ev.tipo);
                  const player = allPlayers.find((p) => p.id === ev.playerId);
                  const team = ev.teamId === localTeam.id ? localTeam : visitorTeam;
                  return (
                    <div
                      key={ev.id}
                      className="py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-emerald-400 tabular-nums shrink-0">
                            {ev.minuto}&apos;{pad(ev.segundo)}
                          </span>
                          <span className="font-semibold text-white truncate">
                            {cat?.nombre || ev.tipo}
                          </span>
                          <span className="text-slate-500">·</span>
                          <span className="text-slate-400 truncate">{team.nombre}</span>
                        </div>
                        <p className="text-slate-400 mt-0.5 truncate">
                          {player ? `#${player.numero} ${player.nombre}` : 'Evento colectivo'}
                          {ev.notas ? ` · ${ev.notas}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {canEditHistory && (
                          <button
                            type="button"
                            onClick={() => handleStartEdit(ev)}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-indigo-400 hover:bg-slate-800 cursor-pointer"
                            title="Editar incidencia"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(ev.id)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                          title="Eliminar incidencia"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
