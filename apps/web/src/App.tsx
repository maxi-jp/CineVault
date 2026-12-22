import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Clapperboard,
  Layers,
  Film,
  Bookmark,
  ShoppingBag,
  Database,
  Settings,
  Wifi,
  WifiOff,
  RefreshCw,
} from 'lucide-react';
import { localDb } from './db/localDb';
import { syncFromServer } from './services/syncService';
import { QuickView } from './components/QuickView';
import { CollectionView } from './components/CollectionView';
import { BacklogView } from './components/BacklogView';
import { WantedView } from './components/WantedView';
import { DatabaseView } from './components/DatabaseView';
import { OptionsView } from './components/OptionsView';
import { CoverLightboxModal } from './components/CoverLightboxModal';
import { ScrollToTopButton } from './components/ScrollToTopButton';
import { useHashRoute, type MainTab } from './hooks/useHashRoute';

export function App() {
  const { activeTab, routeParams, navigate, setQueryParam } = useHashRoute();
  const [isOnline, setIsOnline] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [allowCatalogDelete, setAllowCatalogDelete] = useState(
    () => localStorage.getItem('cinevault_allow_catalog_delete') === 'true',
  );
  const [showDbIds, setShowDbIds] = useState(
    () => localStorage.getItem('cinevault_show_db_ids') === 'true',
  );
  const [enableMetadataLookup, setEnableMetadataLookup] = useState(
    () => localStorage.getItem('cinevault_enable_metadata_lookup') === 'true',
  );
  const [zoomedCover, setZoomedCover] = useState<{ url: string; title: string } | null>(null);

  function handleToggleCatalogDelete(val: boolean) {
    setAllowCatalogDelete(val);
    localStorage.setItem('cinevault_allow_catalog_delete', String(val));
  }

  function handleToggleShowDbIds(val: boolean) {
    setShowDbIds(val);
    localStorage.setItem('cinevault_show_db_ids', String(val));
  }

  function handleToggleMetadataLookup(val: boolean) {
    setEnableMetadataLookup(val);
    localStorage.setItem('cinevault_enable_metadata_lookup', String(val));
  }

  const movies = useLiveQuery(() => localDb.movies.toArray(), [], []);
  const series = useLiveQuery(() => localDb.series.toArray(), [], []);
  const episodes = useLiveQuery(() => localDb.episodes.toArray(), [], []);
  const movieEntries = useLiveQuery(() => localDb.movieEntries.toArray(), [], []);
  const seriesEntries = useLiveQuery(() => localDb.seriesEntries.toArray(), [], []);
  const storageMedia = useLiveQuery(() => localDb.storageMedia.toArray(), [], []);
  const watchlist = useLiveQuery(() => localDb.watchlistEntries.toArray(), [], []);
  const wantedItems = useLiveQuery(() => localDb.wantedItems.toArray(), [], []);
  const pendingCount = useLiveQuery(() => localDb.syncQueue.count(), [], 0);

  async function handleSync(force = false) {
    setSyncing(true);
    const res = await syncFromServer({ force });
    setIsOnline(res.online);
    if (res.syncedAt) setLastSyncedAt(res.syncedAt);
    setSyncing(false);
  }

  useEffect(() => {
    void handleSync();
    const onOnline = () => void handleSync();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  const selectedStorageId = (() => {
    const raw = routeParams.get('storage');
    if (!raw) return null;
    const n = Number(raw);
    return Number.isInteger(n) && n > 0 ? n : null;
  })();

  const subParam = routeParams.get('sub') ?? undefined;

  function openStorageInspector(storageId: number) {
    navigate('database', { sub: 'storage', storage: String(storageId) });
  }

  const navItems: Array<{ id: MainTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'quick', label: 'Vista rápida', icon: Layers },
    { id: 'collection', label: 'Colección', icon: Film },
    { id: 'backlog', label: 'Backlog', icon: Bookmark },
    { id: 'wanted', label: 'Buscados', icon: ShoppingBag },
    { id: 'database', label: 'Base de datos', icon: Database },
    { id: 'options', label: 'Opciones', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#0b0d12] text-zinc-100 flex flex-col">
      {/* Top Cinema Header */}
      <header className="sticky top-0 z-30 bg-[#0b0d12]/90 backdrop-blur-md border-b border-[#1f2534]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <Clapperboard className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-zinc-100 leading-none">
                CineVault
              </h1>
              <p className="text-[11px] text-zinc-400 mt-0.5">Filmoteca Familiar</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {pendingCount > 0 && (
              <span className="px-2 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] font-medium">
                {pendingCount} pendiente{pendingCount > 1 ? 's' : ''}
              </span>
            )}
            <button
              onClick={() => handleSync(true)}
              disabled={syncing}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border transition disabled:opacity-60 ${
                isOnline
                  ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
                  : 'bg-zinc-800/80 text-zinc-400 border-zinc-700 hover:text-zinc-200'
              }`}
              title="Pulsa para sincronizar con el servidor"
            >
              {syncing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : isOnline ? (
                <Wifi className="w-3.5 h-3.5" />
              ) : (
                <WifiOff className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{isOnline ? 'En línea' : 'Sin conexión'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Bar */}
        <nav className="max-w-6xl mx-auto px-2 sm:px-4 flex overflow-x-auto gap-1 pb-2">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => navigate(id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition ${
                activeTab === id
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-[#131720]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content */}
      <main className={`flex-1 max-w-6xl w-full mx-auto px-4 pt-5 ${activeTab !== 'options' ? 'pb-24' : 'pb-5'}`}>
        {activeTab === 'quick' && (
          <QuickView
            movies={movies}
            series={series}
            episodes={episodes}
            movieEntries={movieEntries}
            seriesEntries={seriesEntries}
            storageMedia={storageMedia}
            watchlist={watchlist}
            wantedItems={wantedItems}
            onSelectStorage={openStorageInspector}
            allowCatalogDelete={allowCatalogDelete}
            showDbIds={showDbIds}
            enableMetadataLookup={enableMetadataLookup}
            onZoomCover={(url, title) => setZoomedCover({ url, title })}
            subTabParam={subParam}
            onChangeSubTab={(sub) => setQueryParam('sub', sub)}
          />
        )}
        {activeTab === 'collection' && (
          <CollectionView
            movies={movies}
            series={series}
            movieEntries={movieEntries}
            seriesEntries={seriesEntries}
            storageMedia={storageMedia}
            watchlist={watchlist}
            onSelectStorage={openStorageInspector}
            allowCatalogDelete={allowCatalogDelete}
            showDbIds={showDbIds}
            enableMetadataLookup={enableMetadataLookup}
            onZoomCover={(url, title) => setZoomedCover({ url, title })}
            subTabParam={subParam}
            onChangeSubTab={(sub) => setQueryParam('sub', sub)}
          />
        )}
        {activeTab === 'backlog' && (
          <BacklogView
            movies={movies}
            series={series}
            episodes={episodes}
            watchlist={watchlist}
            showDbIds={showDbIds}
            onZoomCover={(url, title) => setZoomedCover({ url, title })}
            subTabParam={subParam}
            onChangeSubTab={(sub) => setQueryParam('sub', sub)}
          />
        )}
        {activeTab === 'wanted' && (
          <WantedView
            wantedItems={wantedItems}
            movies={movies}
            movieEntries={movieEntries}
            seriesEntries={seriesEntries}
            storageMedia={storageMedia}
            showDbIds={showDbIds}
            onZoomCover={(url, title) => setZoomedCover({ url, title })}
            subTabParam={subParam}
            onChangeSubTab={(sub) => setQueryParam('sub', sub)}
          />
        )}
        {activeTab === 'database' && (
          <DatabaseView
            movies={movies}
            series={series}
            episodes={episodes}
            movieEntries={movieEntries}
            seriesEntries={seriesEntries}
            storageMedia={storageMedia}
            watchlist={watchlist}
            selectedStorageId={selectedStorageId}
            onSelectStorage={(id) => {
              if (id) {
                navigate('database', { sub: 'storage', storage: String(id) });
              } else {
                navigate('database', { sub: 'storage' });
              }
            }}
            allowCatalogDelete={allowCatalogDelete}
            showDbIds={showDbIds}
            enableMetadataLookup={enableMetadataLookup}
            onZoomCover={(url, title) => setZoomedCover({ url, title })}
            subTabParam={subParam}
            onChangeSubTab={(sub) => navigate('database', { sub })}
          />
        )}
        {activeTab === 'options' && (
          <OptionsView
            isOnline={isOnline}
            lastSyncedAt={lastSyncedAt}
            pendingCount={pendingCount}
            allowCatalogDelete={allowCatalogDelete}
            onToggleCatalogDelete={handleToggleCatalogDelete}
            showDbIds={showDbIds}
            onToggleShowDbIds={handleToggleShowDbIds}
            enableMetadataLookup={enableMetadataLookup}
            onToggleMetadataLookup={handleToggleMetadataLookup}
            onSyncNow={() => handleSync(true)}
            stats={{
              movies: movies.length,
              series: series.length,
              movieEntries: movieEntries.length,
              seriesEntries: seriesEntries.length,
              watchlist: watchlist.length,
              wanted: wantedItems.length,
              storage: storageMedia.length,
            }}
          />
        )}
      </main>

      {activeTab !== 'options' && <ScrollToTopButton />}

      {zoomedCover && (
        <CoverLightboxModal
          url={zoomedCover.url}
          title={zoomedCover.title}
          onClose={() => setZoomedCover(null)}
        />
      )}
    </div>
  );
}

export default App;
