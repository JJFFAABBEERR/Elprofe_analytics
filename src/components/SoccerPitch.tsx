import React, {useEffect, useRef, useState} from 'react';
import type {MatchEvent, Player, Team} from '../types/analytics';

export type PitchMode = 'capture' | 'heatmap' | 'shots' | 'passes';

interface SoccerPitchProps {
  mode: PitchMode;
  events: MatchEvent[];
  localTeam: Team;
  visitorTeam: Team;
  players: Player[];
  selectedTeamId?: string;
  selectedPeriod?: number;
  selectedPlayerId?: string;
  selectedEventType?: string;
  onCoordinateSelected?: (x: number, y: number) => void;
  currentX?: number;
  currentY?: number;
}

function hexToRgba(hex: string, alpha: number): string {
  let clean = (hex || '#6366f1').replace('#', '');
  if (clean.length === 3) {
    clean = clean
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return `rgba(99, 102, 241, ${alpha})`;
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
}

export const SoccerPitch: React.FC<SoccerPitchProps> = ({
  mode,
  events,
  localTeam,
  visitorTeam,
  players,
  selectedTeamId = 'all',
  selectedPeriod = 0,
  selectedPlayerId,
  selectedEventType,
  onCoordinateSelected,
  currentX,
  currentY,
}) => {
  const pitchRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [marker, setMarker] = useState<{x: number; y: number} | null>(
    currentX !== undefined && currentY !== undefined ? {x: currentX, y: currentY} : null
  );
  const [selectedShot, setSelectedShot] = useState<MatchEvent | null>(null);

  const localColor = localTeam.colorUniforme || '#6366f1';
  const visitorColor = visitorTeam.colorUniforme || '#f59e0b';

  useEffect(() => {
    setMarker(
      currentX !== undefined && currentY !== undefined ? {x: currentX, y: currentY} : null
    );
  }, [currentX, currentY]);

  const handlePointerPick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== 'capture' || !onCoordinateSelected || !pitchRef.current) return;
    const rect = pitchRef.current.getBoundingClientRect();
    const rawX = ((e.clientX - rect.left) / rect.width) * 100;
    const rawY = ((e.clientY - rect.top) / rect.height) * 100;
    const x = Math.max(0, Math.min(100, Math.round(rawX)));
    const y = Math.max(0, Math.min(100, Math.round(rawY)));
    setMarker({x, y});
    onCoordinateSelected(x, y);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    let filtered = events.filter((ev) => ev.x !== undefined && ev.y !== undefined);
    if (selectedTeamId && selectedTeamId !== 'all') {
      filtered = filtered.filter((ev) => ev.teamId === selectedTeamId);
    }
    if (selectedPeriod && selectedPeriod > 0) {
      filtered = filtered.filter((ev) => {
        const period = ev.periodo || (ev.minuto <= 45 ? 1 : 2);
        return period === selectedPeriod;
      });
    }
    if (selectedPlayerId) {
      filtered = filtered.filter((ev) => ev.playerId === selectedPlayerId);
    }
    if (selectedEventType) {
      filtered = filtered.filter((ev) => ev.tipo === selectedEventType);
    }

    if (mode === 'heatmap') {
      filtered.forEach((ev) => {
        if (ev.x === undefined || ev.y === undefined) return;
        const px = (ev.x / 100) * w;
        const py = (ev.y / 100) * h;
        const color = ev.teamId === localTeam.id ? localColor : visitorColor;
        const grad = ctx.createRadialGradient(px, py, 3, px, py, 36);
        grad.addColorStop(0, hexToRgba(color, 0.72));
        grad.addColorStop(0.45, hexToRgba(color, 0.32));
        grad.addColorStop(1, hexToRgba(color, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, 36, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    if (mode === 'passes') {
      const drawNetwork = (team: Team, color: string, isLocal: boolean) => {
        const teamPlayers = players.filter((p) => p.teamId === team.id).slice(0, 11);
        if (teamPlayers.length === 0) return;

        const slots = isLocal
          ? [
              {x: 8, y: 50},
              {x: 24, y: 20},
              {x: 20, y: 40},
              {x: 20, y: 60},
              {x: 24, y: 80},
              {x: 42, y: 30},
              {x: 38, y: 50},
              {x: 42, y: 70},
              {x: 68, y: 25},
              {x: 72, y: 50},
              {x: 68, y: 75},
            ]
          : [
              {x: 92, y: 50},
              {x: 76, y: 80},
              {x: 80, y: 60},
              {x: 80, y: 40},
              {x: 76, y: 20},
              {x: 58, y: 70},
              {x: 62, y: 50},
              {x: 58, y: 30},
              {x: 32, y: 75},
              {x: 28, y: 50},
              {x: 32, y: 25},
            ];

        const posMap: Record<string, {x: number; y: number}> = {};
        teamPlayers.forEach((p, idx) => {
          posMap[p.id] = slots[idx] || {x: 50, y: 50};
        });

        let passEvents = events.filter(
          (ev) =>
            ev.tipo === 'pase_completado' &&
            ev.resultado === 'exito' &&
            ev.teamId === team.id &&
            ev.playerId &&
            ev.jugadorRelacionadoId
        );
        if (selectedPeriod && selectedPeriod > 0) {
          passEvents = passEvents.filter(
            (ev) => (ev.periodo || (ev.minuto <= 45 ? 1 : 2)) === selectedPeriod
          );
        }
        if (selectedPlayerId) {
          passEvents = passEvents.filter(
            (ev) =>
              ev.playerId === selectedPlayerId || ev.jugadorRelacionadoId === selectedPlayerId
          );
        }

        const pairCounts: Record<string, number> = {};
        passEvents.forEach((ev) => {
          const a = ev.playerId!;
          const b = ev.jugadorRelacionadoId!;
          const key = a < b ? `${a}_${b}` : `${b}_${a}`;
          pairCounts[key] = (pairCounts[key] || 0) + 1;
        });

        Object.entries(pairCounts).forEach(([pair, count]) => {
          const [idA, idB] = pair.split('_');
          const pA = posMap[idA];
          const pB = posMap[idB];
          if (!pA || !pB) return;
          const x1 = (pA.x / 100) * w;
          const y1 = (pA.y / 100) * h;
          const x2 = (pB.x / 100) * w;
          const y2 = (pB.y / 100) * h;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = hexToRgba(color, 0.78);
          ctx.lineWidth = Math.min(2 + count * 1.8, 9);
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(String(count), (x1 + x2) / 2, (y1 + y2) / 2 - 4);
        });

        teamPlayers.forEach((p) => {
          const pos = posMap[p.id];
          if (!pos) return;
          const px = (pos.x / 100) * w;
          const py = (pos.y / 100) * h;
          ctx.beginPath();
          ctx.arc(px, py, 16, 0, Math.PI * 2);
          ctx.fillStyle = hexToRgba(color, 0.25);
          ctx.fill();

          ctx.beginPath();
          ctx.arc(px, py, 12, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#FFFFFF';
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(p.numero), px, py);

          ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.font = '600 10px sans-serif';
          ctx.fillText(p.nombre.split(' ')[0], px, py + 20);
        });
      };

      if (selectedTeamId === 'all' || selectedTeamId === localTeam.id) {
        drawNetwork(localTeam, localColor, true);
      }
      if (selectedTeamId === 'all' || selectedTeamId === visitorTeam.id) {
        drawNetwork(visitorTeam, visitorColor, false);
      }
    }
  }, [
    mode,
    events,
    selectedTeamId,
    selectedPeriod,
    selectedPlayerId,
    selectedEventType,
    players,
    localTeam,
    visitorTeam,
    localColor,
    visitorColor,
  ]);

  let shotEvents = events.filter(
    (ev) =>
      (ev.tipo === 'gol' || ev.tipo === 'remate_arco' || ev.tipo === 'remate_fuera') &&
      ev.x !== undefined &&
      ev.y !== undefined
  );
  if (selectedTeamId && selectedTeamId !== 'all') {
    shotEvents = shotEvents.filter((ev) => ev.teamId === selectedTeamId);
  }
  if (selectedPeriod && selectedPeriod > 0) {
    shotEvents = shotEvents.filter(
      (ev) => (ev.periodo || (ev.minuto <= 45 ? 1 : 2)) === selectedPeriod
    );
  }
  if (selectedPlayerId) {
    shotEvents = shotEvents.filter((ev) => ev.playerId === selectedPlayerId);
  }
  if (selectedEventType) {
    shotEvents = shotEvents.filter((ev) => ev.tipo === selectedEventType);
  }

  return (
    <div className="w-full space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 px-1">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full border border-white/80"
              style={{backgroundColor: localColor}}
            />
            <span className="font-medium">{localTeam.nombre}</span>
          </span>
          <span className="text-slate-600">/</span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full border border-white/80"
              style={{backgroundColor: visitorColor}}
            />
            <span className="font-medium">{visitorTeam.nombre}</span>
          </span>
        </div>

        {mode === 'shots' && (
          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" /> Gol
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-blue-400 inline-block" /> Al arco
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rotate-45 border border-rose-400 inline-block" /> Fuera
            </span>
          </div>
        )}
        {mode === 'capture' && (
          <span className="text-[11px] text-emerald-400 font-medium">
            {marker ? `Ubicación fijada (${marker.x}%, ${marker.y}%)` : 'Toca el campo para marcar la zona'}
          </span>
        )}
      </div>

      <div
        ref={pitchRef}
        onPointerDown={handlePointerPick}
        className={`relative w-full aspect-[105/68] rounded-2xl overflow-hidden border border-slate-800 select-none touch-manipulation ${
          mode === 'capture' ? 'cursor-crosshair' : ''
        }`}
        style={{
          background:
            'repeating-linear-gradient(90deg, #0d2a1f 0%, #0d2a1f 10%, #103225 10%, #103225 20%)',
        }}
      >
        <svg
          viewBox="0 0 1050 680"
          className="absolute inset-0 w-full h-full pointer-events-none"
          preserveAspectRatio="none"
        >
          <g stroke="rgba(255,255,255,0.42)" strokeWidth="3" fill="none">
            <rect x="20" y="20" width="1010" height="640" />
            <line x1="525" y1="20" x2="525" y2="660" />
            <circle cx="525" cy="340" r="91.5" />
            <circle cx="525" cy="340" r="4" fill="rgba(255,255,255,0.65)" />
            {/* Left Penalty Area */}
            <rect x="20" y="138" width="165" height="404" />
            <rect x="20" y="248" width="55" height="184" />
            <circle cx="130" cy="340" r="4" fill="rgba(255,255,255,0.65)" />
            <path d="M 185 267 A 91.5 91.5 0 0 1 185 413" />
            {/* Right Penalty Area */}
            <rect x="865" y="138" width="165" height="404" />
            <rect x="975" y="248" width="55" height="184" />
            <circle cx="920" cy="340" r="4" fill="rgba(255,255,255,0.65)" />
            <path d="M 865 267 A 91.5 91.5 0 0 0 865 413" />
            {/* Goals */}
            <rect x="6" y="303" width="14" height="74" stroke="rgba(255,255,255,0.7)" />
            <rect x="1030" y="303" width="14" height="74" stroke="rgba(255,255,255,0.7)" />
          </g>
        </svg>

        <canvas
          ref={canvasRef}
          width={840}
          height={544}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />

        {mode === 'shots' &&
          shotEvents.map((shot) => {
            const isGoal = shot.tipo === 'gol';
            const isOnTarget = shot.tipo === 'remate_arco';
            const player = players.find((p) => p.id === shot.playerId);
            return (
              <button
                key={shot.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedShot(selectedShot?.id === shot.id ? null : shot);
                }}
                style={{left: `${shot.x}%`, top: `${shot.y}%`}}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center cursor-pointer group"
                aria-label={`Disparo min ${shot.minuto}`}
              >
                {isGoal ? (
                  <span className="w-4 h-4 rounded-full bg-emerald-400 border-2 border-white shadow-md group-hover:scale-125 transition-transform" />
                ) : isOnTarget ? (
                  <span className="w-3.5 h-3.5 rounded bg-blue-400 border-2 border-white shadow-md group-hover:scale-125 transition-transform" />
                ) : (
                  <span className="w-3 h-3 rotate-45 border-2 border-rose-400 bg-rose-950/60 group-hover:scale-125 transition-transform" />
                )}
                {player && (
                  <span className="sr-only">
                    {player.nombre} {shot.minuto}&apos;
                  </span>
                )}
              </button>
            );
          })}

        {mode === 'capture' && marker && (
          <div
            style={{left: `${marker.x}%`, top: `${marker.y}%`}}
            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          >
            <div className="w-7 h-7 rounded-full border-2 border-emerald-400 bg-emerald-400/25 flex items-center justify-center">
              <div className="w-2.5 h-2.5 rounded-full bg-white" />
            </div>
          </div>
        )}
      </div>

      {mode === 'shots' && selectedShot && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#101726] border border-slate-800 px-3.5 py-2.5 text-xs">
          <div className="text-slate-200">
            <span className="font-mono font-semibold text-emerald-400 tabular-nums">
              {selectedShot.minuto}&apos;
            </span>{' '}
            ·{' '}
            <span className="font-semibold">
              {players.find((p) => p.id === selectedShot.playerId)?.nombre || 'Jugador'}
            </span>{' '}
            ·{' '}
            <span className="text-slate-400">
              {selectedShot.tipo === 'gol'
                ? 'Gol'
                : selectedShot.tipo === 'remate_arco'
                ? 'Remate al Arco'
                : 'Remate Fuera'}
            </span>
            {selectedShot.notas && <span className="text-slate-400"> · {selectedShot.notas}</span>}
          </div>
          <button
            type="button"
            onClick={() => setSelectedShot(null)}
            className="text-slate-400 hover:text-white text-xs px-2 py-1 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}
    </div>
  );
};
