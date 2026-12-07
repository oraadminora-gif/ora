// src/entry-server.tsx
/* eslint-disable react-refresh/only-export-components -- fichier de construction, jamais rechargé à chaud */
// Utilisé uniquement à la construction du site (scripts/prerender.mjs) pour
// produire le HTML des pages publiques, lisible par les moteurs de recherche
// sans exécuter le JavaScript. Dans le navigateur, main.tsx prend le relais.
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { AppRoutes } from './App';

export { PAGES_PUBLIQUES, SITE_URL } from './seo/pages';

export function render(chemin: string): string {
  return renderToString(
    <AuthProvider>
      <StaticRouter location={chemin}>
        <AppRoutes />
      </StaticRouter>
    </AuthProvider>,
  );
}
