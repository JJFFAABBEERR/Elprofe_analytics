import React, {useEffect, useRef, useState} from 'react';
import {
  CalendarPlus,
  Camera,
  Check,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {storageService} from '../services/storageService';
import type {Match, Player, PlayerPosition, Team} from '../types/analytics';
import {
  generateSampleCSVTemplate,
  mapColorNameToHex,
  parseMatchSheetCSV,
  type ImportedMatchSheetDraft,
  type ImportedPlayerDraft,
} from '../utils/matchSheetParser';

interface MatchSheetImporterProps {
  teams: Team[];
  activeTeam?: Team;
  defaultContext: 'matches' | 'teams';
  onClose?: () => void;
  onTeamSaved: (teamId: string, feedbackMessage: string) => void;
  onMatchCreated: (match: Match, openCapture: boolean, feedbackMessage: string) => void;
}

type InputMode = 'image' | 'csv' | 'paste';

function normalizeName(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function compressImageToBase64(file: File): Promise<{base64: string; mimeType: string; previewUrl: string}> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1500;
        let {width, height} = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('No se pudo procesar la imagen en el navegador.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        URL.revokeObjectURL(objectUrl);
        resolve({
          base64: dataUrl.split(',')[1] || '',
          mimeType: 'image/jpeg',
          previewUrl: dataUrl,
        });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer la imagen seleccionada.'));
    };
    img.src = objectUrl;
  });
}

export const MatchSheetImporter: React.FC<MatchSheetImporterProps> = ({
  teams,
  activeTeam,
  defaultContext,
  onClose,
  onTeamSaved,
  onMatchCreated,
}) => {
  const [inputMode, setInputMode] = useState<InputMode>('image');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [draft, setDraft] = useState<ImportedMatchSheetDraft | null>(null);
  const [openImmediately, setOpenImmediately] = useState(defaultContext === 'matches');

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setOpenImmediately(defaultContext === 'matches');
  }, [defaultContext]);

  const handleImageFile = async (file: File) => {
    setErrorMsg('');
    setErrorCode(null);
    setLoading(true);
    try {
      const {base64, mimeType, previewUrl} = await compressImageToBase64(file);
      setImagePreviewUrl(previewUrl);

      const res = await fetch('/api/gemini/extract-team', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({imageBase64: base64, mimeType}),
      });
      const json = (await res.json()) as {
        extracted?: {
          nombre?: string;
          ciudad?: string;
          categoria?: string;
          entrenador?: string;
          asistente?: string;
          preparador?: string;
          delegado?: string;
          colorUniforme?: string;
          rivalNombre?: string;
          rivalColorUniforme?: string;
          fecha?: string;
          hora?: string;
          estadio?: string;
          players?: Array<Record<string, unknown>>;
          rivalPlayers?: Array<Record<string, unknown>>;
        };
        error?: string;
        code?: string;
      };

      if (!res.ok || !json.extracted) {
        if (json.code) setErrorCode(json.code);
        throw new Error(json.error || 'No se pudo analizar la imagen.');
      }

      const raw = json.extracted;
      const mapPlayers = (arr?: Array<Record<string, unknown>>): ImportedPlayerDraft[] =>
        (arr || [])
          .filter((p) => p?.nombre && String(p.nombre).trim().length > 0)
          .map((p, idx) => {
            const rawPos = String(p.posicion || '').toUpperCase();
            const pos = (['POR', 'DEF', 'MED', 'DEL'].includes(rawPos)
              ? rawPos
              : Number(p.numero) === 1
                ? 'POR'
                : 'MED') as PlayerPosition;
            const foot =
              p.pieDominante === 'Izquierdo' || p.pieDominante === 'Ambos'
                ? p.pieDominante
                : 'Derecho';
            const num = Math.round(Number(p.numero));
            return {
              numero: Number.isFinite(num) && num >= 0 ? num : idx + 1,
              nombre: String(p.nombre).trim(),
              posicion: pos,
              nacionalidad: String(p.nacionalidad || 'Colombiana').trim(),
              pieDominante: foot,
              estatura: Number(p.estatura) || 178,
              peso: Number(p.peso) || 74,
              isStartingDefault:
                p.isStartingDefault !== undefined ? Boolean(p.isStartingDefault) : idx < 11,
            };
          });

      const nombre = String(raw.nombre || 'Nuevo Club').trim();
      const rivalNombre = String(raw.rivalNombre || '').trim();
      setDraft({
        nombre,
        escudo: nombre.slice(0, 2).toUpperCase(),
        ciudad: String(raw.ciudad || 'Por definir').trim(),
        categoria: String(raw.categoria || 'Profesional').trim(),
        entrenador: String(raw.entrenador || 'Por definir').trim(),
        asistente: String(raw.asistente || '').trim(),
        preparador: String(raw.preparador || '').trim(),
        delegado: String(raw.delegado || '').trim(),
        colorUniforme: mapColorNameToHex(raw.colorUniforme, '#6366f1'),
        rivalNombre,
        rivalColorUniforme: mapColorNameToHex(raw.rivalColorUniforme, '#f59e0b'),
        fecha:
          raw.fecha && /^\d{4}-\d{2}-\d{2}$/.test(raw.fecha)
            ? raw.fecha
            : new Date().toISOString().slice(0, 10),
        hora: raw.hora ? String(raw.hora).slice(0, 5) : '15:00',
        estadio: String(raw.estadio || 'Estadio Principal').trim(),
        hasMatchMetadata: Boolean(rivalNombre || raw.estadio || raw.fecha),
        players: mapPlayers(raw.players),
        rivalPlayers: mapPlayers(raw.rivalPlayers),
        sourceLabel: `Imagen: ${file.name}`,
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Error procesando la imagen.');
    } finally {
      setLoading(false);
    }
  };

  const handleCSVFile = async (file: File) => {
    setErrorMsg('');
    setImagePreviewUrl(null);
    try {
      const text = await file.text();
      const parsed = parseMatchSheetCSV(text, `Archivo: ${file.name}`);
      if (parsed.players.length === 0 && !parsed.hasMatchMetadata) {
        setErrorMsg(
          'No se detectaron jugadores ni datos de partido en el archivo. Usa el formato CSV de ejemplo.'
        );
        return;
      }
      setDraft(parsed);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo leer el archivo CSV.');
    }
  };

  const handleLoadAttachedSample = async () => {
    setErrorMsg('');
    setImagePreviewUrl(null);
    setLoading(true);
    try {
      const res = await fetch('/assets/aistudio/image0.jpeg_82826b72.csv');
      if (!res.ok) throw new Error('No se encontró el archivo de planilla adjunta.');
      const text = await res.text();
      const parsed = parseMatchSheetCSV(text, 'Planilla Adjunta (Pernia F.C.)');
      setDraft(parsed);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Error cargando planilla adjunta.');
    } finally {
      setLoading(false);
    }
  };

  const handleProcessPaste = () => {
    setErrorMsg('');
    setImagePreviewUrl(null);
    if (!pasteText.trim()) {
      setErrorMsg('Pega una lista de jugadores o el contenido CSV antes de procesar.');
      return;
    }
    const parsed = parseMatchSheetCSV(pasteText, 'Lista pegada');
    if (parsed.players.length === 0) {
      setErrorMsg(
        'No se pudieron detectar jugadores. Ejemplo válido: "12, David Maya" o "12 David Maya".'
      );
      return;
    }
    setDraft(parsed);
  };

  const handleDownloadTemplate = () => {
    const csv = generateSampleCSVTemplate();
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plantilla_planilla_partido.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  // Upserts a team (reusing existing club if same normalized name) and syncs players cleanly
  const persistTeamWithPlayers = (
    teamMeta: {
      nombre: string;
      escudo?: string;
      ciudad: string;
      categoria: string;
      entrenador: string;
      asistente?: string;
      preparador?: string;
      colorUniforme: string;
    },
    playerDrafts: ImportedPlayerDraft[],
    prefix: string
  ): {team: Team; playersCount: number} => {
    const existingTeam = teams.find(
      (t) => normalizeName(t.nombre) === normalizeName(teamMeta.nombre)
    );
    const teamId = existingTeam ? existingTeam.id : `team-${prefix}-${Date.now()}`;
    const team: Team = {
      id: teamId,
      nombre: teamMeta.nombre.trim().slice(0, 100) || 'Club',
      escudo: (teamMeta.escudo || teamMeta.nombre.slice(0, 2)).toUpperCase().slice(0, 6),
      ciudad: (teamMeta.ciudad || existingTeam?.ciudad || 'Por definir').slice(0, 80),
      categoria: (teamMeta.categoria || existingTeam?.categoria || 'Profesional').slice(0, 80),
      entrenador: (teamMeta.entrenador || existingTeam?.entrenador || 'Por definir').slice(0, 100),
      ...(teamMeta.asistente || existingTeam?.asistente
        ? {asistente: (teamMeta.asistente || existingTeam?.asistente || '').slice(0, 100)}
        : {}),
      ...(teamMeta.preparador || existingTeam?.preparador
        ? {preparador: (teamMeta.preparador || existingTeam?.preparador || '').slice(0, 100)}
        : {}),
      colorUniforme: /^#[0-9a-fA-F]{6}$/.test(teamMeta.colorUniforme)
        ? teamMeta.colorUniforme
        : '#6366f1',
    };

    storageService.upsertTeam(team);

    const existingRoster = storageService.getPlayers(teamId);
    const stamp = Date.now();
    const playersToSave: Player[] = playerDrafts
      .filter((p) => p.nombre.trim().length > 0)
      .map((p, idx) => {
        const matchedExisting = existingRoster.find(
          (ep) =>
            normalizeName(ep.nombre) === normalizeName(p.nombre) ||
            (ep.numero === p.numero && p.numero > 0)
        );
        return {
          id: matchedExisting ? matchedExisting.id : `p-${prefix}-${stamp}-${idx}`,
          teamId,
          nombre: p.nombre.trim().slice(0, 120),
          numero: Math.max(0, Math.min(999, Math.round(Number(p.numero) || idx + 1))),
          posicion: p.posicion,
          nacionalidad: p.nacionalidad || 'Colombiana',
          pieDominante: p.pieDominante,
          estatura: p.estatura,
          peso: p.peso,
          isStartingDefault: p.isStartingDefault,
        };
      });

    if (playersToSave.length > 0) {
      storageService.upsertPlayersBatch(playersToSave);
    }

    return {team, playersCount: playersToSave.length};
  };

  const handleSaveAsNewClubOnly = () => {
    if (!draft || !draft.nombre.trim()) return;
    const {team, playersCount} = persistTeamWithPlayers(
      {
        nombre: draft.nombre,
        escudo: draft.escudo,
        ciudad: draft.ciudad,
        categoria: draft.categoria,
        entrenador: draft.entrenador,
        asistente: draft.asistente,
        preparador: draft.preparador,
        colorUniforme: draft.colorUniforme,
      },
      draft.players,
      'imp'
    );
    setDraft(null);
    setImagePreviewUrl(null);
    onTeamSaved(
      team.id,
      `Club "${team.nombre}" guardado con ${playersCount} jugador(es).`
    );
  };

  const handleAppendToCurrentClub = () => {
    if (!draft || !activeTeam) return;
    const {playersCount} = persistTeamWithPlayers(
      {
        nombre: activeTeam.nombre,
        escudo: activeTeam.escudo,
        ciudad: activeTeam.ciudad,
        categoria: activeTeam.categoria,
        entrenador: activeTeam.entrenador,
        asistente: activeTeam.asistente,
        preparador: activeTeam.preparador,
        colorUniforme: activeTeam.colorUniforme,
      },
      draft.players,
      'app'
    );
    setDraft(null);
    setImagePreviewUrl(null);
    onTeamSaved(
      activeTeam.id,
      `${playersCount} jugador(es) importado(s) en ${activeTeam.nombre}.`
    );
  };

  const handleCreateTeamsAndMatch = () => {
    if (!draft || !draft.nombre.trim()) return;
    const rivalName =
      draft.rivalNombre.trim() ||
      teams.find((t) => normalizeName(t.nombre) !== normalizeName(draft.nombre))?.nombre ||
      'Equipo Visitante';

    const localSaved = persistTeamWithPlayers(
      {
        nombre: draft.nombre,
        escudo: draft.escudo,
        ciudad: draft.ciudad,
        categoria: draft.categoria,
        entrenador: draft.entrenador,
        asistente: draft.asistente,
        preparador: draft.preparador,
        colorUniforme: draft.colorUniforme,
      },
      draft.players,
      'loc'
    );

    const existingRival = teams.find(
      (t) => normalizeName(t.nombre) === normalizeName(rivalName) && t.id !== localSaved.team.id
    );
    const visitorSaved = persistTeamWithPlayers(
      {
        nombre: rivalName,
        escudo: existingRival?.escudo || rivalName.slice(0, 2).toUpperCase(),
        ciudad: existingRival?.ciudad || draft.ciudad || 'Por definir',
        categoria: existingRival?.categoria || draft.categoria || 'Profesional',
        entrenador: existingRival?.entrenador || 'Por definir',
        colorUniforme: existingRival?.colorUniforme || draft.rivalColorUniforme || '#f59e0b',
      },
      draft.rivalPlayers,
      'vis'
    );

    const match: Match = {
      id: `match-imp-${Date.now()}`,
      localTeamId: localSaved.team.id,
      visitorTeamId: visitorSaved.team.id,
      fecha: draft.fecha || new Date().toISOString().slice(0, 10),
      hora: draft.hora || '15:00',
      estadio: draft.estadio.trim() || 'Estadio Principal',
      estado: openImmediately ? 'live' : 'scheduled',
      golesLocal: 0,
      golesVisitante: 0,
      possessionLocalSeconds: 0,
      possessionVisitorSeconds: 0,
      currentPeriod: 1,
      periodDuration: 45,
    };

    storageService.saveMatch(match);
    setDraft(null);
    setImagePreviewUrl(null);
    onMatchCreated(
      match,
      openImmediately,
      `Partido "${localSaved.team.nombre} vs ${visitorSaved.team.nombre}" creado con ${localSaved.playersCount} jugadores.`
    );
  };

  const startersCount = draft ? draft.players.filter((p) => p.isStartingDefault).length : 0;
  const subsCount = draft ? draft.players.length - startersCount : 0;

  return (
    <div className="rounded-2xl bg-[#090D16] border border-indigo-500/50 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div>
          <h3 className="text-sm sm:text-base font-display font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Importador Rápido de Planilla (Imagen o CSV)</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Extrae equipos, titulares, suplentes y programación del partido en un solo paso.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cerrar</span>
          </button>
        )}
      </div>

      {/* Mode Switcher */}
      {!draft && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#101726] border border-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setInputMode('image');
                setErrorMsg('');
              }}
              className={`min-h-[42px] px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                inputMode === 'image'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5 shrink-0" />
              <span>Imagen / Foto</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setInputMode('csv');
                setErrorMsg('');
              }}
              className={`min-h-[42px] px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                inputMode === 'csv'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
              <span>Archivo CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setInputMode('paste');
                setErrorMsg('');
              }}
              className={`min-h-[42px] px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                inputMode === 'paste'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
              <span>Pegar Lista</span>
            </button>
          </div>

          {inputMode === 'image' && (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file && file.type.startsWith('image/')) handleImageFile(file);
              }}
              className="rounded-2xl border border-dashed border-emerald-700/70 bg-[#101726]/80 p-5 sm:p-6 text-center space-y-3"
            >
              <div className="w-11 h-11 rounded-2xl bg-emerald-950/80 border border-emerald-700/50 flex items-center justify-center mx-auto text-emerald-400">
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Camera className="w-5 h-5" />}
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">
                  {loading
                    ? 'Leyendo planilla con IA...'
                    : 'Sube una foto o captura de la planilla del partido'}
                </p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Detecta automáticamente equipo local, rival, fecha, hora, estadio, cuerpo técnico,
                  titulares y suplentes.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => imageInputRef.current?.click()}
                  className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{loading ? 'Procesando...' : 'Seleccionar o Tomar Foto'}</span>
                </button>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImageFile(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </div>
            </div>
          )}

          {inputMode === 'csv' && (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) handleCSVFile(file);
              }}
              className="rounded-2xl border border-dashed border-indigo-700/70 bg-[#101726]/80 p-5 sm:p-6 text-center space-y-3"
            >
              <div className="w-11 h-11 rounded-2xl bg-indigo-950/80 border border-indigo-700/50 flex items-center justify-center mx-auto text-indigo-400">
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">
                  Importar planilla de partido o listado de jugadores (.CSV)
                </p>
                <p className="text-xs text-slate-400 max-w-lg mx-auto">
                  Compatible con planillas completas (<code>team_a</code>, <code>team_b</code>,{' '}
                  <code>starting_players</code>, <code>substitutes</code>) y tablas simples de
                  dorsal + nombre.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => csvInputRef.current?.click()}
                  className="min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Subir Archivo CSV</span>
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleLoadAttachedSample}
                  className="min-h-[44px] px-4 rounded-xl border border-emerald-700/70 bg-emerald-950/50 hover:bg-emerald-900/50 text-emerald-200 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Cargar Planilla Adjunta (Pernia F.C.)</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-[#090D16] hover:bg-slate-800 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Plantilla CSV</span>
                </button>
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv,text/csv,text/plain"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleCSVFile(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </div>
            </div>
          )}

          {inputMode === 'paste' && (
            <div className="rounded-2xl border border-slate-800 bg-[#101726] p-4 space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-white">
                  Pega la lista de jugadores o el contenido CSV aquí
                </label>
                <p className="text-[11px] text-slate-400">
                  Acepta formato de WhatsApp (ej. &quot;12 David Maya&quot;), columnas separadas por coma o planilla completa.
                </p>
              </div>
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={6}
                placeholder={'12 David Maya\n6 Tomas Orejarena\n10 Santiago Espinoza\n9 Jair Steven Maturana'}
                className="w-full bg-[#090D16] border border-slate-800 focus:border-indigo-500 rounded-xl p-3 text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none"
              />
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={handleProcessPaste}
                  className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                >
                  Procesar Lista
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-rose-950/60 border border-rose-800/70 px-3.5 py-3 text-xs text-rose-200 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <span className="leading-relaxed">{errorMsg}</span>
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setErrorCode(null);
              }}
              className="text-rose-300 hover:text-white cursor-pointer shrink-0 p-0.5"
              aria-label="Cerrar error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {(inputMode === 'image' || errorCode === 'BILLING_REQUIRED') && (
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-rose-800/40">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setErrorCode(null);
                  setInputMode('csv');
                }}
                className="min-h-[34px] px-3 rounded-lg bg-[#101726] hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-white cursor-pointer"
              >
                Importar por Archivo CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorCode(null);
                  handleLoadAttachedSample();
                }}
                className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
              >
                Cargar Planilla Adjunta (Pernia F.C.)
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setErrorCode(null);
                  setInputMode('paste');
                }}
                className="min-h-[34px] px-3 rounded-lg bg-[#101726] hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-white cursor-pointer"
              >
                Pegar Lista Manual
              </button>
            </div>
          )}
        </div>
      )}

      {/* Editable Preview */}
      {draft && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              Origen: <strong className="text-slate-200">{draft.sourceLabel || 'Importado'}</strong>
              <span aria-hidden="true"> · </span>
              <span className="font-mono tabular-nums text-emerald-400">
                {draft.players.length} jugadores ({startersCount} titulares · {subsCount} suplentes)
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setImagePreviewUrl(null);
              }}
              className="text-xs text-indigo-300 hover:text-white underline cursor-pointer"
            >
              Cargar otro archivo o imagen
            </button>
          </div>

          {imagePreviewUrl && (
            <div className="rounded-xl border border-slate-800 bg-[#101726] p-2.5 flex items-center gap-3">
              <img
                src={imagePreviewUrl}
                alt="Planilla subida"
                className="w-16 h-16 object-cover rounded-lg border border-slate-700 shrink-0"
              />
              <div className="text-xs text-slate-300 min-w-0">
                <p className="font-semibold text-white">Imagen procesada</p>
                <p className="text-slate-400">
                  Verifica y ajusta cualquier nombre, dorsal o posición antes de guardar.
                </p>
              </div>
            </div>
          )}

          {/* Match + Teams Metadata */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Primary Team */}
            <div className="rounded-xl bg-[#101726] border border-slate-800 p-3.5 space-y-2.5">
              <h4 className="text-xs font-display font-bold text-white flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-indigo-400" />
                <span>Equipo Principal (Local en Planilla)</span>
              </h4>
              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-9">
                  <label className="block text-[11px] text-slate-400 mb-1">Club</label>
                  <input
                    type="text"
                    value={draft.nombre}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        nombre: e.target.value,
                        escudo: e.target.value.slice(0, 2).toUpperCase(),
                      })
                    }
                    className="w-full min-h-[38px] bg-[#090D16] border border-slate-800 rounded-lg px-2.5 text-xs text-white"
                  />
                </div>
                <div className="col-span-3">
                  <label className="block text-[11px] text-slate-400 mb-1">Uniforme</label>
                  <input
                    type="color"
                    value={draft.colorUniforme}
                    onChange={(e) => setDraft({...draft, colorUniforme: e.target.value})}
                    className="w-full h-[38px] bg-[#090D16] border border-slate-800 rounded-lg px-1 cursor-pointer"
                  />
                </div>
                <div className="col-span-6">
                  <label className="block text-[11px] text-slate-400 mb-1">Ciudad</label>
                  <input
                    type="text"
                    value={draft.ciudad}
                    onChange={(e) => setDraft({...draft, ciudad: e.target.value})}
                    className="w-full min-h-[38px] bg-[#090D16] border border-slate-800 rounded-lg px-2.5 text-xs text-white"
                  />
                </div>
                <div className="col-span-6">
                  <label className="block text-[11px] text-slate-400 mb-1">Director Técnico</label>
                  <input
                    type="text"
                    value={draft.entrenador}
                    onChange={(e) => setDraft({...draft, entrenador: e.target.value})}
                    className="w-full min-h-[38px] bg-[#090D16] border border-slate-800 rounded-lg px-2.5 text-xs text-white"
                  />
                </div>
                <div className="col-span-6">
                  <label className="block text-[11px] text-slate-400 mb-1">Asistente técnico</label>
                  <input
                    type="text"
                    value={draft.asistente}
                    onChange={(e) => setDraft({...draft, asistente: e.target.value})}
                    placeholder="Opcional"
                    className="w-full min-h-[38px] bg-[#090D16] border border-slate-800 rounded-lg px-2.5 text-xs text-white"
                  />
                </div>
                <div className="col-span-6">
                  <label className="block text-[11px] text-slate-400 mb-1">Prep. Físico / Kines.</label>
                  <input
                    type="text"
                    value={draft.preparador}
                    onChange={(e) => setDraft({...draft, preparador: e.target.value})}
                    placeholder="Opcional"
                    className="w-full min-h-[38px] bg-[#090D16] border border-slate-800 rounded-lg px-2.5 text-xs text-white"
                  />
                </div>
              </div>
            </div>

            {/* Match & Opponent Info */}
            <div className="rounded-xl bg-[#101726] border border-slate-800 p-3.5 space-y-2.5">
              <h4 className="text-xs font-display font-bold text-white flex items-center gap-1.5">
                <CalendarPlus className="w-3.5 h-3.5 text-emerald-400" />
                <span>Datos del Partido y Equipo Rival</span>
              </h4>
              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-9">
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Equipo Rival (Visitante)
                  </label>
                  <input
                    type="text"
                    list="existing-teams-datalist"
                    value={draft.rivalNombre}
                    onChange={(e) => setDraft({...draft, rivalNombre: e.target.value})}
                    placeholder="Ej. Selección Rda"
                    className="w-full min-h-[38px] bg-[#090D16] border border-slate-800 rounded-lg px-2.5 text-xs text-white"
                  />
                  <datalist id="existing-teams-datalist">
                    {teams.map((t) => (
                      <option key={t.id} value={t.nombre} />
                    ))}
                  </datalist>
                </div>
                <div className="col-span-3">
                  <label className="block text-[11px] text-slate-400 mb-1">Uniforme</label>
                  <input
                    type="color"
                    value={draft.rivalColorUniforme}
                    onChange={(e) => setDraft({...draft, rivalColorUniforme: e.target.value})}
                    className="w-full h-[38px] bg-[#090D16] border border-slate-800 rounded-lg px-1 cursor-pointer"
                  />
                </div>
                <div className="col-span-6">
                  <label className="block text-[11px] text-slate-400 mb-1">Fecha</label>
                  <input
                    type="date"
                    value={draft.fecha}
                    onChange={(e) => setDraft({...draft, fecha: e.target.value})}
                    className="w-full min-h-[38px] bg-[#090D16] border border-slate-800 rounded-lg px-2.5 text-xs text-white"
                  />
                </div>
                <div className="col-span-6">
                  <label className="block text-[11px] text-slate-400 mb-1">Hora</label>
                  <input
                    type="time"
                    value={draft.hora}
                    onChange={(e) => setDraft({...draft, hora: e.target.value})}
                    className="w-full min-h-[38px] bg-[#090D16] border border-slate-800 rounded-lg px-2.5 text-xs text-white"
                  />
                </div>
                <div className="col-span-12">
                  <label className="block text-[11px] text-slate-400 mb-1">Estadio / Cancha</label>
                  <input
                    type="text"
                    value={draft.estadio}
                    onChange={(e) => setDraft({...draft, estadio: e.target.value})}
                    placeholder="Ej. Mora Mora"
                    className="w-full min-h-[38px] bg-[#090D16] border border-slate-800 rounded-lg px-2.5 text-xs text-white"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Players Editable List */}
          <div className="rounded-xl bg-[#101726] border border-slate-800 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white tabular-nums">
                Plantilla ({draft.players.length} jugadores · {startersCount} Titulares · {subsCount} Suplentes)
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {draft.players.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        players: draft.players.map((p, idx) => ({
                          ...p,
                          isStartingDefault: idx < 11,
                        })),
                      })
                    }
                    className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer"
                  >
                    11 Primeros Titulares
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      players: [
                        ...draft.players,
                        {
                          numero: draft.players.length + 1,
                          nombre: '',
                          posicion: 'MED',
                          nacionalidad: 'Colombiana',
                          pieDominante: 'Derecho',
                          estatura: 178,
                          peso: 74,
                          isStartingDefault: startersCount < 11,
                        },
                      ],
                    })
                  }
                  className="min-h-[34px] px-2.5 rounded-lg bg-indigo-600/80 hover:bg-indigo-600 text-[11px] font-semibold text-white flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Jugador
                </button>
              </div>
            </div>

            {draft.players.length === 0 ? (
              <p className="text-xs text-slate-400 py-3 text-center">
                No hay jugadores en la lista. Agrega filas manualmente o sube otro archivo.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                {draft.players.map((dp, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-1.5 items-center bg-[#090D16] border border-slate-800 rounded-lg p-1.5 sm:p-2"
                  >
                    <input
                      type="number"
                      value={dp.numero}
                      onChange={(e) => {
                        const next = [...draft.players];
                        next[idx] = {...dp, numero: Number(e.target.value)};
                        setDraft({...draft, players: next});
                      }}
                      className="col-span-2 sm:col-span-1 min-h-[36px] bg-[#101726] border border-slate-800 rounded px-1.5 text-xs font-mono text-white text-center tabular-nums"
                      aria-label="Dorsal"
                    />
                    <input
                      type="text"
                      value={dp.nombre}
                      onChange={(e) => {
                        const next = [...draft.players];
                        next[idx] = {...dp, nombre: e.target.value};
                        setDraft({...draft, players: next});
                      }}
                      placeholder="Nombre jugador"
                      className="col-span-5 sm:col-span-6 min-h-[36px] bg-[#101726] border border-slate-800 rounded px-2 text-xs text-white"
                    />
                    <select
                      value={dp.posicion}
                      onChange={(e) => {
                        const next = [...draft.players];
                        next[idx] = {...dp, posicion: e.target.value as PlayerPosition};
                        setDraft({...draft, players: next});
                      }}
                      className="col-span-2 min-h-[36px] bg-[#101726] border border-slate-800 rounded px-1 text-xs text-white"
                    >
                      <option value="POR">POR</option>
                      <option value="DEF">DEF</option>
                      <option value="MED">MED</option>
                      <option value="DEL">DEL</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...draft.players];
                        next[idx] = {...dp, isStartingDefault: !dp.isStartingDefault};
                        setDraft({...draft, players: next});
                      }}
                      className={`col-span-2 min-h-[36px] rounded px-1 text-[11px] font-semibold cursor-pointer ${
                        dp.isStartingDefault
                          ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {dp.isStartingDefault ? 'Titular' : 'Sup.'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          players: draft.players.filter((_, i) => i !== idx),
                        })
                      }
                      className="col-span-1 min-h-[36px] flex items-center justify-center text-slate-400 hover:text-rose-400 cursor-pointer"
                      aria-label="Quitar jugador"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Save Actions Footer */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-800">
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={openImmediately}
                onChange={(e) => setOpenImmediately(e.target.checked)}
              />
              <span>Abrir el partido en Captura inmediatamente al crearlo</span>
            </label>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setImagePreviewUrl(null);
                }}
                className="min-h-[42px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Descartar
              </button>
              {activeTeam && defaultContext === 'teams' && (
                <button
                  type="button"
                  onClick={handleAppendToCurrentClub}
                  className="min-h-[42px] px-3.5 rounded-xl border border-slate-700 bg-[#101726] hover:bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  Agregar a {activeTeam.nombre}
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveAsNewClubOnly}
                className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white cursor-pointer"
              >
                Guardar Solo Club
              </button>
              <button
                type="button"
                onClick={handleCreateTeamsAndMatch}
                className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Crear Equipos y Partido</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
