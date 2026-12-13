import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI, Type} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({limit: '10mb'}));

app.get('/api/health', (_req, res) => {
  res.json({ok: true, service: 'el-profe-analytics'});
});

interface ReportRequestBody {
  match?: {
    id: string;
    fecha: string;
    hora: string;
    estadio: string;
    estado: string;
    clima?: string;
    golesLocal: number;
    golesVisitante: number;
    possessionLocalSeconds?: number;
    possessionVisitorSeconds?: number;
    currentPeriod?: number;
  };
  localTeam?: {nombre: string; entrenador?: string; categoria?: string};
  visitorTeam?: {nombre: string; entrenador?: string; categoria?: string};
  stats?: {
    local: Record<string, number | string>;
    visitor: Record<string, number | string>;
    players: Array<Record<string, unknown>>;
  };
  events?: Array<{
    minuto: number;
    segundo: number;
    tipo: string;
    resultado: string;
    teamId: string;
    notas?: string;
  }>;
  focus?: 'tactical' | 'scouting' | 'journalistic' | 'defensive';
}

const FOCUS_PROMPTS: Record<string, string> = {
  tactical:
    'Enfoque Táctico Avanzado (Nivel UEFA Pro): Analiza bloques de presión, progresión por carriles, amplitud, posesión efectiva, superioridades numéricas y ajustes recomendados.',
  scouting:
    'Enfoque Scouting de Jugadores: Identifica al MVP del partido, destaca los 3 jugadores más influyentes con métricas exactas y áreas individuales de mejora.',
  journalistic:
    'Enfoque Crónica Periodística: Redacta una crónica deportiva profesional y precisa en español, hilando los momentos clave, goles y figuras del compromiso.',
  defensive:
    'Enfoque Debilidades Defensivas y Portería: Evalúa vulnerabilidades en transiciones defensa-ataque, eficacia en recuperaciones, despejes, faltas tácticas y arqueros.',
};

function formatGeminiError(err: unknown, fallbackMessage: string): {
  status: number;
  code: string;
  error: string;
} {
  const rawMessage = err instanceof Error ? err.message : fallbackMessage;
  let parsedStatus: number | undefined;
  let apiStatus = '';
  let innerMessage = rawMessage;

  const maybeStatus = (err as {status?: unknown} | null)?.status;
  if (typeof maybeStatus === 'number') {
    parsedStatus = maybeStatus;
  }

  // Extract JSON payload if SDK embedded it in Error.message
  const jsonStart = rawMessage.indexOf('{');
  if (jsonStart >= 0) {
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: {code?: number; message?: string; status?: string};
      };
      if (parsed?.error) {
        if (typeof parsed.error.code === 'number') parsedStatus = parsed.error.code;
        if (parsed.error.status) apiStatus = parsed.error.status;
        if (parsed.error.message) innerMessage = parsed.error.message;
      }
    } catch {
      // Ignore non-JSON error strings
    }
  }

  const combined = `${apiStatus} ${innerMessage}`.toLowerCase();

  if (
    parsedStatus === 403 ||
    apiStatus === 'PERMISSION_DENIED' ||
    combined.includes('free tier is not available') ||
    combined.includes('billing') ||
    combined.includes('permission_denied')
  ) {
    return {
      status: 403,
      code: 'BILLING_REQUIRED',
      error:
        'El proyecto de Google asociado a tu clave de Gemini no tiene habilitado el nivel gratuito (403). Selecciona una clave API con facturación activa en Settings > Secrets o activa la facturación en Google AI Studio.',
    };
  }

  if (
    parsedStatus === 400 ||
    apiStatus === 'API_KEY_INVALID' ||
    combined.includes('api key not valid') ||
    combined.includes('api_key_invalid')
  ) {
    return {
      status: 400,
      code: 'API_KEY_INVALID',
      error:
        'La clave GEMINI_API_KEY no es válida o está incompleta. Verifica o selecciona tu clave en Settings > Secrets.',
    };
  }

  if (
    parsedStatus === 429 ||
    apiStatus === 'RESOURCE_EXHAUSTED' ||
    combined.includes('quota') ||
    combined.includes('resource_exhausted')
  ) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      error:
        'Se superó la cuota disponible de Gemini API (429). Intenta de nuevo en unos segundos o usa una clave con facturación en Settings > Secrets.',
    };
  }

  if (parsedStatus === 404 || apiStatus === 'NOT_FOUND') {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      error: 'El modelo de Gemini configurado no se encontró o no está disponible.',
    };
  }

  return {
    status: parsedStatus && parsedStatus >= 400 && parsedStatus < 600 ? parsedStatus : 500,
    code: 'GEMINI_ERROR',
    error: innerMessage || fallbackMessage,
  };
}

app.post('/api/gemini/report', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error:
          'No se encontró GEMINI_API_KEY en el servidor. Configura el secreto GEMINI_API_KEY en Secrets para habilitar los reportes con IA.',
      });
      return;
    }

    const body = req.body as ReportRequestBody;
    if (!body?.match || !body?.localTeam || !body?.visitorTeam || !body?.stats) {
      res.status(400).json({error: 'Datos insuficientes del partido para generar el informe.'});
      return;
    }

    const focusKey = body.focus && FOCUS_PROMPTS[body.focus] ? body.focus : 'tactical';
    const focusInstruction = FOCUS_PROMPTS[focusKey];

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const topPlayers = [...(body.stats.players || [])]
      .sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0))
      .slice(0, 10);

    const keyEvents = (body.events || []).slice(0, 40);

    const prompt = `Eres el Analista Jefe de "El Profe Analytics", especialista en fútbol profesional y metodología UEFA Pro.
Genera un informe estructurado en Markdown en español claro y profesional.

${focusInstruction}

DATOS DEL PARTIDO:
- Encuentro: ${body.localTeam.nombre} ${body.match.golesLocal} - ${body.match.golesVisitante} ${body.visitorTeam.nombre}
- Fecha y Hora: ${body.match.fecha} ${body.match.hora}
- Estadio: ${body.match.estadio} (${body.match.clima || 'Condiciones estándar'})
- Estado: ${body.match.estado}
- DT Local: ${body.localTeam.entrenador || 'N/A'} | DT Visitante: ${body.visitorTeam.entrenador || 'N/A'}

ESTADÍSTICAS COLECTIVAS:
Local (${body.localTeam.nombre}): ${JSON.stringify(body.stats.local)}
Visitante (${body.visitorTeam.nombre}): ${JSON.stringify(body.stats.visitor)}

TOP RENDIMIENTOS INDIVIDUALES (Rating 1-10):
${JSON.stringify(topPlayers)}

CRONOLOGÍA RECIENTE DE EVENTOS:
${JSON.stringify(keyEvents)}

Estructura requerida en Markdown:
# Título descriptivo del informe
## 1. Resumen Ejecutivo del Partido
## 2. Lectura Táctica y Estadística Comparativa
## 3. Protagonistas y Rendimientos Clave
## 4. Recomendaciones Accionables para el Cuerpo Técnico

Utiliza exclusivamente las cifras reales provistas.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'Responde siempre en español con rigor táctico futbolístico, formato Markdown limpio (#, ##, ###, listas y **negritas**) y brevedad accionable (entre 450 y 850 palabras).',
      },
    });

    const report = response.text?.trim();
    if (!report) {
      res.status(502).json({error: 'El modelo no devolvió contenido para este informe.'});
      return;
    }

    res.json({report});
  } catch (err: unknown) {
    const formatted = formatGeminiError(err, 'Error al procesar el análisis con Gemini.');
    res.status(formatted.status).json({error: formatted.error, code: formatted.code});
  }
});

interface ExtractTeamBody {
  imageBase64?: string;
  mimeType?: string;
}

app.post('/api/gemini/extract-team', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error:
          'No se encontró GEMINI_API_KEY en el servidor. Configura el secreto GEMINI_API_KEY en Secrets para extraer equipos desde imagen.',
      });
      return;
    }

    const body = req.body as ExtractTeamBody;
    if (!body?.imageBase64 || !body?.mimeType) {
      res.status(400).json({error: 'Imagen o formato MIME inválido.'});
      return;
    }

    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
    if (!allowedMimes.includes(body.mimeType)) {
      res.status(400).json({error: 'Formato de imagen no soportado. Usa JPG, PNG o WebP.'});
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const imagePart = {
      inlineData: {
        mimeType: body.mimeType,
        data: body.imageBase64,
      },
    };

    const textPart = {
      text: `Analiza esta imagen de una planilla de partido ("PLANILLA DE PARTIDO"), alineación oficial, hoja de convocatoria o gráfico táctico de fútbol.
Extrae los datos completos del partido, del equipo principal (Equipo A / Local) y, si aparece en la imagen, del equipo rival (Equipo B / Visitante).

Reglas estrictas:
- Si algún dato del club no aparece, usa valores razonables ("Por definir", "Profesional", "#6366f1").
- Convierte cualquier color de camiseta descrito en texto (ej. "Blanco", "Verde", "Azul", "Rojo", "Amarillo", "Negro") a un código hexadecimal CSS válido de 6 dígitos (ej. "#f8fafc", "#10b981", "#3b82f6", "#ef4444", "#f59e0b", "#1e293b").
- Extrae fecha en formato YYYY-MM-DD y hora en formato HH:MM (24h) si figuran en la imagen.
- Extrae entrenador (Director Técnico), asistente técnico y preparador físico/kinesiólogo si figuran.
- Para cada jugador:
  * numero: dorsal entero (si aparece 12.0 usa 12).
  * posicion: estrictamente "POR", "DEF", "MED" o "DEL". Si no aparece en la planilla, asigna "POR" al dorsal 1 o al arquero evidente y "MED" por defecto.
  * pieDominante: "Derecho", "Izquierdo" o "Ambos" ("Derecho" por defecto).
  * estatura en cm (178 por defecto) y peso en kg (74 por defecto).
  * isStartingDefault: true para Titulares / Inicialistas ("starting_players") y false para Suplentes / Emergentes ("substitutes").
- Si la imagen solo muestra la plantilla de un equipo (como una planilla oficial de un equipo con el nombre del rival en el encabezado), coloca los jugadores en "players" y el nombre del rival en "rivalNombre" con "rivalPlayers" vacío []. Si muestra las dos alineaciones completas, llena también "rivalPlayers".`,
    };

    const playerItemSchema = {
      type: Type.OBJECT,
      properties: {
        numero: {type: Type.INTEGER, description: 'Número de dorsal'},
        nombre: {type: Type.STRING, description: 'Nombre completo del jugador'},
        posicion: {
          type: Type.STRING,
          description: 'Posición estricta: POR, DEF, MED o DEL',
        },
        nacionalidad: {type: Type.STRING},
        pieDominante: {type: Type.STRING, description: 'Derecho, Izquierdo o Ambos'},
        estatura: {type: Type.INTEGER},
        peso: {type: Type.INTEGER},
        isStartingDefault: {type: Type.BOOLEAN},
      },
      required: ['numero', 'nombre', 'posicion', 'isStartingDefault'],
    };

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {parts: [imagePart, textPart]},
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            nombre: {type: Type.STRING, description: 'Nombre del equipo principal / Equipo A'},
            ciudad: {type: Type.STRING, description: 'Ciudad del club o del partido'},
            categoria: {type: Type.STRING, description: 'Categoría o torneo'},
            entrenador: {type: Type.STRING, description: 'Director técnico'},
            asistente: {type: Type.STRING, description: 'Asistente técnico si aparece'},
            preparador: {type: Type.STRING, description: 'Preparador físico o kinesiólogo si aparece'},
            delegado: {type: Type.STRING, description: 'Delegado si aparece'},
            colorUniforme: {
              type: Type.STRING,
              description: 'Color hexadecimal del uniforme del equipo principal, ej. #f8fafc o #6366f1',
            },
            rivalNombre: {type: Type.STRING, description: 'Nombre del equipo rival / Equipo B si aparece'},
            rivalColorUniforme: {type: Type.STRING, description: 'Color hexadecimal del rival si aparece'},
            fecha: {type: Type.STRING, description: 'Fecha del partido YYYY-MM-DD si aparece'},
            hora: {type: Type.STRING, description: 'Hora del partido HH:MM si aparece'},
            estadio: {type: Type.STRING, description: 'Estadio o cancha si aparece'},
            players: {
              type: Type.ARRAY,
              items: playerItemSchema,
            },
            rivalPlayers: {
              type: Type.ARRAY,
              items: playerItemSchema,
            },
          },
          required: ['nombre', 'players'],
        },
      },
    });

    const rawJson = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawJson);
    res.json({extracted: parsed});
  } catch (err: unknown) {
    const formatted = formatGeminiError(
      err,
      'Error al extraer los datos del equipo desde la imagen.'
    );
    res.status(formatted.status).json({error: formatted.error, code: formatted.code});
  }
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: {server: httpServer},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`El Profe Analytics running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
