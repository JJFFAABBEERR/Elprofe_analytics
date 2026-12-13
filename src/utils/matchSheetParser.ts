import type {PlayerPosition} from '../types/analytics';

export interface ImportedPlayerDraft {
  numero: number;
  nombre: string;
  posicion: PlayerPosition;
  nacionalidad: string;
  pieDominante: 'Derecho' | 'Izquierdo' | 'Ambos';
  estatura: number;
  peso: number;
  isStartingDefault: boolean;
}

export interface ImportedMatchSheetDraft {
  nombre: string;
  escudo: string;
  ciudad: string;
  categoria: string;
  entrenador: string;
  asistente: string;
  preparador: string;
  delegado: string;
  colorUniforme: string;
  rivalNombre: string;
  rivalColorUniforme: string;
  fecha: string;
  hora: string;
  estadio: string;
  hasMatchMetadata: boolean;
  players: ImportedPlayerDraft[];
  rivalPlayers: ImportedPlayerDraft[];
  sourceLabel?: string;
}

const COLOR_NAME_MAP: Array<[RegExp, string]> = [
  [/blan[ck]|white/i, '#f8fafc'],
  [/negro|black/i, '#1e293b'],
  [/verde|green/i, '#10b981'],
  [/azul\s*oscuro|marino|navy/i, '#1e3a8a'],
  [/celeste|sky|cielo/i, '#38bdf8'],
  [/azul|blue/i, '#3b82f6'],
  [/rojo|red|escarlata/i, '#ef4444'],
  [/vinotinto|granate|burgundy/i, '#881337'],
  [/amarillo|yellow|oro|dorado/i, '#f59e0b'],
  [/naranja|orange/i, '#f97316'],
  [/morado|violeta|purple|lila/i, '#8b5cf6'],
  [/rosa|rosado|pink|fucsia/i, '#ec4899'],
  [/gris|gray|grey|plata/i, '#64748b'],
];

export function mapColorNameToHex(raw?: string, fallback = '#6366f1'): string {
  const val = (raw || '').trim();
  if (!val) return fallback;
  if (/^#[0-9a-fA-F]{6}$/.test(val)) return val;
  if (/^#[0-9a-fA-F]{3}$/.test(val)) {
    return `#${val[1]}${val[1]}${val[2]}${val[2]}${val[3]}${val[3]}`;
  }
  for (const [regex, hex] of COLOR_NAME_MAP) {
    if (regex.test(val)) return hex;
  }
  return fallback;
}

function normalizeTextKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function detectDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 12).join('\n');
  const commaCount = (sample.match(/,/g) || []).length;
  const semiCount = (sample.match(/;/g) || []).length;
  const tabCount = (sample.match(/\t/g) || []).length;
  if (tabCount > commaCount && tabCount >= semiCount) return '\t';
  if (semiCount > commaCount) return ';';
  return ',';
}

function parsePosition(raw?: string, shirtNumber?: number): PlayerPosition {
  const val = (raw || '').trim().toUpperCase();
  if (val === 'POR' || val === 'GK' || val.includes('ARQ') || val.includes('PORT')) return 'POR';
  if (val === 'DEF' || val === 'DF' || val.includes('DEF') || val.includes('LAT')) return 'DEF';
  if (val === 'MED' || val === 'MF' || val === 'MC' || val.includes('VOL') || val.includes('MED')) {
    return 'MED';
  }
  if (val === 'DEL' || val === 'FW' || val === 'ST' || val.includes('DEL') || val.includes('ATAC')) {
    return 'DEL';
  }
  return shirtNumber === 1 ? 'POR' : 'MED';
}

function parseJerseyNumber(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const num = Number(String(raw).replace(',', '.').trim());
  if (!Number.isFinite(num) || num < 0 || num > 999) return fallback;
  return Math.round(num);
}

function normalizeTime(raw: string): string {
  const cleaned = raw.trim();
  const match = cleaned.match(/^(\d{1,2}):(\d{2})(?::\d{2})?/);
  if (match) {
    return `${match[1].padStart(2, '0')}:${match[2]}`;
  }
  return cleaned.slice(0, 16) || '15:00';
}

function normalizeDate(raw: string): string {
  const cleaned = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return cleaned;
  const dmy = cleaned.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return new Date().toISOString().slice(0, 10);
}

function cleanPlayerName(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/^[-–•\s]+/, '')
    .trim();
}

export function parseMatchSheetCSV(
  rawText: string,
  sourceLabel = 'CSV / Texto'
): ImportedMatchSheetDraft {
  const lines = rawText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const today = new Date().toISOString().slice(0, 10);
  const draft: ImportedMatchSheetDraft = {
    nombre: '',
    escudo: '',
    ciudad: '',
    categoria: 'Profesional',
    entrenador: '',
    asistente: '',
    preparador: '',
    delegado: '',
    colorUniforme: '#6366f1',
    rivalNombre: '',
    rivalColorUniforme: '#f59e0b',
    fecha: today,
    hora: '15:00',
    estadio: '',
    hasMatchMetadata: false,
    players: [],
    rivalPlayers: [],
    sourceLabel,
  };

  if (lines.length === 0) return draft;

  const delimiter = detectDelimiter(lines);
  let currentSection: 'meta' | 'starters' | 'subs' = 'meta';
  let sawSectionMarker = false;
  let tableHeaderMap: Record<string, number> | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const cols = splitDelimitedLine(line, delimiter).map((c) => c.replace(/^"|"$/g, '').trim());
    const nonEmptyCols = cols.filter((c) => c.length > 0);
    if (nonEmptyCols.length === 0) continue;

    const firstNorm = normalizeTextKey(cols[0] || '');

    // Section switches (e.g., starting_players / substitutes / titulares / suplentes)
    if (
      nonEmptyCols.length === 1 &&
      [
        'starting_players',
        'starters',
        'titulares',
        'alineacion_titular',
        'inicialistas',
        'once_inicial',
      ].includes(firstNorm)
    ) {
      currentSection = 'starters';
      sawSectionMarker = true;
      tableHeaderMap = null;
      continue;
    }

    if (
      nonEmptyCols.length === 1 &&
      ['substitutes', 'subs', 'suplentes', 'banca', 'emergentes', 'reservas'].includes(firstNorm)
    ) {
      currentSection = 'subs';
      sawSectionMarker = true;
      tableHeaderMap = null;
      continue;
    }

    // Detect player table header rows
    const joinedNorm = cols.map(normalizeTextKey);
    const hasNameCol = joinedNorm.some((k) =>
      ['player_name', 'nombre', 'jugador', 'name', 'player'].includes(k)
    );
    const hasNumberCol = joinedNorm.some((k) =>
      ['shirt_number', 'numero', 'dorsal', 'no', 'nro', 'number'].includes(k)
    );

    if (hasNameCol || (hasNumberCol && cols.length >= 2)) {
      tableHeaderMap = {};
      joinedNorm.forEach((k, idx) => {
        if (['shirt_number', 'numero', 'dorsal', 'no', 'nro', 'number'].includes(k)) {
          tableHeaderMap!.number = idx;
        } else if (['player_name', 'nombre', 'jugador', 'name', 'player'].includes(k)) {
          tableHeaderMap!.name = idx;
        } else if (['posicion', 'position', 'pos'].includes(k)) {
          tableHeaderMap!.pos = idx;
        } else if (['nacionalidad', 'nationality', 'pais'].includes(k)) {
          tableHeaderMap!.nat = idx;
        } else if (['piedominante', 'pie_dominante', 'pie', 'foot'].includes(k)) {
          tableHeaderMap!.foot = idx;
        } else if (['estatura', 'altura', 'height'].includes(k)) {
          tableHeaderMap!.height = idx;
        } else if (['peso', 'weight'].includes(k)) {
          tableHeaderMap!.weight = idx;
        } else if (['titular', 'starting', 'isstarting', 'starter'].includes(k)) {
          tableHeaderMap!.starter = idx;
        }
      });
      if (currentSection === 'meta') {
        currentSection = 'starters';
      }
      continue;
    }

    // Handle metadata key,value pairs (when in meta section and not numeric first column)
    const firstIsNumber = /^\d+(?:[.,]\d+)?$/.test(cols[0] || '');
    if (currentSection === 'meta' && !firstIsNumber && cols.length >= 2) {
      const value = cols.slice(1).join(', ').trim();
      if (!value) continue;

      if (['team_a', 'equipo_a', 'local', 'team_local', 'equipo_local', 'club', 'team'].includes(firstNorm)) {
        draft.nombre = value;
        draft.hasMatchMetadata = true;
        continue;
      }
      if (['team_b', 'equipo_b', 'visitante', 'team_visitor', 'equipo_visitante', 'rival'].includes(firstNorm)) {
        draft.rivalNombre = value;
        draft.hasMatchMetadata = true;
        continue;
      }
      if (['match_date', 'fecha', 'date'].includes(firstNorm)) {
        draft.fecha = normalizeDate(value);
        draft.hasMatchMetadata = true;
        continue;
      }
      if (['match_time', 'hora', 'time'].includes(firstNorm)) {
        draft.hora = normalizeTime(value);
        draft.hasMatchMetadata = true;
        continue;
      }
      if (['city', 'ciudad'].includes(firstNorm)) {
        draft.ciudad = value;
        continue;
      }
      if (['stadium', 'estadio', 'cancha', 'escenario'].includes(firstNorm)) {
        draft.estadio = value;
        draft.hasMatchMetadata = true;
        continue;
      }
      if (['category', 'categoria', 'torneo', 'division'].includes(firstNorm)) {
        draft.categoria = value;
        continue;
      }
      if (['head_coach', 'entrenador', 'dt', 'director_tecnico', 'coach'].includes(firstNorm)) {
        draft.entrenador = value;
        continue;
      }
      if (['assistant_coach', 'asistente', 'asistente_tecnico', 'at'].includes(firstNorm)) {
        draft.asistente = value;
        continue;
      }
      if (
        ['kinesiologist_assistant', 'preparador', 'preparador_fisico', 'kinesiologo', 'pf'].includes(
          firstNorm
        )
      ) {
        draft.preparador = value;
        continue;
      }
      if (['delegate', 'delegado', 'delegate_printed_name'].includes(firstNorm)) {
        if (!draft.delegado) draft.delegado = value;
        continue;
      }
      if (['player_jersey_color', 'jersey_color', 'color_uniforme', 'camiseta', 'color'].includes(firstNorm)) {
        draft.colorUniforme = mapColorNameToHex(value, draft.colorUniforme);
        continue;
      }
      if (['sheet_title', 'titulo', 'player_shorts_color', 'player_socks_color'].includes(firstNorm)) {
        if (firstNorm === 'sheet_title' && /planilla|partido/i.test(value)) {
          draft.hasMatchMetadata = true;
        }
        continue;
      }
    }

    // Parse player row
    if (cols.length >= 2 || firstIsNumber || /^\d+\s+/.test(line)) {
      let numero = draft.players.length + 1;
      let nombre = '';
      let posRaw = '';
      let natRaw = 'Colombiana';
      let footRaw = 'Derecho';
      let heightVal = 178;
      let weightVal = 74;
      let isStarter =
        currentSection === 'subs'
          ? false
          : currentSection === 'starters'
            ? true
            : draft.players.length < 11;

      if (tableHeaderMap && tableHeaderMap.name !== undefined) {
        numero =
          tableHeaderMap.number !== undefined
            ? parseJerseyNumber(cols[tableHeaderMap.number], numero)
            : numero;
        nombre = cleanPlayerName(cols[tableHeaderMap.name] || '');
        posRaw = tableHeaderMap.pos !== undefined ? cols[tableHeaderMap.pos] || '' : '';
        natRaw = tableHeaderMap.nat !== undefined ? cols[tableHeaderMap.nat] || 'Colombiana' : 'Colombiana';
        footRaw = tableHeaderMap.foot !== undefined ? cols[tableHeaderMap.foot] || 'Derecho' : 'Derecho';
        heightVal =
          tableHeaderMap.height !== undefined ? Number(cols[tableHeaderMap.height]) || 178 : 178;
        weightVal =
          tableHeaderMap.weight !== undefined ? Number(cols[tableHeaderMap.weight]) || 74 : 74;
        if (tableHeaderMap.starter !== undefined) {
          const sv = (cols[tableHeaderMap.starter] || '').trim().toUpperCase();
          isStarter = ['SI', 'SÍ', 'YES', 'TRUE', '1', 'TITULAR'].includes(sv);
        }
      } else if (cols.length >= 2 && firstIsNumber) {
        numero = parseJerseyNumber(cols[0], numero);
        nombre = cleanPlayerName(cols[1] || '');
        posRaw = cols[2] || '';
        natRaw = cols[3] || 'Colombiana';
        footRaw = cols[4] || 'Derecho';
        heightVal = Number(cols[5]) || 178;
        weightVal = Number(cols[6]) || 74;
        if (cols[7] !== undefined && cols[7] !== '') {
          isStarter = ['SI', 'SÍ', 'YES', 'TRUE', '1', 'TITULAR'].includes(cols[7].toUpperCase());
        }
      } else if (cols.length === 1) {
        // Free-form WhatsApp / line list like "12 David Maya" or "12 - David Maya"
        const m = line.match(/^#?(\d{1,3})\s*[-–.)]?\s+(.+)$/);
        if (m) {
          numero = parseJerseyNumber(m[1], numero);
          nombre = cleanPlayerName(m[2]);
        } else if (!sawSectionMarker && !/^(sheet_title|starting|substitutes)/i.test(line)) {
          nombre = cleanPlayerName(line);
        }
      }

      if (nombre) {
        const foot =
          footRaw === 'Izquierdo' || footRaw === 'Ambos' ? footRaw : 'Derecho';
        draft.players.push({
          numero,
          nombre: nombre.slice(0, 120),
          posicion: parsePosition(posRaw, numero),
          nacionalidad: natRaw.slice(0, 80) || 'Colombiana',
          pieDominante: foot,
          estatura: Math.max(100, Math.min(240, Math.round(heightVal))),
          peso: Math.max(30, Math.min(160, Math.round(weightVal))),
          isStartingDefault: isStarter,
        });
      }
    }
  }

  if (!draft.nombre) {
    draft.nombre = 'Nuevo Club';
  }
  draft.escudo = draft.nombre.slice(0, 2).toUpperCase();
  if (!draft.ciudad) draft.ciudad = 'Por definir';
  if (!draft.entrenador) draft.entrenador = 'Por definir';
  if (!draft.estadio) draft.estadio = 'Estadio Principal';

  return draft;
}

export function generateSampleCSVTemplate(): string {
  return [
    'sheet_title,PLANILLA DE PARTIDO',
    'team_a,Real Profe FC',
    'team_b,Rival FC',
    `match_date,${new Date().toISOString().slice(0, 10)}`,
    'match_time,15:00:00',
    'city,Medellín',
    'stadium,Estadio Principal',
    'player_jersey_color,Azul',
    'head_coach,Nombre Director Técnico',
    'assistant_coach,Nombre Asistente',
    'kinesiologist_assistant,Nombre Prep. Físico',
    '',
    'starting_players',
    'shirt_number,player_name,posicion',
    '1,Portero Titular,POR',
    '4,Defensa Central,DEF',
    '10,Volante Creativo,MED',
    '9,Delantero Centro,DEL',
    '',
    'substitutes',
    'shirt_number,player_name,posicion',
    '12,Portero Suplente,POR',
    '18,Extremo Suplente,DEL',
  ].join('\n');
}
