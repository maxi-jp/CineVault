import { useState, useEffect, useCallback } from 'react';

export type MainTab = 'quick' | 'collection' | 'backlog' | 'wanted' | 'database' | 'options';

const TAB_TO_SLUG: Record<MainTab, string> = {
  quick: 'vista-rapida',
  collection: 'coleccion',
  backlog: 'backlog',
  wanted: 'buscados',
  database: 'base-de-datos',
  options: 'opciones',
};

const SLUG_TO_TAB: Record<string, MainTab> = {
  'vista-rapida': 'quick',
  quick: 'quick',
  coleccion: 'collection',
  collection: 'collection',
  backlog: 'backlog',
  buscados: 'wanted',
  wanted: 'wanted',
  'base-de-datos': 'database',
  database: 'database',
  db: 'database',
  opciones: 'options',
  options: 'options',
};

export interface HashRouteState {
  tab: MainTab;
  params: URLSearchParams;
}

function parseHash(): HashRouteState {
  const raw = (typeof window !== 'undefined' ? window.location.hash : '').replace(/^#\/?/, '');
  if (!raw) {
    return { tab: 'quick', params: new URLSearchParams() };
  }
  const [slug, queryStr] = raw.split('?');
  const tab = SLUG_TO_TAB[slug] ?? 'quick';
  return { tab, params: new URLSearchParams(queryStr ?? '') };
}

function formatHash(tab: MainTab, params?: Record<string, string | null | undefined>): string {
  const slug = TAB_TO_SLUG[tab];
  const sp = new URLSearchParams();
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v) sp.set(k, v);
    }
  }
  const qs = sp.toString();
  return qs ? `#/${slug}?${qs}` : `#/${slug}`;
}

export function useHashRoute() {
  const [route, setRoute] = useState<HashRouteState>(() => parseHash());

  useEffect(() => {
    if (!window.location.hash) {
      window.history.replaceState(null, '', formatHash('quick'));
    }
    const onHashChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback(
    (tab: MainTab, params?: Record<string, string | null | undefined>) => {
      const nextHash = formatHash(tab, params);
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      } else {
        setRoute(parseHash());
      }
    },
    [],
  );

  const setQueryParam = useCallback((key: string, value: string | null | undefined) => {
    const current = parseHash();
    if (value) {
      current.params.set(key, value);
    } else {
      current.params.delete(key);
    }
    const nextObj: Record<string, string> = {};
    current.params.forEach((v, k) => {
      nextObj[k] = v;
    });
    const nextHash = formatHash(current.tab, nextObj);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  }, []);

  return {
    activeTab: route.tab,
    routeParams: route.params,
    navigate,
    setQueryParam,
  };
}
