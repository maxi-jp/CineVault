import React, { useState } from 'react';
import { RefreshCw, Download, Server, CheckCircle2, WifiOff } from 'lucide-react';
import { getApiBaseUrl, setApiBaseUrl } from '../services/syncService';
import { localDb } from '../db/localDb';

interface Props {
  isOnline: boolean;
  lastSyncedAt: string;
  pendingCount: number;
  allowCatalogDelete: boolean;
  onToggleCatalogDelete: (val: boolean) => void;
  showDbIds: boolean;
  onToggleShowDbIds: (val: boolean) => void;
  enableMetadataLookup: boolean;
  onToggleMetadataLookup: (val: boolean) => void;
  onSyncNow: () => Promise<void>;
  stats: {
    movies: number;
    series: number;
    movieEntries: number;
    seriesEntries: number;
    watchlist: number;
    wanted: number;
    storage: number;
  };
}

export const OptionsView: React.FC<Props> = ({
  isOnline,
  lastSyncedAt,
  pendingCount,
  allowCatalogDelete,
  onToggleCatalogDelete,
  showDbIds,
  onToggleShowDbIds,
  enableMetadataLookup,
  onToggleMetadataLookup,
  onSyncNow,
  stats,
}) => {
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());
  const [savedMsg, setSavedMsg] = useState('');
  const [syncing, setSyncing] = useState(false);

  async function handleSaveUrl(e: React.FormEvent) {
    e.preventDefault();
    setApiBaseUrl(apiUrl);
    setSavedMsg('URL guardada. Probando conexión...');
    await onSyncNow();
    setSavedMsg('Configuración actualizada.');
    setTimeout(() => setSavedMsg(''), 3000);
  }

  async function handleExportJson() {
    const [storageMedia, movies, series, movieEntries, seriesEntries, watchlistEntries, wantedItems] =
      await Promise.all([
        localDb.storageMedia.toArray(),
        localDb.movies.toArray(),
        localDb.series.toArray(),
        localDb.movieEntries.toArray(),
        localDb.seriesEntries.toArray(),
        localDb.watchlistEntries.toArray(),
        localDb.wantedItems.toArray(),
      ]);

    const blob = new Blob(
      [
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            storageMedia,
            movies,
            series,
            movieEntries,
            seriesEntries,
            watchlistEntries,
            wantedItems,
          },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cinevault-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div className="bg-[#131720] border border-[#232938] rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-amber-300 flex items-center gap-2">
            <Server className="w-4 h-4" />
            Conexión API y Tailscale
          </h3>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
              isOnline
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
            }`}
          >
            {isOnline ? <CheckCircle2 className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {isOnline ? 'En línea' : 'Sin conexión (Caché local)'}
          </span>
        </div>

        <form onSubmit={handleSaveUrl} className="space-y-2">
          <label className="block text-xs text-zinc-400">
            URL del servidor API (déjalo vacío para usar el mismo origen, o indica tu IP/dominio de Tailscale, ej. <code className="text-zinc-300">http://100.x.y.z:3001</code>)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="http://100.x.y.z:3001"
              className="flex-1 px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400"
            >
              Guardar
            </button>
          </div>
          {savedMsg && <p className="text-xs text-emerald-400">{savedMsg}</p>}
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#232938] text-xs text-zinc-400">
          <div>
            <div>Última sincronización: {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString('es-ES') : 'Nunca'}</div>
            <div>Cambios pendientes de subir: <strong className="text-zinc-200">{pendingCount}</strong></div>
          </div>
          <button
            onClick={async () => {
              setSyncing(true);
              await onSyncNow();
              setSyncing(false);
            }}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0b0d12] border border-[#2a3142] text-zinc-200 hover:border-amber-500/50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            Sincronizar ahora
          </button>
        </div>
      </div>

      <div className="bg-[#131720] border border-[#232938] rounded-xl p-4 space-y-3">
        <h3 className="font-semibold text-zinc-100">Resumen de la Filmoteca (IndexedDB)</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          {[
            ['Películas (BD)', stats.movies],
            ['Series (BD)', stats.series],
            ['Copias Pelis', stats.movieEntries],
            ['Temp. Series', stats.seriesEntries],
            ['Backlog', stats.watchlist],
            ['Buscados', stats.wanted],
            ['Soportes', stats.storage],
          ].map(([label, val]) => (
            <div key={String(label)} className="bg-[#0b0d12] border border-[#232938] rounded-lg p-2.5">
              <div className="text-lg font-bold text-amber-400">{val}</div>
              <div className="text-[11px] text-zinc-400">{label}</div>
            </div>
          ))}
        </div>

        <button
          onClick={handleExportJson}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-sm font-medium"
        >
          <Download className="w-4 h-4" />
          Exportar copia de seguridad (JSON)
        </button>
      </div>

      <div className="bg-[#131720] border border-[#232938] rounded-xl p-4 space-y-3">
        <h3 className="font-semibold text-zinc-100">Preferencias de edición y visualización</h3>
        <label className="flex items-start gap-2.5 text-sm text-zinc-200 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={allowCatalogDelete}
            onChange={(e) => onToggleCatalogDelete(e.target.checked)}
            className="mt-0.5 rounded border-zinc-600 bg-[#0b0d12] text-amber-500"
          />
          <span>
            Habilitar borrado de elementos en la Base de datos
            <span className="block text-xs text-zinc-400">
              Muestra el botón de eliminar dentro del formulario de edición de películas, series y soportes (siempre con confirmación previa).
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2.5 text-sm text-zinc-200 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showDbIds}
            onChange={(e) => onToggleShowDbIds(e.target.checked)}
            className="mt-0.5 rounded border-zinc-600 bg-[#0b0d12] text-amber-500"
          />
          <span>
            Mostrar IDs de base de datos en las fichas
            <span className="block text-xs text-zinc-400">
              Muestra el identificador numérico (#id) de cada elemento en Colección, Backlog, Buscados y Base de datos.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2.5 text-sm text-zinc-200 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={enableMetadataLookup}
            onChange={(e) => onToggleMetadataLookup(e.target.checked)}
            className="mt-0.5 rounded border-zinc-600 bg-[#0b0d12] text-amber-500"
          />
          <span>
            Habilitar búsqueda automática de metadatos (IMDb / Wikidata)
            <span className="block text-xs text-zinc-400">
              Muestra un botón en el formulario de edición de películas para autocompletar datos y portada desde IMDb y Wikidata.
            </span>
          </span>
        </label>
      </div>

      <div className="bg-[#131720] border border-[#232938] rounded-xl p-4 flex items-center justify-between text-xs text-zinc-400">
        <span>CineVault — Filmoteca Familiar</span>
        <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono font-semibold">
          v{__APP_VERSION__}
        </span>
      </div>
    </div>
  );
};
