// src/components/implantations/CarteVillesPoles.tsx
// Carte « Implantation des pôles » : départements couverts en vert, villes
// (y compris antennes) avec leur nom, encart de chiffres. Exportable en PDF.
import { useMemo, type Ref } from 'react';
import { geoConicConformal, geoPath } from 'd3-geo';
import {
  ComposableMap, createCoordinates, Geographies, Geography, Marker,
} from '@vnedyalk0v/react19-simple-maps';
import { Download } from 'lucide-react';
import { geoPourCarte } from '../../utils/geoPourCarte';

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

// ── Placement des noms de villes ─────────────────────────────────────────────
// Chaque nom a des positions possibles autour de son point (droite, gauche,
// dessus, dessous, diagonales, de plus en plus loin). On cherche ensemble la
// meilleure combinaison : nom collé au point, de préférence à droite et sur la
// terre, sans recouvrir un autre nom, un autre point ou un trait de rappel.
type Boite = [number, number, number, number]; // x, y, largeur, hauteur
type Ancre = 'start' | 'end' | 'middle';
interface Placement { dx: number; dy: number; ancre: Ancre; trait: [number, number] | null }
interface Candidat { b: Boite; ancre: Ancre; cout: number; trait: [number, number] | null; marge?: boolean }
const estMarge = (c: Candidat) => c.marge === true;

const POLICE   = 'bold 9px Arial, Helvetica, sans-serif';
const HAUTEUR  = 9;   // hauteur d'un nom (9 px)
const ASCENT   = 7;   // de la ligne de base au haut des lettres
// En-tête (encart, logo, titre) posé sur le haut gauche de la carte
const ENTETE: Boite = [0, 0, 420, 118];

let ctxMesure: CanvasRenderingContext2D | null | undefined;
function largeurTexte(t: string): number {
  if (ctxMesure === undefined) {
    ctxMesure = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
    if (ctxMesure) ctxMesure.font = POLICE;
  }
  return ctxMesure ? ctxMesure.measureText(t).width : t.length * 5.6;
}

/** Fond sous un point de la carte : 2 = département d'un pôle (vert),
 *  1 = autre département, 0 = mer ou étranger. Pour garder les noms sur le vert. */
function masqueFond(geoData: unknown, verts: Set<string>): ((x: number, y: number) => number) | null {
  if (geoData == null || typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const features: any[] = (geoData as any).features ?? [];
  const chemin = geoPath(projection, ctx);
  for (const f of features) {
    ctx.beginPath();
    chemin(f);
    ctx.fillStyle = verts.has(f.properties?.code) ? '#ff0000' : '#0000ff';
    ctx.fill();
  }
  const px = ctx.getImageData(0, 0, W, H).data;
  return (x, y) => {
    const xi = Math.round(x), yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= W || yi >= H) return 0;
    const k = (yi * W + xi) * 4;
    if (px[k + 3] === 0) return 0;
    return px[k] > px[k + 2] ? 2 : 1;
  };
}

function recouvrement(a: Boite, b: Boite, marge = 1.5): number {
  const l = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]) + marge;
  const h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]) + marge;
  return l > 0 && h > 0 ? l * h : 0;
}

function segmentsSeCroisent(p1: number[], p2: number[], p3: number[], p4: number[]): boolean {
  const d = (a: number[], b: number[], c: number[]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function segmentCoupeBoite(a: number[], b: number[], box: Boite): boolean {
  const [x, y, w, h] = box;
  const dedans = (p: number[]) => p[0] > x && p[0] < x + w && p[1] > y && p[1] < y + h;
  if (dedans(a) || dedans(b)) return true;
  const c = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  return c.some((p, i) => segmentsSeCroisent(a, b, p, c[(i + 1) % 4]));
}

// Directions : [dx, dy, ancre, préférence] (droite d'abord, comme sur une carte classique)
const DIRECTIONS: [number, number, Ancre, number][] = [
  [1, 0, 'start', 0], [-1, 0, 'end', 0.5], [0, -1, 'middle', 0.8], [0, 1, 'middle', 0.9],
  [1, -1, 'start', 1.1], [1, 1, 'start', 1.2], [-1, -1, 'end', 1.4], [-1, 1, 'end', 1.5],
];
const DISTANCES = [4.5, 8, 12, 17];

// Là où c'est trop serré, le nom part dans la marge (mer, pays voisins),
// aligné en colonne, avec une flèche vers son point.
const COLONNE_DROITE = 668;  // début des noms, à droite de la France
const COLONNE_GAUCHE = 84;   // fin des noms, à gauche (océan)
const PAS_COLONNE    = 11;

function candidatsPour(x: number, y: number, w: number, fond: ((x: number, y: number) => number) | null): Candidat[] {
  const res: Candidat[] = [];
  for (const d of DISTANCES) {
    for (const [ux, uy, ancre, pref] of DIRECTIONS) {
      const diag = ux !== 0 && uy !== 0 ? 0.75 : 1;
      const ox = ux * d * diag, oy = uy * d * diag;
      const bx = ux > 0 ? x + ox : ux < 0 ? x + ox - w : x - w / 2;
      const by = uy < 0 ? y + oy - HAUTEUR : uy > 0 ? y + oy : y - HAUTEUR / 2;
      const b: Boite = [bx, by, w, HAUTEUR];
      // Trait de rappel quand le nom est éloigné : du point au bord le plus proche du nom
      const tx = Math.min(Math.max(x, bx), bx + w), ty = Math.min(Math.max(y, by), by + HAUTEUR);
      const loin = Math.hypot(tx - x, ty - y) > 9;
      let cout = pref + (d - DISTANCES[0]) * 0.35;
      if (fond) {
        // Nom sur le vert de préférence, sinon sur la terre, la mer en dernier
        for (let k = 0; k <= 4; k++) {
          const f = fond(bx + (w * k) / 4, by + HAUTEUR / 2);
          cout += f === 2 ? 0 : f === 1 ? 0.45 : 0.6;
        }
      }
      if (bx < 2 || by < 2 || bx + w > W - 2 || by + HAUTEUR > H - 2) cout += 1000;
      cout += recouvrement(b, ENTETE, 0) > 0 ? 1000 : 0;
      res.push({ b, ancre, cout, trait: loin ? [tx - x, ty - y] : null });
    }
  }
  // Positions dans la marge, du côté le plus proche
  const droite = x > W / 2;
  for (let yy = 125; yy + HAUTEUR < H - 5; yy += PAS_COLONNE) {
    const bx = droite ? COLONNE_DROITE : COLONNE_GAUCHE - w;
    const b: Boite = [bx, yy, w, HAUTEUR];
    const tx = droite ? bx - 2 : bx + w + 2, ty = yy + HAUTEUR / 2;
    let cout = 4 + Math.hypot(tx - x, ty - y) * 0.03;
    if (fond) {
      // La marge doit être vide : pas sur la France (ni sur la Corse)
      for (let k = 0; k <= 4; k++) if (fond(bx + (w * k) / 4, yy + HAUTEUR / 2) !== 0) cout += 50;
    }
    if (recouvrement(b, ENTETE, 0) > 0) cout += 1000;
    res.push({ b, ancre: droite ? 'start' : 'end', cout, trait: [tx - x, ty - y], marge: true });
  }
  return res;
}

/** Distance d'un point à un segment */
function distSegment(p: number[], a: number[], b: number[]): number {
  const vx = b[0] - a[0], vy = b[1] - a[1];
  const l2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2));
  return Math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy);
}

function placerNoms(
  villes: { name: string; lon: number; lat: number }[], geoData: unknown, verts: Set<string>,
): Placement[] {
  const n = villes.length;
  const pts = villes.map(v => (projection([v.lon, v.lat]) ?? [W / 2, H / 2]) as [number, number]);
  const fond = masqueFond(geoData, verts);
  const points: Boite[] = pts.map(([x, y]) => [x - 3.5, y - 3.5, 7, 7]);
  const cands = villes.map((v, i) => candidatsPour(pts[i][0], pts[i][1], largeurTexte(v.name) + 1, fond));
  // Un nom ne doit pas être plus près du point d'une autre ville que du sien
  const distBoite = ([px, py]: number[], [bx, by, bw, bh]: Boite) =>
    Math.hypot(px - Math.min(Math.max(px, bx), bx + bw), py - Math.min(Math.max(py, by), by + bh));
  cands.forEach((liste, i) => liste.forEach(c => {
    const d = distBoite(pts[i], c.b);
    if (pts.some((q, j) => j !== i && distBoite(q, c.b) < d + 2)) c.cout += 15;
  }));
  // Zone très serrée (plusieurs villes à moins de 25 unités) : le nom part
  // plutôt dans la marge, avec une flèche
  cands.forEach((liste, i) => {
    const serre = pts.filter((q, j) => j !== i && Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]) < 25).length;
    if (serre >= 2) liste.forEach(c => { if (!estMarge(c)) c.cout += 3 * serre; });
  });

  const segment = (i: number, c: Candidat) =>
    c.trait ? [pts[i], [pts[i][0] + c.trait[0], pts[i][1] + c.trait[1]]] : null;

  // Coût d'un candidat de la ville i, compte tenu des choix actuels des autres
  const choix: number[] = new Array(n).fill(0);
  const coutDe = (i: number, c: Candidat): number => {
    let cout = c.cout;
    const seg = segment(i, c);
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const cj = cands[j][choix[j]];
      cout += recouvrement(c.b, cj.b) * 4 + (recouvrement(c.b, cj.b) > 0 ? 40 : 0);
      if (recouvrement(c.b, points[j], 1) > 0) cout += 40;
      const segj = segment(j, cj);
      if (seg) {
        if (segmentCoupeBoite(seg[0], seg[1], cj.b)) cout += 25;
        if (segj && segmentsSeCroisent(seg[0], seg[1], segj[0], segj[1])) cout += 25;
      }
      if (segj && segmentCoupeBoite(segj[0], segj[1], c.b)) cout += 25;
      // Une flèche ne passe pas sur le point d'une autre ville
      if (seg && distSegment(pts[j], seg[0], seg[1]) < 5) cout += 30;
    }
    return cout;
  };

  // Les villes les plus entourées choisissent en premier
  const voisins = pts.map(([x, y]) => pts.filter(([a, b]) => Math.hypot(a - x, b - y) < 60).length);
  const ordre = [...Array(n).keys()].sort((a, b) => voisins[b] - voisins[a]);
  const places = new Set<number>();
  // Premier passage : chacun prend la meilleure place parmi celles laissées libres
  const coutPartiel = (i: number, c: Candidat) => {
    let cout = c.cout;
    for (const j of places) {
      const cj = cands[j][choix[j]];
      if (recouvrement(c.b, cj.b) > 0) cout += 40 + recouvrement(c.b, cj.b) * 4;
    }
    for (let j = 0; j < n; j++) if (j !== i && recouvrement(c.b, points[j], 1) > 0) cout += 40;
    return cout;
  };
  for (const i of ordre) {
    let mieux = 0, meilleur = Infinity;
    cands[i].forEach((c, k) => { const v = coutPartiel(i, c); if (v < meilleur) { meilleur = v; mieux = k; } });
    choix[i] = mieux;
    places.add(i);
  }
  // Puis on améliore : chacun revoit sa place tant que l'ensemble s'améliore
  for (let tour = 0; tour < 12; tour++) {
    let change = false;
    for (const i of ordre) {
      let mieux = choix[i], meilleur = coutDe(i, cands[i][choix[i]]);
      cands[i].forEach((c, k) => { const v = coutDe(i, c); if (v < meilleur - 1e-6) { meilleur = v; mieux = k; } });
      if (mieux !== choix[i]) { choix[i] = mieux; change = true; }
    }
    if (!change) break;
  }

  return villes.map((_, i) => {
    const c = cands[i][choix[i]];
    const [x, y] = pts[i];
    const tx = c.ancre === 'start' ? c.b[0] : c.ancre === 'end' ? c.b[0] + c.b[2] : c.b[0] + c.b[2] / 2;
    return { dx: tx - x, dy: c.b[1] + ASCENT - y, ancre: c.ancre, trait: c.trait };
  });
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

  // Recalcul seulement si les villes ou les départements changent vraiment
  // (la page parente recrée ces listes à chaque affichage)
  const cleVilles = JSON.stringify(villes);
  const cleVerts = [...coveredDeptCodes].sort().join(',');
  const placements = useMemo(
    () => placerNoms(villes, geoData, coveredDeptCodes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cleVilles, cleVerts, geoData],
  );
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
                { label: 'Localisation y c. antennes', valeur: <><span className="inline-block w-2 h-2 rounded-full bg-[#dc2626] align-middle mr-1" />Ville</>, style: 'bg-white' },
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
            <Geographies geography={geoPourCarte(geoData, `villes-${ECHELLE}-${W}x${H}`) as any}>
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

          <defs>
            <marker id="fleche-ville" viewBox="0 0 10 10" refX="9" refY="5"
              markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#334155" />
            </marker>
          </defs>
          {villes.map((v, i) => {
            const p = placements[i];
            return (
              <Marker key={`${v.name}-${i}`} coordinates={createCoordinates(v.lon, v.lat)}>
                <circle r={3} fill="#dc2626" stroke="#ffffff" strokeWidth={1} />
                {p.trait && (() => {
                  // Flèche du nom vers le point (s'arrête au bord du point)
                  const [tx, ty] = p.trait;
                  const l = Math.hypot(tx, ty) || 1;
                  return (
                    <line x1={tx} y1={ty} x2={(tx / l) * 4.5} y2={(ty / l) * 4.5}
                      stroke="#334155" strokeWidth={0.7} markerEnd="url(#fleche-ville)" />
                  );
                })()}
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
