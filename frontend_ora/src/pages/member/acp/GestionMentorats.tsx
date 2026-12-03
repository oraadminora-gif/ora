// src/pages/member/acp/GestionMentorats.tsx
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import api from '../../../services/api';
import {
  Search, Loader2, AlertCircle, X, CheckCircle,
  HandHeart, AlertTriangle, Download, ClipboardList, ChevronDown, RotateCcw,
} from 'lucide-react';
import { APSuiviMentoratModal } from '../../../components/ap/APSuiviMentoratModal';

// ─────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────
interface Mentorat {
  id: number;
  mentor_id: number;
  mentor_name: string;
  mentor_assoc: string;
  jeune_name: string;
  jeune_ville: string;
  status: 'PENDING' | 'ACTIVE' | 'CLOSED' | 'ABORTED';
  status_label: string;
  assigned_at: string | null;
  expected_end_date: string | null;
  closed_at: string | null;
  alerte_rouge: boolean;
  dernier_contact: string | null;
  notes_suivi: string;
  closure_reason: string;
  pole_id: number;
  pole_name: string | null;
  jeune_birth_date: string | null;
  jeune_gender: string;
  jeune_gender_label: string;
  jeune_diplome_prepare: string;
  jeune_diplome_label: string;
  jeune_situation: string;
  jeune_situation_label: string;
  jeune_etablissement_id: number | null;
  jeune_nom_etablissement: string;
  jeune_date_previsionnelle: string;
  ap_responsable_id: number | null;
  ap_responsable_name: string | null;
  ap_responsable_assoc: string | null;
  problematiques: string[];
}

type TabFilter = 'all' | 'ACTIVE' | 'CLOSED' | 'ABORTED' | 'PENDING';

// ─────────────────────────────────────────────────────────────
// STATUS BADGE
// ─────────────────────────────────────────────────────────────
const STATUS_STYLE: Record<string, string> = {
  ACTIVE:  'bg-emerald-50 text-emerald-700 border-emerald-200',
  PENDING: 'bg-amber-50   text-amber-700   border-amber-200',
  CLOSED:  'bg-slate-100  text-slate-600   border-slate-200',
  ABORTED: 'bg-red-50     text-red-600     border-red-200',
};

function StatusBadge({ status, label }: { status: string; label: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${STATUS_STYLE[status] ?? 'bg-slate-100 text-slate-600 border-slate-200'}`}>
      {label}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────────────────────────
const TABS: { key: TabFilter; label: string }[] = [
  { key: 'all',     label: 'Tous'       },
  { key: 'ACTIVE',  label: 'Mentorats en cours' },
  { key: 'PENDING', label: 'En attente' },
  { key: 'CLOSED',  label: 'Clôturés'  },
  { key: 'ABORTED', label: 'Abandonnés' },
];

const PAGE_SIZE = 20;

interface MentoratMeta {
  count: number; page: number; page_size: number;
  total_pages: number; has_next: boolean;
  counts: Record<TabFilter, number>;
}

// ─────────────────────────────────────────────────────────────
// MODAL RÉOUVERTURE (ACP uniquement)
// ─────────────────────────────────────────────────────────────
function ReopenModal({ mentorat, onClose, onConfirm, loading }: {
  mentorat: Mentorat;
  onClose: () => void;
  onConfirm: () => void;
  loading: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center gap-3">
          <div className="p-2 rounded-xl bg-amber-50">
            <RotateCcw className="w-5 h-5 text-amber-600" />
          </div>
          <div>
            <h2 className="font-bold text-slate-900">Réouvrir ce mentorat ?</h2>
            <p className="text-xs text-slate-500 mt-0.5">Action réservée à l'APC</p>
          </div>
          <button onClick={onClose} className="ml-auto text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-6 py-5 space-y-3">
          <div className="bg-slate-50 rounded-xl p-4 text-sm space-y-1">
            <p><span className="text-slate-500">Mentor :</span> <span className="font-semibold text-slate-800">{mentorat.mentor_name}</span></p>
            <p><span className="text-slate-500">Jeune :</span> <span className="font-semibold text-slate-800">{mentorat.jeune_name}</span></p>
            {mentorat.closed_at && (
              <p><span className="text-slate-500">Clôturé le :</span> <span className="text-slate-700">{new Date(mentorat.closed_at).toLocaleDateString('fr-FR')}</span></p>
            )}
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 space-y-1">
            <p className="font-semibold">Effets de la réouverture :</p>
            <ul className="list-disc list-inside space-y-0.5 text-amber-700">
              <li>Le mentorat repasse en statut <strong>Actif</strong></li>
              <li>La raison de clôture est effacée</li>
              <li>Le lien d'évaluation envoyé au jeune est invalidé</li>
              <li>La capacité du mentor est réduite d'une place</li>
            </ul>
          </div>
        </div>
        <div className="px-6 py-4 border-t border-slate-100 flex gap-3 justify-end">
          <button onClick={onClose} disabled={loading}
            className="px-4 py-2 text-sm text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50">
            Annuler
          </button>
          <button onClick={onConfirm} disabled={loading}
            className="flex items-center gap-2 px-4 py-2 text-sm bg-amber-500 hover:bg-amber-600 text-white font-semibold rounded-xl transition-colors disabled:opacity-50">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
            Confirmer la réouverture
          </button>
        </div>
      </div>
    </div>
  );
}

export function GestionMentorats() {
  const [mentorats, setMentorats]     = useState<Mentorat[]>([]);
  const [meta, setMeta]               = useState<MentoratMeta | null>(null);
  const [loading, setLoading]         = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError]             = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch]           = useState('');
  const [tab, setTab]                 = useState<TabFilter>('ACTIVE');
  const [successMsg, setSuccessMsg]   = useState<string | null>(null);
  const [showSuiviModal, setShowSuiviModal] = useState<number | null>(null);
  const [reopenTarget, setReopenTarget]     = useState<Mentorat | null>(null);
  const [reopenLoading, setReopenLoading]   = useState(false);
  const [exportDebut, setExportDebut]       = useState('');
  const [exportFin, setExportFin]           = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Chargement paginé des mentorats ────────────────────────────────────────
  const fetchMentorats = useCallback(async (
    status: TabFilter, q: string, page: number, append = false
  ) => {
    if (page === 1) setLoading(true); else setLoadingMore(true);
    setError(null);
    try {
      const params: Record<string, string | number> = { status, page, page_size: PAGE_SIZE };
      if (q) params.search = q;
      const res = await api.get('/pole/mentorats/', { params });
      const { mentorats: rows, ...pageMeta } = res.data;
      setMeta(pageMeta);
      setMentorats(prev => append ? [...prev, ...rows] : rows);
    } catch {
      setError('Erreur de chargement');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  // Reset page 1 quand filtre ou search change
  useEffect(() => {
    fetchMentorats(tab, search, 1, false);
  }, [tab, search, fetchMentorats]);

  // Debounce saisie recherche
  const handleSearchChange = (val: string) => {
    setSearchInput(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setSearch(val), 350);
  };

  const handleLoadMore = () => {
    if (!meta?.has_next) return;
    fetchMentorats(tab, search, meta.page + 1, true);
  };

  const loadData = useCallback(() => fetchMentorats(tab, search, 1, false), [fetchMentorats, tab, search]);

  // Counts depuis les métadonnées serveur
  const counts = useMemo<Record<TabFilter, number>>(() => ({
    all:     meta?.counts?.all     ?? 0,
    ACTIVE:  meta?.counts?.ACTIVE  ?? 0,
    PENDING: meta?.counts?.PENDING ?? 0,
    CLOSED:  meta?.counts?.CLOSED  ?? 0,
    ABORTED: meta?.counts?.ABORTED ?? 0,
  }), [meta]);

  const handleReopen = async () => {
    if (!reopenTarget) return;
    setReopenLoading(true);
    try {
      const res = await api.patch(`/pole/mentorats/${reopenTarget.id}/`, { status: 'ACTIVE' });
      setMentorats(prev => prev.map(m => m.id === reopenTarget.id ? res.data : m));
      setReopenTarget(null);
      setSuccessMsg(`Mentorat de ${reopenTarget.mentor_name} réouvert avec succès.`);
      setTimeout(() => setSuccessMsg(null), 5000);
      // Recharger pour mettre à jour les compteurs par onglet
      fetchMentorats(tab, search, 1, false);
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string } } };
      setSuccessMsg(null);
      setReopenTarget(null);
      alert(err?.response?.data?.error ?? 'Erreur lors de la réouverture.');
    } finally {
      setReopenLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Suivi des mentorats</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {counts.ACTIVE} actifs · {counts.PENDING} en attente · {counts.CLOSED + counts.ABORTED} clôturés
            {meta && mentorats.length < meta.count && ` · ${mentorats.length} affichés sur ${meta.count}`}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input type="date" value={exportDebut} onChange={e => setExportDebut(e.target.value)}
            title="Date début (affectation)"
            className="px-2.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400/30 focus:border-emerald-400" />
          <span className="text-slate-400 text-sm">→</span>
          <input type="date" value={exportFin} onChange={e => setExportFin(e.target.value)}
            title="Date fin (affectation)"
            className="px-2.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400/30 focus:border-emerald-400" />
          <button
            onClick={async () => {
              try {
                const params = new URLSearchParams({ file_format: 'xlsx' });
                if (exportDebut) params.append('date_debut', exportDebut);
                if (exportFin)   params.append('date_fin',   exportFin);
                const res = await api.get(`/pole/mentorats/export-csv/?${params}`, { responseType: 'blob' });
                const disposition = res.headers['content-disposition'] ?? '';
                const match = disposition.match(/filename="(.+?)"/);
                const filename = match ? match[1] : `mentorats_${new Date().toISOString().slice(0,10)}.xlsx`;
                const url  = URL.createObjectURL(new Blob([res.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
                const link = document.createElement('a');
                link.href = url; link.setAttribute('download', filename);
                document.body.appendChild(link); link.click();
                document.body.removeChild(link); URL.revokeObjectURL(url);
              } catch { alert("Erreur lors de l'export."); }
            }}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl transition-all shadow-sm"
          >
            <Download className="w-4 h-4" />
            Exporter
          </button>
        </div>
      </div>

      {/* Succès */}
      {successMsg && (
        <div className="flex items-center gap-3 px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-sm font-medium">
          <CheckCircle className="w-4 h-4 shrink-0" />{successMsg}
          <button onClick={() => setSuccessMsg(null)} className="ml-auto text-emerald-400">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tabs + Recherche */}
      <div className="flex flex-col sm:flex-row gap-3">
        {/* Tabs */}
        <div className="flex gap-1 bg-slate-100 p-1 rounded-xl shrink-0">
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                tab === t.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {t.label}
              <span className={`ml-1 text-[9px] font-black ${tab === t.key ? 'text-ora-blue' : 'text-slate-400'}`}>
                {counts[t.key]}
              </span>
            </button>
          ))}
        </div>

        {/* Recherche */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={searchInput}
            onChange={e => handleSearchChange(e.target.value)}
            placeholder="Mentor, jeune, association, AP…"
            className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ora-blue/30 focus:border-ora-blue"
          />
        </div>
      </div>

      {/* Contenu */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-slate-300" />
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
          <AlertCircle className="w-8 h-8 text-red-400 mx-auto mb-2" />
          <p className="text-sm text-red-700">{error}</p>
          <button onClick={loadData} className="mt-3 text-xs font-semibold text-red-600 hover:underline">Réessayer</button>
        </div>
      ) : mentorats.length === 0 ? (
        <div className="bg-white border border-slate-100 rounded-2xl py-16 text-center shadow-sm">
          <HandHeart className="w-10 h-10 text-slate-200 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-400">Aucun mentorat trouvé</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="text-left px-4 py-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Mentor</th>
                  <th className="text-left px-4 py-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Jeune</th>
                  <th className="text-left px-4 py-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider hidden md:table-cell">AP responsable</th>
                  <th className="text-center px-4 py-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Statut</th>
                  <th className="text-center px-4 py-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider hidden lg:table-cell">Assigné le</th>
                  <th className="text-center px-4 py-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Suivi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {mentorats.map(m => (
                  <tr key={m.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        {m.alerte_rouge && (
                          <span title="Alerte rouge" className="shrink-0"><AlertTriangle className="w-3.5 h-3.5 text-red-500" /></span>
                        )}
                        <div>
                          <p className="font-semibold text-slate-900">{m.mentor_name}</p>
                          <p className="text-[11px] text-slate-400">{m.mentor_assoc}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{m.jeune_name}</p>
                      {m.jeune_ville && <p className="text-[11px] text-slate-400">{m.jeune_ville}</p>}
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      {m.ap_responsable_name ? (
                        <div>
                          <p className="text-sm text-slate-600">{m.ap_responsable_name}</p>
                          <p className="text-[11px] text-slate-400">{m.ap_responsable_assoc}</p>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-300 italic">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <StatusBadge status={m.status} label={m.status_label} />
                    </td>
                    <td className="px-4 py-3 text-center hidden lg:table-cell">
                      <span className="text-xs text-slate-400">
                        {m.assigned_at ? new Date(m.assigned_at).toLocaleDateString('fr-FR') : '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => setShowSuiviModal(m.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-ora-blue/10 hover:bg-ora-blue text-ora-blue hover:text-white rounded-lg text-xs font-semibold border border-ora-blue/20 hover:border-ora-blue transition-all"
                        >
                          <ClipboardList className="w-3.5 h-3.5" />
                          Suivi
                        </button>
                        {m.status === 'CLOSED' && (
                          <button
                            onClick={() => setReopenTarget(m)}
                            title="Réouvrir ce mentorat (APC uniquement)"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-amber-50 hover:bg-amber-500 text-amber-600 hover:text-white rounded-lg text-xs font-semibold border border-amber-200 hover:border-amber-500 transition-all"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Réouvrir
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Charger plus */}
      {meta?.has_next && (
        <div className="mt-4 text-center">
          <button
            onClick={handleLoadMore}
            disabled={loadingMore}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 transition-all shadow-sm"
          >
            {loadingMore
              ? <><Loader2 className="w-4 h-4 animate-spin" />Chargement…</>
              : <><ChevronDown className="w-4 h-4" />Charger plus ({meta.count - mentorats.length} restant{meta.count - mentorats.length > 1 ? 's' : ''})</>
            }
          </button>
        </div>
      )}

      {showSuiviModal !== null && (
        <APSuiviMentoratModal
          mentoratId={showSuiviModal}
          onClose={() => setShowSuiviModal(null)}
          onSaved={() => { setShowSuiviModal(null); loadData(); }}
          canReassignMentor
          onMentorChanged={loadData}
        />
      )}

      {reopenTarget && (
        <ReopenModal
          mentorat={reopenTarget}
          onClose={() => setReopenTarget(null)}
          onConfirm={handleReopen}
          loading={reopenLoading}
        />
      )}
    </div>
  );
}

