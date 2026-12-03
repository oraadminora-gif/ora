// src/utils/geoPourCarte.ts
// La bibliothèque de cartes garde en mémoire le tracé des départements et le
// retrouve par le nom des départements (ici absent), sans tenir compte du zoom
// ni de la taille de la carte. Deux cartes de réglages différents utilisant le
// même fichier se retrouvaient donc avec le même tracé : les points d'une carte
// tombaient à côté de ses départements.
// Cette fonction donne à chaque réglage de carte sa propre copie du fond, avec
// un identifiant par département, pour que chaque carte ait son propre tracé.

const copies = new WeakMap<object, Map<string, unknown>>();

export function geoPourCarte(geoData: unknown, cle: string): unknown {
  if (geoData == null || typeof geoData !== 'object') return geoData;
  let parCle = copies.get(geoData);
  if (!parCle) { parCle = new Map(); copies.set(geoData, parCle); }
  const deja = parCle.get(cle);
  if (deja) return deja;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = geoData as any;
  const copie = {
    type: g.type,
    // l'identifiant en premier : la bibliothèque reconnaît aussi les données
    // par leur début (100 premiers caractères)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    features: (g.features ?? []).map((f: any, i: number) => ({ id: `${cle}:${f.properties?.code ?? i}`, ...f })),
  };
  parCle.set(cle, copie);
  return copie;
}
