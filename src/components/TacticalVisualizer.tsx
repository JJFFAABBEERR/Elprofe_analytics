import React, {useState} from 'react';
import {Compass, Flame, Info, Network, Target} from 'lucide-react';
import type {EventCatalogItem, Match, MatchEvent, Player, Team} from '../types/analytics';
import {SoccerPitch, type PitchMode} from './SoccerPitch';

interface TacticalVisualizerProps {
  match: Match;
  localTeam: Team;
  visitorTeam: Team;
  players: Player[];
  events: MatchEvent[];
  catalog: EventCatalogItem[];
}

export const TacticalVisualizer: React.FC<TacticalVisualizerProps> = ({
  match,
  localTeam,
  visitorTeam,
  players,
  events,
  catalog,
}) => {
  const [mode, setMode] = useState<PitchMode>('heatmap');
  const [teamFilter, setTeamFilter] = useState<string>('all');
  const [periodFilter, setPeriodFilter] = useState<number>(0);
  const [playerFilter, setPlayerFilter] = useState<string>('');
  const [eventFilter, setEventFilter] = useState<string>('');

  const matchPlayers = players.filter((p) =>
    teamFilter === 'all'
      ? p.teamId === match.localTeamId || p.teamId === match.visitorTeamId
      : p.teamId === teamFilter
  );

  return (
    <div className="bg-[#101726] border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div>
          <h2 className="text-base sm:text-lg font-display font-bold text-white flex items-center gap-2">
            <Compass className="w-5 h-5 text-indigo-400 shrink-0" />
            <span>Visualizador Táctico Espacial</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Filtra por equipo, tiempo, jugador e incidencia con colores diferenciados por uniforme.
          </p>
        </div>

        <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setMode('heatmap');
              setEventFilter('');
            }}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'heatmap' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Flame className="w-3.5 h-3.5 shrink-0" />
            <span>Calor</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('shots');
              setEventFilter('');
            }}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'shots' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Target className="w-3.5 h-3.5 shrink-0" />
            <span>Remates</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('passes');
              setEventFilter('');
            }}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'passes' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Network className="w-3.5 h-3.5 shrink-0" />
            <span>Pases</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">Equipo</label>
          <select
            value={teamFilter}
            onChange={(e) => {
              setTeamFilter(e.target.value);
              setPlayerFilter('');
            }}
            className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 rounded-xl px-3 text-xs text-slate-100 focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value="all">Ambos equipos</option>
            <option value={match.localTeamId}>Local · {localTeam.nombre}</option>
            <option value={match.visitorTeamId}>Visitante · {visitorTeam.nombre}</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">Periodo</label>
          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(Number(e.target.value))}
            className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 rounded-xl px-3 text-xs text-slate-100 focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value={0}>Todo el partido</option>
            <option value={1}>1er Tiempo (1T)</option>
            <option value={2}>2do Tiempo (2T)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">Jugador</label>
          <select
            value={playerFilter}
            onChange={(e) => setPlayerFilter(e.target.value)}
            className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 rounded-xl px-3 text-xs text-slate-100 focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value="">Todos los jugadores</option>
            {matchPlayers.map((p) => (
              <option key={p.id} value={p.id}>
                #{p.numero} {p.nombre} ({p.teamId === match.localTeamId ? localTeam.nombre : visitorTeam.nombre})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">Incidencia</label>
          <select
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            className="w-full min-h-[44px] bg-[#090D16] border border-slate-800 rounded-xl px-3 text-xs text-slate-100 focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value="">Todas las incidencias</option>
            {catalog.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="max-w-4xl mx-auto">
        <SoccerPitch
          mode={mode}
          events={events}
          localTeam={localTeam}
          visitorTeam={visitorTeam}
          players={players}
          selectedTeamId={teamFilter}
          selectedPeriod={periodFilter}
          selectedPlayerId={playerFilter || undefined}
          selectedEventType={eventFilter || undefined}
        />
      </div>

      <div className="flex items-start gap-2.5 rounded-xl bg-[#090D16] border border-slate-800/80 p-3.5 text-xs text-slate-400 leading-relaxed">
        <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
        <p>
          {mode === 'heatmap' &&
            'El mapa de calor agrupa las zonas reales de intervención según los filtros seleccionados para detectar zonas de presión y superioridad.'}
          {mode === 'shots' &&
            'El mapa de remates muestra el punto exacto de cada disparo. Toca cualquier marcador sobre el campo para inspeccionar jugador, minuto y detalle.'}
          {mode === 'passes' &&
            'La red de pases conecta a los jugadores titulares según el volumen de pases completados entre cada sociedad táctica.'}
        </p>
      </div>
    </div>
  );
};
