import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, X } from 'lucide-react';
import { normalizeGenres } from '@movies-db/shared';
import { localDb } from '../db/localDb';

function normSearch(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

interface GenreTagInputProps {
  value: string[] | string | null | undefined;
  onChange: (next: string[]) => void;
  placeholder?: string;
}

export const GenreTagInput: React.FC<GenreTagInputProps> = ({
  value,
  onChange,
  placeholder = 'Añadir género...',
}) => {
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const selectedGenres = useMemo(() => {
    if (Array.isArray(value)) return value.filter((g) => Boolean(g?.trim()));
    if (typeof value === 'string') {
      return value
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean);
    }
    return [];
  }, [value]);

  const selectedKeys = useMemo(
    () => new Set(selectedGenres.map((g) => normSearch(g))),
    [selectedGenres],
  );

  const existingGenres = useLiveQuery(async () => {
    const [movies, series] = await Promise.all([
      localDb.movies.toArray(),
      localDb.series.toArray(),
    ]);
    const counts = new Map<string, number>();
    for (const m of movies) {
      for (const g of m.genres ?? []) {
        const clean = g?.trim();
        if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
    }
    for (const s of series) {
      for (const g of s.genres ?? []) {
        const clean = g?.trim();
        if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
  }, [], []);

  const suggestions = useMemo(() => {
    const q = normSearch(draft);
    const available = existingGenres.filter(([name]) => !selectedKeys.has(normSearch(name)));
    if (!q) return available.slice(0, 8);

    const starts: Array<[string, number]> = [];
    const contains: Array<[string, number]> = [];
    for (const entry of available) {
      const k = normSearch(entry[0]);
      if (k.startsWith(q)) starts.push(entry);
      else if (k.includes(q)) contains.push(entry);
    }
    return [...starts, ...contains].slice(0, 8);
  }, [draft, existingGenres, selectedKeys]);

  function addRaw(raw: string) {
    const parts = raw
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const next = normalizeGenres([...selectedGenres, ...parts]);
    onChange(next);
    setDraft('');
    setActiveIdx(0);
  }

  function removeAt(idx: number) {
    const next = selectedGenres.filter((_, i) => i !== idx);
    onChange(next);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (open && suggestions.length > 0 && draft.trim() && suggestions[activeIdx]) {
        addRaw(suggestions[activeIdx][0]);
      } else if (draft.trim()) {
        addRaw(draft);
      }
      return;
    }
    if (e.key === ',') {
      e.preventDefault();
      if (draft.trim()) addRaw(draft);
      return;
    }
    if (e.key === 'Backspace' && !draft && selectedGenres.length > 0) {
      removeAt(selectedGenres.length - 1);
      return;
    }
    if (e.key === 'ArrowDown' && suggestions.length > 0) {
      e.preventDefault();
      setOpen(true);
      setActiveIdx((i) => (i + 1) % suggestions.length);
      return;
    }
    if (e.key === 'ArrowUp' && suggestions.length > 0) {
      e.preventDefault();
      setOpen(true);
      setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
      return;
    }
    if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData('text');
    if (text.includes(',')) {
      e.preventDefault();
      addRaw(text);
    }
  }

  const showDropdown = open && (draft.trim().length > 0 || suggestions.length > 0);
  const canAddCustom =
    draft.trim().length > 0 &&
    !suggestions.some(([name]) => normSearch(name) === normSearch(draft)) &&
    !selectedKeys.has(normSearch(draft));

  return (
    <div className="space-y-2">
      {selectedGenres.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedGenres.map((genre, idx) => (
            <span
              key={`${genre}-${idx}`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-200 border border-amber-500/35 text-xs font-medium"
            >
              <span>{genre}</span>
              <button
                type="button"
                onClick={() => removeAt(idx)}
                className="text-amber-300/80 hover:text-amber-100 rounded-full"
                aria-label={`Quitar ${genre}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative">
        <div className="flex gap-1.5">
          <input
            type="text"
            value={draft}
            placeholder={placeholder}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onChange={(e) => {
              setDraft(e.target.value);
              setOpen(true);
              setActiveIdx(0);
            }}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            className="flex-1 min-w-0 px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg focus:outline-none focus:border-amber-500/60"
          />
          {draft.trim() && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                addRaw(draft);
              }}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/35 text-xs font-medium hover:bg-amber-500/25 shrink-0"
              title="Añadir género"
            >
              <Plus className="w-3.5 h-3.5" />
              Añadir
            </button>
          )}
        </div>

        {showDropdown && (suggestions.length > 0 || canAddCustom) && (
          <div className="absolute left-0 right-0 top-full mt-1 z-20 bg-[#0f131c] border border-[#2b3347] rounded-lg shadow-xl overflow-hidden max-h-52 overflow-y-auto">
            {suggestions.map(([name, count], idx) => (
              <button
                key={name}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  addRaw(name);
                }}
                onMouseEnter={() => setActiveIdx(idx)}
                className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs transition ${
                  idx === activeIdx
                    ? 'bg-amber-500/20 text-amber-200'
                    : 'text-zinc-200 hover:bg-[#192030]'
                }`}
              >
                <span>{name}</span>
                <span className="text-[11px] text-zinc-500">{count}</span>
              </button>
            ))}
            {canAddCustom && (
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  addRaw(draft);
                }}
                className="w-full flex items-center gap-1.5 px-3 py-2 text-left text-xs text-sky-300 border-t border-[#232938] hover:bg-[#192030]"
              >
                <Plus className="w-3.5 h-3.5" />
                Añadir «{normalizeGenres([draft])[0] ?? draft.trim()}»
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
