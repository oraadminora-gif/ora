// src/seo/MetaPage.tsx
// Met à jour le titre de l'onglet, la description et les informations pour
// les moteurs de recherche à chaque changement de page.
// Les pages privées (espaces membres, connexion, liens personnels, page
// introuvable) sont marquées « noindex » : les moteurs ne les affichent pas.
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { SITE_NOM, SITE_URL, seoDe } from './pages';

function balise(selecteur: string, creer: () => HTMLElement): HTMLElement {
  return document.head.querySelector<HTMLElement>(selecteur) ?? document.head.appendChild(creer());
}

function meta(attribut: 'name' | 'property', cle: string, valeur: string) {
  balise(`meta[${attribut}="${cle}"]`, () => {
    const m = document.createElement('meta');
    m.setAttribute(attribut, cle);
    return m;
  }).setAttribute('content', valeur);
}

export function MetaPage() {
  const { pathname } = useLocation();

  useEffect(() => {
    const page = seoDe(pathname);
    if (page) {
      const url = SITE_URL + page.chemin;
      document.title = page.titre;
      meta('name', 'description', page.description);
      meta('name', 'robots', 'index, follow');
      meta('property', 'og:title', page.titre);
      meta('property', 'og:description', page.description);
      meta('property', 'og:url', url);
      balise('link[rel="canonical"]', () => {
        const l = document.createElement('link');
        l.setAttribute('rel', 'canonical');
        return l;
      }).setAttribute('href', url);
    } else {
      document.title = SITE_NOM;
      meta('name', 'robots', 'noindex, nofollow');
      document.head.querySelector('link[rel="canonical"]')?.remove();
    }
  }, [pathname]);

  return null;
}
