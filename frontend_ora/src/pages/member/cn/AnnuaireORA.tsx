// src/pages/member/cn/AnnuaireORA.tsx
import { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../../../services/api';
import {
  Search, Loader2, AlertCircle, Mail, Phone, MapPin,
  Building2, Crown, Users, ChevronDown,
} from 'lucide-react';

const PAGE_DISPLAY = 24; // cartes affichées par tranche

// ─────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────
interface CNMember {
  id: number; first_name: string; last_name: string;
  email: string; phone: string; ville: string;
  fonction: string; fonction_label: string;
  association_id: number | null; association_name: string | null;
  pole_id: number | null; pole_name: string | null;
  is_active: boolean; is_super_admin: boolean;
}
interface Animateur {
  id: number; first_name: string; last_name: string;
  email: string; phone: string; city: string;
  pole_id: number; pole_name: string; pole_code: string;
  association_id: number; association_name: string;
  is_acp: boolean; is_ap: boolean; is_active: boolean;
}
interface Pole        { id: number; name: string; code: string; }
interface Association { id: number; name: string; code: string; }

type TabKey = 'all' | 'cn' | 'acp' | 'ap';
type RoleType = 'cn' | 'acp' | 'ap' | 'none';

// ─────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────
function initials(fn: string, ln: string) {
  return `${fn[0] ?? ''}${ln[0] ?? ''}`.toUpperCase();
}

function roleLabel(role: RoleType) {
  if (role === 'cn')   return 'CN';
  if (role === 'acp')  return 'APC';
  if (role === 'none') return 'Sans rôle';
  return 'AP';
}

function roleBg(role: RoleType) {
  if (role === 'cn')   return 'bg-amber-500';
  if (role === 'acp')  return 'bg-blue-500';
  if (role === 'none') return 'bg-slate-400';
  return 'bg-violet-500';
}

function roleBadge(role: RoleType) {
  if (role === 'cn')   return 'bg-amber-50 text-amber-700 border-amber-200';
  if (role === 'acp')  return 'bg-blue-50 text-blue-700 border-blue-200';
  if (role === 'none') return 'bg-slate-50 text-slate-600 border-slate-200';
  return 'bg-violet-50 text-violet-700 border-violet-200';
}

// ─────────────────────────────────────────────────────────────
// CARD
// ─────────────────────────────────────────────────────────────
function ContactCard({ role, fn, ln, email, phone, city, poleName, poleCode, assocName, isActive, isSuperAdmin, fonctionLabel }: {
  role: RoleType;
  fn: string; ln: string; email: string; phone?: string; city?: string;
  poleName?: string; poleCode?: string; assocName?: string;
  isActive: boolean; isSuperAdmin?: boolean;
  fonctionLabel?: string;
}) {
  return (
    <div className={`bg-white rounded-2xl border border-slate-100 shadow-sm p-4 flex flex-col gap-3 ${!isActive ? 'opacity-60' : ''}`}>
      {/* Avatar + nom + badge */}
      <div className="flex items-start gap-3">
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-white text-sm font-bold shrink-0 ${roleBg(role)}`}>
          {initials(fn, ln)}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-semibold text-slate-900 truncate">{fn} {ln}</p>
            {isSuperAdmin && (
              <span title="Super admin" className="shrink-0"><Crown className="w-3.5 h-3.5 text-amber-500" /></span>
            )}
          </div>
          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${roleBadge(role)}`}>
              {roleLabel(role)}
            </span>
            {fonctionLabel && fonctionLabel !== 'Membre CN' && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-slate-50 text-slate-600 border-slate-200">
                {fonctionLabel}
              </span>
            )}
            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
              {isActive ? 'Actif' : 'Inactif'}
            </span>
          </div>
        </div>
      </div>

      {/* Coordonnées */}
      <div className="space-y-1.5 text-sm">
        <a href={`mailto:${email}`}
          className="flex items-center gap-2 text-slate-600 hover:text-violet-600 transition-colors min-w-0">
          <Mail className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          <span className="truncate">{email}</span>
        </a>
        {phone && (
          <div className="flex items-center gap-2 text-slate-500">
            <Phone className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span>{phone}</span>
          </div>
        )}
        {city && (
          <div className="flex items-center gap-2 text-slate-500">
            <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span>{city}</span>
          </div>
        )}
      </div>

      {/* Pôle + Association (pour animateurs) */}
      {(poleName || assocName) && (
        <div className="pt-2 border-t border-slate-50 space-y-1 text-xs text-slate-500">
          {poleName && (
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded text-[10px]">{poleCode}</span>
              <span className="truncate">{poleName}</span>
            </div>
          )}
          {assocName && (
            <div className="flex items-center gap-1.5">
              <Building2 className="w-3 h-3 shrink-0 text-slate-400" />
              <span className="truncate">{assocName}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────────────────────────
export function AnnuaireORA() {
  const [cnMembers, setCnMembers]   = useState<CNMember[]>([]);
  const [animateurs, setAnimateurs] = useState<Animateur[]>([]);
  const [poles, setPoles]           = useState<Pole[]>([]);
  const [associations, setAssociations] = useState<Association[]>([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState<string | null>(null);
  const [tab, setTab]               = useState<TabKey>('all');
  const [search, setSearch]         = useState('');
  const [filterPole, setFilterPole] = useState('');
  const [filterAssoc, setFilterAssoc] = useState('');
  const [displayCount, setDisplayCount] = useState(PAGE_DISPLAY);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [annRes, polesRes] = await Promise.all([
        api.get('/cn/annuaire/'),
        api.get('/poles/?page_size=100'),
      ]);
      setCnMembers(annRes.data.cn_members ?? []);
      setAnimateurs(annRes.data.animateurs ?? []);
      const poleList: Pole[] = polesRes.data.results ?? polesRes.data ?? [];
      setPoles(poleList);
    } catch { setError('Erreur de chargement'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  // Associations dynamiques selon le pôle sélectionné
  useEffect(() => {
    if (!filterPole) {
      // Toutes les associations des animateurs chargés
      const map = new Map<number, Association>();
      animateurs.forEach(a => {
        if (!map.has(a.association_id))
          map.set(a.association_id, { id: a.association_id, name: a.association_name, code: '' });
      });
      setAssociations(Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name)));
    } else {
      const map = new Map<number, Association>();
      animateurs.filter(a => String(a.pole_id) === filterPole).forEach(a => {
        if (!map.has(a.association_id))
          map.set(a.association_id, { id: a.association_id, name: a.association_name, code: '' });
      });
      setAssociations(Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name)));
      setFilterAssoc('');
    }
  }, [filterPole, animateurs]);

  // Reset affichage quand les filtres changent
  useEffect(() => { setDisplayCount(PAGE_DISPLAY); }, [tab, search, filterPole, filterAssoc]);

  // Construction de la liste unifiée filtrée
  const items = useMemo(() => {
    const q = search.trim().toLowerCase();

    type Card = { type: RoleType; key: string; data: CNMember | Animateur };
    const cards: Card[] = [];

    // Membres CN : inclus seulement si onglet CN ou "Tous" SANS filtre pôle actif
    // (les CN sont nationaux — un filtre pôle ne les concerne pas)
    if (tab === 'all' || tab === 'cn') {
      cnMembers.forEach(m => {
        // Si un filtre pôle est actif, n'inclure que les CN attachés à ce pôle
        if (filterPole && String(m.pole_id) !== filterPole) return;
        // Le filtre association ne s'applique pas aux CN
        if (q && !`${m.first_name} ${m.last_name} ${m.email} ${m.ville ?? ''} ${m.association_name ?? ''} ${m.fonction_label ?? ''}`.toLowerCase().includes(q)) return;
        cards.push({ type: 'cn', key: `cn-${m.id}`, data: m });
      });
    }

    if (tab === 'all' || tab === 'acp' || tab === 'ap') {
      animateurs.forEach(a => {
        if (tab === 'acp' && !a.is_acp) return;
        if (tab === 'ap'  && !a.is_ap)  return;
        if (filterPole  && String(a.pole_id)        !== filterPole)  return;
        if (filterAssoc && String(a.association_id) !== filterAssoc) return;
        if (q && !`${a.first_name} ${a.last_name} ${a.email} ${a.pole_name} ${a.association_name}`.toLowerCase().includes(q)) return;
        cards.push({ type: a.is_acp ? 'acp' : a.is_ap ? 'ap' : 'none', key: `anim-${a.id}`, data: a });
      });
    }

    return cards;
  }, [tab, search, filterPole, filterAssoc, cnMembers, animateurs]);

  // Tranche affichée (frontend "charger plus")
  const visibleItems = items.slice(0, displayCount);
  const hasMore = displayCount < items.length;

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: 'all', label: 'Tous',       count: cnMembers.length + animateurs.length },
    { key: 'cn',  label: 'Membres CN', count: cnMembers.length },
    { key: 'acp', label: 'APCs',       count: animateurs.filter(a => a.is_acp).length },
    { key: 'ap',  label: 'APs',        count: animateurs.filter(a => a.is_ap).length },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Annuaire ORA</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {items.length !== cnMembers.length + animateurs.length
              ? `${items.length} résultat${items.length > 1 ? 's' : ''} sur ${cnMembers.length + animateurs.length} membres`
              : `${cnMembers.length + animateurs.length} membres au total`
            }
          </p>
        </div>
        {/* Barre de recherche header */}
        <div className="relative w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Rechercher…"
            className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400" />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 bg-slate-100 rounded-xl p-1 w-fit flex-wrap">
        {tabs.map(t => (
          <button key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-all ${tab === t.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
            {t.label}
            <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${tab === t.key ? 'bg-violet-100 text-violet-700' : 'bg-slate-200 text-slate-500'}`}>
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {/* Filtres pôle + association (masqués sur onglet CN) */}
      {tab !== 'cn' && (
        <div className="flex flex-wrap gap-3">
          <select value={filterPole} onChange={e => setFilterPole(e.target.value)}
            className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30">
            <option value="">Tous les pôles</option>
            {poles.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          {associations.length > 0 && (
            <select value={filterAssoc} onChange={e => setFilterAssoc(e.target.value)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30">
              <option value="">Toutes les associations</option>
              {associations.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          )}
        </div>
      )}

      {/* Contenu */}
      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-8 h-8 animate-spin text-slate-300" />
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
          <AlertCircle className="w-8 h-8 text-red-400 mx-auto mb-2" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-24 text-slate-400">
          <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">Aucun membre trouvé</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {visibleItems.map(item => {
              if (item.type === 'cn') {
                const m = item.data as CNMember;
                return (
                  <ContactCard key={item.key}
                    role="cn"
                    fn={m.first_name} ln={m.last_name}
                    email={m.email} phone={m.phone} city={m.ville || undefined}
                    assocName={m.association_name || undefined}
                    poleName={m.pole_name || undefined}
                    isActive={m.is_active} isSuperAdmin={m.is_super_admin}
                    fonctionLabel={m.fonction_label} />
                );
              }
              const a = item.data as Animateur;
              return (
                <ContactCard key={item.key}
                  role={item.type}
                  fn={a.first_name} ln={a.last_name}
                  email={a.email} phone={a.phone} city={a.city}
                  poleName={a.pole_name} poleCode={a.pole_code}
                  assocName={a.association_name}
                  isActive={a.is_active} />
              );
            })}
          </div>

          {/* Charger plus (frontend — pas de requête réseau) */}
          {hasMore && (
            <div className="text-center pt-2">
              <button
                onClick={() => setDisplayCount(c => c + PAGE_DISPLAY)}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-all shadow-sm"
              >
                <ChevronDown className="w-4 h-4" />
                Afficher plus ({items.length - displayCount} restant{items.length - displayCount > 1 ? 's' : ''})
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
