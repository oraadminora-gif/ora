// src/components/implantations/CarteVillesPoles.tsx
// Carte « Implantation des pôles » : départements couverts en vert, villes
// (y compris antennes) avec leur nom, encart de chiffres. Exportable en PDF.
import { useMemo, type Ref } from 'react';
import { geoConicConformal } from 'd3-geo';
import {
  ComposableMap, createCoordinates, Geographies, Geography, Marker,
} from '@vnedyalk0v/react19-simple-maps';
import { Download } from 'lucide-react';

export interface VillePole { name: string; lat: number | null; lon: number | null }

interface Props {
  poles: { villes: VillePole[] }[];
  coveredDeptCodes: Set<string>;
  nbPoles: number;
  nbDepartements: number;
  geoData: unknown;
  /** Zone imprimée par l'export PDF */
  contentRef?: Ref<HTMLDivElement>;
  onExport?: () => void;
}

// ── Dimensions et projection (identiques à ComposableMap ci-dessous) ─────────
const W = 800;
const H = 700;
const CENTRE: [number, number] = [2.2, 46.5];
const ECHELLE = 3450;
const projection = geoConicConformal().center(CENTRE).scale(ECHELLE).translate([W / 2, H / 2]);

const VERT        = '#a6e283';
const VERT_BORD   = '#8a5a86';
const GRIS        = '#efefef';
const GRIS_BORD   = '#b58fb0';

// ── Placement des noms de villes sans chevauchement ──────────────────────────
type Boite = [number, number, number, number]; // x, y, largeur, hauteur
type Ancre = 'start' | 'end' | 'middle';
interface Placement { dx: number; dy: number; ancre: Ancre; trait: boolean }

const LARGEUR_CAR = 5.6;  // largeur approximative d'un caractère (9 px gras)
const HAUTEUR     = 11;

function chevauche(a: Boite, b: Boite, marge = 1.5): boolean {
  return a[0] < b[0] + b[2] + marge && a[0] + a[2] + marge > b[0] &&
         a[1] < b[1] + b[3] + marge && a[1] + a[3] + marge > b[1];
}

function placerNoms(villes: { name: string; lon: number; lat: number }[]): Placement[] {
  const pts = villes.map(v => (projection([v.lon, v.lat]) ?? [W / 2, H / 2]) as [number, number]);
  const occupees: Boite[] = pts.map(([x, y]) => [x - 3, y - 3, 6, 6]);  // les points eux-mêmes
  const res: Placement[] = new Array(villes.length);

  villes.forEach((v, i) => {
    const [x, y] = pts[i];
    const w = v.name.length * LARGEUR_CAR + 2;
    let choisi: (Omit<Placement, 'trait'> & { b: Boite }) | null = null;
    let distance = 5;

    for (const d of [5, 8, 12, 17, 23, 30, 38, 48]) {
      distance = d;
      const candidats: (Omit<Placement, 'trait'> & { b: Boite })[] = [
        { dx: d,  dy: 3,          ancre: 'start',  b: [x + d,       y + 3 - HAUTEUR, w, HAUTEUR] },
        { dx: 0,  dy: -d,         ancre: 'middle', b: [x - w / 2,   y - d - HAUTEUR, w, HAUTEUR] },
        { dx: -d, dy: 3,          ancre: 'end',    b: [x - d - w,   y + 3 - HAUTEUR, w, HAUTEUR] },
        { dx: 0,  dy: d + HAUTEUR - 2, ancre: 'middle', b: [x - w / 2, y + d - 2,    w, HAUTEUR] },
        { dx: d,  dy: -d,         ancre: 'start',  b: [x + d,       y - d - HAUTEUR, w, HAUTEUR] },
        { dx: d,  dy: d + 6,      ancre: 'start',  b: [x + d,       y + d - 4,       w, HAUTEUR] },
        { dx: -d, dy: -d,         ancre: 'end',    b: [x - d - w,   y - d - HAUTEUR, w, HAUTEUR] },
        { dx: -d, dy: d + 6,      ancre: 'end',    b: [x - d - w,   y + d - 4,       w, HAUTEUR] },
      ];
      choisi = candidats.find(c => !occupees.some(o => chevauche(c.b, o))) ?? null;
      if (choisi) break;
    }
    if (!choisi) { choisi = { dx: 5, dy: 3, ancre: 'start', b: [x + 5, y + 3 - HAUTEUR, w, HAUTEUR] }; distance = 5; }
    occupees.push(choisi.b);
    // Nom éloigné de son point : un petit trait les relie
    res[i] = { dx: choisi.dx, dy: choisi.dy, ancre: choisi.ancre, trait: distance >= 12 };
  });
  return res;
}

export function CarteVillesPoles({
  poles, coveredDeptCodes, nbPoles, nbDepartements, geoData, contentRef, onExport,
}: Props) {
  // Villes géolocalisées, sans doublon (une ville peut figurer dans deux pôles)
  const villes = useMemo(() => {
    const vues = new Set<string>();
    return poles.flatMap(p => p.villes)
      .filter(v => v.lat !== null && v.lon !== null)
      .filter(v => {
        const cle = v.name.trim().toLowerCase();
        if (vues.has(cle)) return false;
        vues.add(cle);
        return true;
      })
      .map(v => ({ name: v.name, lon: v.lon as number, lat: v.lat as number }));
  }, [poles]);

  const placements = useMemo(() => placerNoms(villes), [villes]);
  const dateEdition = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' });

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      <div className="no-print flex items-center justify-between px-5 py-4 border-b border-slate-50">
        <div>
          <h2 className="text-base font-bold text-slate-900">Carte des villes</h2>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {villes.length} ville{villes.length > 1 ? 's' : ''} (y compris antennes)
          </p>
        </div>
        {onExport && (
          <button
            onClick={onExport}
            className="flex items-center gap-2 px-3 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
          >
            <Download className="w-4 h-4" /> Exporter en PDF
          </button>
        )}
      </div>

      {/* Zone exportée */}
      <div ref={contentRef} className="relative p-4 carte-villes-print">
        {/* En-tête posé sur la mer, en haut à gauche : encart de chiffres, logo, titre */}
        <div className="absolute top-4 left-4 z-10 flex items-start gap-6">
          <table className="text-[11px] border-collapse">
            <tbody>
              {[
                { label: 'Édition des données au', valeur: dateEdition, style: 'bg-white' },
                { label: 'Département sans pôle',  valeur: '',           style: 'bg-[#efefef]' },
                { label: 'Localisation y c. antennes', valeur: '• Ville', style: 'bg-white' },
                { label: 'Nb pôles',               valeur: String(nbPoles),        style: 'bg-[#a6e283] font-bold' },
                { label: 'Nb de départements couverts', valeur: String(nbDepartements), style: 'bg-[#a6e283] font-bold' },
              ].map(l => (
                <tr key={l.label}>
                  <td className="border border-slate-500 px-2 py-0.5 text-right font-semibold">{l.label}</td>
                  <td className={`border border-slate-500 px-2 py-0.5 text-center min-w-[60px] ${l.style}`}>{l.valeur}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <img src="/image.png" alt="ORA" className="h-12 w-auto object-contain" />
          <h3 className="text-lg font-bold text-slate-800 self-center">Implantation des pôles</h3>
        </div>

        <ComposableMap
          projection="geoConicConformal"
          projectionConfig={{ center: createCoordinates(CENTRE[0], CENTRE[1]), scale: ECHELLE }}
          width={W}
          height={H}
          className="w-full"
          style={{ display: 'block' }}
        >
          {geoData != null && (
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            <Geographies geography={geoData as any}>
              {({ geographies }) =>
                geographies.map((geo, i) => {
                  const code = (geo.properties?.code as string | undefined) ?? String(i);
                  const couvert = coveredDeptCodes.has(code);
                  return (
                    <Geography
                      key={i}
                      geography={geo}
                      fill={couvert ? VERT : GRIS}
                      stroke={couvert ? VERT_BORD : GRIS_BORD}
                      strokeWidth={0.5}
                      style={{ default: { outline: 'none' }, hover: { outline: 'none' }, pressed: { outline: 'none' } }}
                    />
                  );
                })
              }
            </Geographies>
          )}

          {villes.map((v, i) => {
            const p = placements[i];
            return (
              <Marker key={`${v.name}-${i}`} coordinates={createCoordinates(v.lon, v.lat)}>
                <circle r={2} fill="#111827" />
                {p.trait && (
                  <line
                    x1={0} y1={0}
                    x2={p.ancre === 'start' ? p.dx - 1 : p.ancre === 'end' ? p.dx + 1 : 0}
                    y2={p.ancre === 'middle' ? (p.dy < 0 ? p.dy + 1 : p.dy - 9) : p.dy - 3}
                    stroke="#475569" strokeWidth={0.5}
                  />
                )}
                <text
                  x={p.dx}
                  y={p.dy}
                  textAnchor={p.ancre}
                  style={{
                    fontSize: '9px', fontWeight: 700, fill: '#111827',
                    fontFamily: 'Arial, Helvetica, sans-serif',
                    paintOrder: 'stroke', stroke: 'rgba(255,255,255,0.7)', strokeWidth: 2,
                    pointerEvents: 'none', userSelect: 'none',
                  }}
                >
                  {v.name}
                </text>
              </Marker>
            );
          })}
        </ComposableMap>
      </div>
    </div>
  );
}
