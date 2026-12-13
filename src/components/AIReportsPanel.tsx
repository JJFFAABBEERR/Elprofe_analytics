import React, {useState} from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  Share2,
  Sparkles,
} from 'lucide-react';
import {calculateMatchStats, storageService} from '../services/storageService';
import type {Match, MatchEvent, ReportFocus, SavedAIReport, Team} from '../types/analytics';

interface AIReportsPanelProps {
  match: Match;
  localTeam: Team;
  visitorTeam: Team;
  events: MatchEvent[];
}

const FOCUS_OPTIONS: Array<{id: ReportFocus; label: string; desc: string}> = [
  {
    id: 'tactical',
    label: 'Táctico Avanzado (UEFA Pro)',
    desc: 'Formaciones, bloques, presión y ajustes de partido.',
  },
  {
    id: 'scouting',
    label: 'Scouting de Jugadores',
    desc: 'MVP, rendimiento individual y socios clave.',
  },
  {
    id: 'journalistic',
    label: 'Crónica Periodística',
    desc: 'Narración editorial clara con momentos decisivos.',
  },
  {
    id: 'defensive',
    label: 'Debilidades Defensivas',
    desc: 'Transiciones, coberturas, faltas y arqueros.',
  },
];

export const AIReportsPanel: React.FC<AIReportsPanelProps> = ({
  match,
  localTeam,
  visitorTeam,
  events,
}) => {
  const [focus, setFocus] = useState<ReportFocus>('tactical');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<string | null>(() => {
    const saved = storageService.getReports(match.id);
    return saved.length > 0 ? saved[0].content : null;
  });
  const [copied, setCopied] = useState(false);

  const savedReports = storageService.getReports(match.id);

  const generateReport = async () => {
    const stats = calculateMatchStats(match.id);
    if (!stats) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/gemini/report', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          match,
          localTeam,
          visitorTeam,
          stats,
          events,
          focus,
        }),
      });

      const data = (await response.json()) as {report?: string; error?: string; code?: string};
      if (!response.ok || data.error || !data.report) {
        throw new Error(data.error || 'No se pudo generar el reporte táctico.');
      }

      setReport(data.report);
      const entry: SavedAIReport = {
        id: `rep-${Date.now()}`,
        matchId: match.id,
        focus,
        content: data.report,
        createdAt: new Date().toISOString(),
      };
      storageService.saveReport(entry);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error de conexión con el servidor.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (!report) return;
    const blob = new Blob([report], {type: 'text/markdown;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Reporte_${localTeam.nombre.replace(/\s+/g, '_')}_${match.fecha}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyOrShare = async () => {
    if (!report) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Reporte Táctico: ${localTeam.nombre} vs ${visitorTeam.nombre}`,
          text: report,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(report);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const renderInlineBold = (text: string) =>
    text
      .split('**')
      .map((part, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="text-white font-semibold">
            {part}
          </strong>
        ) : (
          part
        )
      );

  const renderMarkdown = (md: string) =>
    md.split('\n').map((raw, idx) => {
      const line = raw.trim();
      if (!line) return <div key={idx} className="h-2" />;
      if (line.startsWith('# ')) {
        return (
          <h1
            key={idx}
            className="text-xl sm:text-2xl font-display font-bold text-white border-b border-slate-800 pb-3 mt-2 mb-4"
          >
            {line.slice(2)}
          </h1>
        );
      }
      if (line.startsWith('## ')) {
        return (
          <h2
            key={idx}
            className="text-base sm:text-lg font-display font-bold text-indigo-300 mt-5 mb-2.5"
          >
            {line.slice(3)}
          </h2>
        );
      }
      if (line.startsWith('### ')) {
        return (
          <h3 key={idx} className="text-sm font-semibold text-emerald-400 mt-4 mb-2">
            {line.slice(4)}
          </h3>
        );
      }
      if (line.startsWith('- ') || line.startsWith('* ')) {
        return (
          <li key={idx} className="list-disc ml-5 text-sm text-slate-300 leading-relaxed my-1">
            {renderInlineBold(line.slice(2))}
          </li>
        );
      }
      if (/^\d+\./.test(line)) {
        return (
          <p key={idx} className="text-sm text-slate-300 leading-relaxed my-1.5">
            {renderInlineBold(line)}
          </p>
        );
      }
      return (
        <p key={idx} className="text-sm text-slate-300 leading-relaxed my-2">
          {renderInlineBold(line)}
        </p>
      );
    });

  return (
    <div className="bg-[#101726] border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-base sm:text-lg font-display font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-400 shrink-0" />
            <span>Reportes Tácticos con Inteligencia Artificial</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Analiza el 100% de los eventos, remates, pases y calificaciones del partido activo.
          </p>
        </div>

        {report && (
          <button
            type="button"
            onClick={() => setReport(null)}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-700 bg-[#090D16] hover:bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer self-start sm:self-auto"
          >
            Nuevo Enfoque
          </button>
        )}
      </div>

      {!report && !loading && (
        <div className="max-w-2xl mx-auto space-y-5 py-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FOCUS_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFocus(opt.id)}
                className={`p-4 rounded-2xl border text-left transition-colors cursor-pointer min-h-[84px] flex flex-col justify-between ${
                  focus === opt.id
                    ? 'bg-[#162038] border-indigo-500 text-white'
                    : 'bg-[#090D16] border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <span className="text-xs sm:text-sm font-semibold">{opt.label}</span>
                <span className="text-xs text-slate-400 mt-1">{opt.desc}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={generateReport}
            className="w-full min-h-[48px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Generar Informe del Partido</span>
          </button>

          {savedReports.length > 0 && (
            <div className="pt-4 border-t border-slate-800 space-y-2">
              <p className="text-xs font-semibold text-slate-400">
                Informes guardados sin conexión ({savedReports.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {savedReports.slice(0, 4).map((rep) => (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => setReport(rep.content)}
                    className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-slate-800 hover:border-slate-700 text-left flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-semibold capitalize truncate">{rep.focus}</p>
                      <p className="text-[11px] text-slate-500">
                        {new Date(rep.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {loading && (
        <div className="py-14 flex flex-col items-center justify-center text-center space-y-3">
          <Loader2 className="w-9 h-9 text-indigo-400 animate-spin" />
          <p className="text-sm font-semibold text-white">Procesando analítica del encuentro...</p>
          <p className="text-xs text-slate-400 max-w-xs">
            Evaluando eventos espaciales, eficiencia de pase y calificaciones individuales.
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-950/60 border border-rose-800/70 p-4 text-xs text-rose-200 flex items-start gap-3">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-2">
            <p className="font-semibold">No se pudo completar el informe</p>
            <p className="text-rose-200/80">{error}</p>
            <button
              type="button"
              onClick={generateReport}
              className="underline font-semibold text-white cursor-pointer"
            >
              Reintentar ahora
            </button>
          </div>
        </div>
      )}

      {report && !loading && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#090D16] border border-slate-800 p-5 sm:p-7 max-h-[65vh] overflow-y-auto">
            {renderMarkdown(report)}
          </div>

          <div className="flex flex-wrap justify-end gap-2.5">
            <button
              type="button"
              onClick={handleCopyOrShare}
              className="min-h-[44px] px-4 rounded-xl bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 flex items-center gap-2 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4" />}
              <span>{copied ? 'Copiado' : 'Compartir / Copiar'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Exportar (.MD)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(report);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="hidden sm:inline-flex min-h-[44px] px-3 rounded-xl border border-slate-800 bg-[#090D16] hover:bg-slate-800 text-xs text-slate-300 items-center gap-1.5 cursor-pointer"
              title="Copiar texto"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
