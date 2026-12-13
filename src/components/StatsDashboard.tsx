import React, {useState} from 'react';
import {BarChart3, Shield, TrendingUp} from 'lucide-react';
import {calculateMatchStats, formatPossessionTime} from '../services/storageService';
import type {Match, MatchEvent, Player, Team} from '../types/analytics';

interface StatsDashboardProps {
  match: Match;
  localTeam: Team;
  visitorTeam: Team;
  players: Player[];
  events: MatchEvent[];
}

export const StatsDashboard: React.FC<StatsDashboardProps> = ({
  match,
  localTeam,
  visitorTeam,
}) => {
  const [viewMode, setViewMode] = useState<'team' | 'players'>('team');
  const [sortBy, setSortBy] = useState<'rating' | 'goles' | 'asistencias' | 'pases' | 'recuperaciones'>('rating');
  const [teamFilter, setTeamFilter] = useState<'all' | 'local' | 'visitor'>('all');

  const stats = calculateMatchStats(match.id);
  if (!stats) {
    return (
      <div className="bg-[#101726] border border-slate-800 rounded-2xl p-6 text-center text-sm text-slate-400">
        No se pudieron calcular las estadísticas del partido seleccionado.
      </div>
    );
  }

  const {local, visitor, players} = stats;
  const localColor = localTeam.colorUniforme || '#6366f1';
  const visitorColor = visitorTeam.colorUniforme || '#f59e0b';

  const sortedPlayers = players
    .filter((p) => {
      if (teamFilter === 'local') return p.teamId === match.localTeamId;
      if (teamFilter === 'visitor') return p.teamId === match.visitorTeamId;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'goles') return b.goles - a.goles;
      if (sortBy === 'asistencias') return b.asistencias - a.asistencias;
      if (sortBy === 'pases') return b.pasesCompletados - a.pasesCompletados;
      if (sortBy === 'recuperaciones') return b.recuperaciones - a.recuperaciones;
      return b.rating - a.rating;
    });

  const renderStatBar = (label: string, valA: number, valB: number, suffix = '') => {
    const total = valA + valB;
    const pctA = total > 0 ? (valA / total) * 100 : 50;
    const pctB = total > 0 ? (valB / total) * 100 : 50;

    return (
      <div className="space-y-1.5" key={label}>
        <div className="flex items-center justify-between text-xs">
          <span className="font-mono font-bold text-white tabular-nums">
            {valA}
            {suffix}
          </span>
          <span className="text-slate-400 font-medium">{label}</span>
          <span className="font-mono font-bold text-slate-200 tabular-nums">
            {valB}
            {suffix}
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-[#090D16] border border-slate-800 overflow-hidden flex">
          <div
            className="h-full transition-all duration-300"
            style={{width: `${pctA}%`, backgroundColor: localColor}}
          />
          <div
            className="h-full transition-all duration-300"
            style={{width: `${pctB}%`, backgroundColor: visitorColor}}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="bg-[#101726] border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-base sm:text-lg font-display font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-indigo-400 shrink-0" />
            <span>Tablero Analítico en Vivo</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Métricas colectivas e índice de rendimiento individual (1.0 a 10.0) calculados al instante.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => setViewMode('team')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
              viewMode === 'team' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Colectivo
          </button>
          <button
            type="button"
            onClick={() => setViewMode('players')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
              viewMode === 'players' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Individual
          </button>
        </div>
      </div>

      {viewMode === 'team' ? (
        <div className="space-y-5">
          <div className="flex items-center justify-between rounded-xl bg-[#090D16] border border-slate-800 px-4 py-3 text-xs font-semibold">
            <span className="flex items-center gap-2 text-white">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{backgroundColor: localColor}}
              />
              {localTeam.nombre} (Local)
            </span>
            <span className="text-slate-500 hidden sm:inline">Comparativa del Partido</span>
            <span className="flex items-center gap-2 text-white">
              {visitorTeam.nombre} (Visitante)
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{backgroundColor: visitorColor}}
              />
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-[#090D16] border border-slate-800 p-4 sm:p-5 space-y-4">
              <h3 className="text-xs font-semibold text-indigo-400 flex items-center gap-2">
                <TrendingUp className="w-4 h-4" />
                <span>Dominio y Producción Ofensiva</span>
              </h3>
              {renderStatBar('Posesión de balón', local.posesion, visitor.posesion, '%')}
              <div className="flex items-center justify-between text-[11px] text-slate-400 px-1 -mt-2">
                <span className="font-mono text-slate-200 tabular-nums">
                  {formatPossessionTime(local.posesionSegundos)}
                </span>
                <span>
                  Tiempo de posesión ({local.posesionFuente === 'tiempo' ? 'Control en vivo' : 'Por pases'})
                </span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {formatPossessionTime(visitor.posesionSegundos)}
                </span>
              </div>
              {renderStatBar('Remates totales', local.rematesTotales, visitor.rematesTotales)}
              {renderStatBar('Remates al arco', local.rematesArco, visitor.rematesArco)}
              {renderStatBar('Precisión de pase', local.precisionPase, visitor.precisionPase, '%')}
              {renderStatBar('Tiros de esquina', local.corners, visitor.corners)}
            </div>

            <div className="rounded-2xl bg-[#090D16] border border-slate-800 p-4 sm:p-5 space-y-4">
              <h3 className="text-xs font-semibold text-emerald-400 flex items-center gap-2">
                <Shield className="w-4 h-4" />
                <span>Defensa y Disciplina</span>
              </h3>
              {renderStatBar('Recuperaciones', local.recuperaciones, visitor.recuperaciones)}
              {renderStatBar(
                'Entradas y despejes',
                local.entradas + local.despejes,
                visitor.entradas + visitor.despejes
              )}
              {renderStatBar('Faltas cometidas', local.faltas, visitor.faltas)}
              {renderStatBar('Tarjetas amarillas', local.tarjetasAmarillas, visitor.tarjetasAmarillas)}
              {renderStatBar('Tarjetas rojas', local.tarjetasRojas, visitor.tarjetasRojas)}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#090D16] border border-slate-800 p-3.5 rounded-xl">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'local', 'visitor'] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setTeamFilter(filter)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    teamFilter === filter
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  {filter === 'all'
                    ? 'Todos'
                    : filter === 'local'
                    ? localTeam.nombre
                    : visitorTeam.nombre}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-400 shrink-0">Ordenar por:</label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="min-h-[40px] bg-[#101726] border border-slate-800 rounded-xl px-3 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
              >
                <option value="rating">Calificación (Rating)</option>
                <option value="goles">Goles</option>
                <option value="asistencias">Asistencias</option>
                <option value="pases">Pases completados</option>
                <option value="recuperaciones">Recuperaciones</option>
              </select>
            </div>
          </div>

          {/* Mobile Card List (iOS Friendly) */}
          <div className="grid grid-cols-1 gap-2.5 md:hidden">
            {sortedPlayers.map((p) => {
              const isLocal = p.teamId === match.localTeamId;
              return (
                <div
                  key={p.playerId}
                  className="rounded-xl bg-[#090D16] border border-slate-800 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-9 h-9 rounded-xl flex items-center justify-center font-mono text-xs font-bold text-white shrink-0 tabular-nums"
                      style={{backgroundColor: isLocal ? localColor : visitorColor}}
                    >
                      {p.numero}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{p.nombre}</p>
                      <p className="text-xs text-slate-400">
                        {p.posicion} · {isLocal ? localTeam.nombre : visitorTeam.nombre}
                      </p>
                      <p className="text-[11px] text-slate-400 font-mono mt-1 tabular-nums">
                        G:{p.goles} · A:{p.asistencias} · P:{p.pasesCompletados}/{p.pasesTotales} · Rec:{p.recuperaciones}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`font-mono text-base font-bold tabular-nums ${
                        p.rating >= 7.5
                          ? 'text-emerald-400'
                          : p.rating >= 6.5
                          ? 'text-indigo-300'
                          : 'text-slate-300'
                      }`}
                    >
                      {p.rating.toFixed(1)}
                    </span>
                    <p className="text-[10px] text-slate-500">Rating</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop High-Density Table */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-800 bg-[#090D16]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-medium">
                  <th className="py-3 px-4">Jugador</th>
                  <th className="py-3 px-3">Equipo</th>
                  <th className="py-3 px-3 text-right">Goles</th>
                  <th className="py-3 px-3 text-right">Asist.</th>
                  <th className="py-3 px-3 text-right">Remates</th>
                  <th className="py-3 px-3 text-right">Pases</th>
                  <th className="py-3 px-3 text-right">Recup.</th>
                  <th className="py-3 px-3 text-right">Tarj.</th>
                  <th className="py-3 px-4 text-right">Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {sortedPlayers.map((p) => {
                  const isLocal = p.teamId === match.localTeamId;
                  return (
                    <tr key={p.playerId} className="hover:bg-slate-900/50 transition-colors">
                      <td className="py-3 px-4 font-semibold text-white">
                        <span className="font-mono text-slate-400 mr-2 tabular-nums">#{p.numero}</span>
                        {p.nombre}
                        <span className="text-slate-500 font-normal ml-2">{p.posicion}</span>
                      </td>
                      <td className="py-3 px-3 text-slate-400">
                        {isLocal ? localTeam.nombre : visitorTeam.nombre}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-white">
                        {p.goles}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                        {p.asistencias}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                        {p.rematesArco + p.rematesFuera}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                        {p.pasesCompletados}/{p.pasesTotales} ({p.precisionPase}%)
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                        {p.recuperaciones}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                        {p.tarjetaRoja ? 'Roja' : p.tarjetaAmarilla ? 'Amarilla' : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                        <span
                          className={
                            p.rating >= 7.5
                              ? 'text-emerald-400'
                              : p.rating >= 6.5
                              ? 'text-indigo-300'
                              : 'text-slate-300'
                          }
                        >
                          {p.rating.toFixed(1)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
