import React, { useState, useEffect } from 'react';
import { BarChart2, Download, Trash2, AlertCircle, TrendingUp } from 'lucide-react';
import clsx from 'clsx';
import { useAppStore } from '../../stores/appStore';

interface SlotStat {
  slot_index: number;
  slot_id: string;
  slot_label: string;
  total_assignments: number;
  auto_placed_pct: number;
  avg_confidence: number;
  overrides_count: number;
  avg_quality_score: number;
}

const MOCK_FEEDBACK = [
  { id: '1', photo_id: 'p1', thumb: '', original_score: 72.3, original_slot: 'Zijkant links', corrected_slot: 'Extra exterieur', reason: 'Te ver ingezoomd, zijkant niet volledig', created_at: '2024-01-15T10:30:00Z' },
  { id: '2', photo_id: 'p2', thumb: '', original_score: 88.1, original_slot: 'Dashboard', corrected_slot: 'Dashboard', reason: 'Correct, maar schemering zichtbaar', created_at: '2024-01-15T11:00:00Z' },
  { id: '3', photo_id: 'p3', thumb: '', original_score: 65.0, original_slot: 'Motorruimte', corrected_slot: 'Exterieur achter', reason: 'Fout herkend - dit is kofferbak', created_at: '2024-01-14T14:20:00Z' },
];

const BarMini: React.FC<{ value: number; max?: number; color?: string }> = ({ value, max = 100, color = 'bg-accent' }) => (
  <div className="flex items-center gap-2">
    <div className="flex-1 h-1.5 bg-carbon-700 rounded-full overflow-hidden">
      <div
        className={clsx('h-full rounded-full transition-all', color)}
        style={{ width: `${(value / max) * 100}%` }}
      />
    </div>
    <span className="text-[11px] font-mono text-gray-400 w-10 text-right">
      {value.toFixed(1)}{max === 100 ? '%' : ''}
    </span>
  </div>
);

export const Analytics: React.FC = () => {
  const [stats, setStats] = useState<SlotStat[]>([]);
  const [loading, setLoading] = useState(true);
  const { token } = useAppStore();

  useEffect(() => {
    // Load mock stats
    setTimeout(() => {
      setStats(Array.from({ length: 12 }, (_, i) => ({
        slot_index: i + 1,
        slot_id: `s${String(i + 1).padStart(2, '0')}`,
        slot_label: ['3/4 voorkant links', '3/4 achterkant rechts', 'Zijkant links', 'Zijkant rechts', 'Voorkant recht', 'Achterkant recht', 'Dashboard', 'Interieur achterbank', 'Motorruimte', 'Velgen detail', 'Kofferbak', 'Extra exterieur'][i],
        total_assignments: 45 + Math.floor(Math.random() * 55),
        auto_placed_pct: 60 + Math.random() * 35,
        avg_confidence: 82 + Math.random() * 15,
        overrides_count: Math.floor(Math.random() * 12),
        avg_quality_score: 0.55 + Math.random() * 0.4,
      })));
      setLoading(false);
    }, 600);
  }, []);

  const handleExportTrainingSet = () => {
    alert('Trainingsset export gestart (ZIP + CSV)');
  };

  const handleDeleteBatch = () => {
    if (confirm('Weet je zeker dat je deze batch wilt verwijderen? (GDPR)')) {
      alert('Batch verwijderd');
    }
  };

  const avgAutoPlaced = stats.length ? stats.reduce((s, r) => s + r.auto_placed_pct, 0) / stats.length : 0;
  const avgConf = stats.length ? stats.reduce((s, r) => s + r.avg_confidence, 0) / stats.length : 0;
  const totalOverrides = stats.reduce((s, r) => s + r.overrides_count, 0);

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-carbon-700 sticky top-0 bg-carbon-900/90 backdrop-blur-sm z-10">
        <div>
          <h2 className="text-base font-semibold text-gray-100">Analyse &amp; Feedback</h2>
          <p className="text-xs text-carbon-500 mt-0.5">Per-slot prestaties &amp; gebruikersfeedback</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleExportTrainingSet}
            className="flex items-center gap-2 text-xs text-gray-300 hover:text-white px-3 py-1.5 rounded-lg border border-carbon-600 hover:border-carbon-500 bg-carbon-800 transition-all"
          >
            <Download size={13} />
            Exporteer trainingsset (ZIP + CSV)
          </button>
          <button
            onClick={handleDeleteBatch}
            className="flex items-center gap-2 text-xs text-danger/80 hover:text-danger px-3 py-1.5 rounded-lg border border-danger/30 hover:border-danger/50 bg-carbon-800 transition-all"
          >
            <Trash2 size={13} />
            Verwijder batch
          </button>
        </div>
      </div>

      <div className="p-6 space-y-6">
        {/* KPI cards */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Gem. auto-geplaatst', value: `${avgAutoPlaced.toFixed(1)}%`, icon: TrendingUp, color: 'text-success' },
            { label: 'Gem. confidence', value: `${avgConf.toFixed(1)}%`, icon: BarChart2, color: 'text-accent' },
            { label: 'Totaal overrides', value: String(totalOverrides), icon: AlertCircle, color: 'text-warning' },
          ].map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="bg-carbon-800 border border-carbon-700 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2">
                <Icon size={14} className={color} />
                <span className="text-xs text-carbon-500">{label}</span>
              </div>
              <p className={clsx('text-2xl font-semibold font-mono', color)}>{value}</p>
            </div>
          ))}
        </div>

        {/* Per-slot stats */}
        <div className="bg-carbon-800 border border-carbon-700 rounded-xl overflow-hidden">
          <div className="flex items-center px-4 py-3 border-b border-carbon-700">
            <h3 className="text-sm font-semibold text-gray-200 flex items-center gap-2">
              <BarChart2 size={14} className="text-accent" />
              Knelpunten per slot
            </h3>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-8 bg-carbon-700 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-carbon-700">
                    {['#', 'Slot', 'Auto-geplaatst', 'Gem. confidence', 'Overrides', 'Gem. kwaliteit'].map(h => (
                      <th key={h} className="text-left text-[10px] text-carbon-500 px-4 py-2.5 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {stats.map((row) => (
                    <tr key={row.slot_id} className="border-b border-carbon-800 hover:bg-carbon-700/30 transition-colors">
                      <td className="px-4 py-3">
                        <span className="text-[11px] font-mono text-carbon-500">{String(row.slot_index).padStart(2, '0')}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-xs text-gray-300">{row.slot_label}</span>
                      </td>
                      <td className="px-4 py-3 min-w-[120px]">
                        <BarMini
                          value={row.auto_placed_pct}
                          color={row.auto_placed_pct >= 80 ? 'bg-success' : row.auto_placed_pct >= 60 ? 'bg-warning' : 'bg-danger'}
                        />
                      </td>
                      <td className="px-4 py-3 min-w-[120px]">
                        <BarMini
                          value={row.avg_confidence}
                          color={row.avg_confidence >= 90 ? 'bg-success' : row.avg_confidence >= 80 ? 'bg-warning' : 'bg-danger'}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <span className={clsx(
                          'text-xs font-mono',
                          row.overrides_count > 8 ? 'text-danger' : row.overrides_count > 4 ? 'text-warning' : 'text-gray-400'
                        )}>
                          {row.overrides_count}
                        </span>
                      </td>
                      <td className="px-4 py-3 min-w-[120px]">
                        <BarMini value={row.avg_quality_score * 100} color="bg-accent" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Feedback log table */}
        <div className="bg-carbon-800 border border-carbon-700 rounded-xl overflow-hidden">
          <div className="flex items-center px-4 py-3 border-b border-carbon-700">
            <h3 className="text-sm font-semibold text-gray-200">Gebruikersfeedback log</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-carbon-700">
                  {['Foto', 'Originele score', 'Originele slot', 'Gecorrigeerd naar', 'Reden', 'Datum'].map(h => (
                    <th key={h} className="text-left text-[10px] text-carbon-500 px-4 py-2.5 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MOCK_FEEDBACK.map((row) => (
                  <tr key={row.id} className="border-b border-carbon-800 hover:bg-carbon-700/30 transition-colors">
                    <td className="px-4 py-3">
                      <div className="w-12 h-9 bg-carbon-700 rounded-lg" />
                    </td>
                    <td className="px-4 py-3">
                      <span className={clsx(
                        'text-xs font-mono',
                        row.original_score >= 90 ? 'text-success' : row.original_score >= 80 ? 'text-warning' : 'text-danger'
                      )}>
                        {row.original_score.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs text-gray-400">{row.original_slot}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs text-accent">{row.corrected_slot}</span>
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <span className="text-xs text-carbon-500 truncate block">{row.reason}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-[10px] font-mono text-carbon-600">
                        {new Date(row.created_at).toLocaleDateString('nl-NL')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
