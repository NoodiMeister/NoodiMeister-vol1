/**
 * Montaaži tööfaili / partituuri read-only eelvaade.
 * Kasutab sama SVG-renderit mis kujundaja import (capture → fallback).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { createComposerSvgBlocksFromProjectJson } from '../utils/composerSvgBlocks';

function countNotesInSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return 0;
  if (Array.isArray(snapshot.notes)) return snapshot.notes.length;
  if (Array.isArray(snapshot.staves)) {
    return snapshot.staves.reduce((sum, staff) => {
      const n = Array.isArray(staff?.notes) ? staff.notes.length : 0;
      return sum + n;
    }, 0);
  }
  return 0;
}

function snapshotToRaw(snapshot) {
  if (typeof snapshot === 'string') return snapshot;
  try {
    return JSON.stringify(snapshot);
  } catch {
    return '';
  }
}

/**
 * @param {object} props
 * @param {object|null} props.snapshot — rikas .nm JSON
 * @param {string} [props.displayName]
 * @param {string} [props.sourceLabel]
 * @param {React.ReactNode} [props.playhead]
 * @param {(k: string, fb: string) => string} props.tr
 */
export default function MontageScorePreview({
  snapshot = null,
  displayName = '',
  sourceLabel = '',
  playhead = null,
  tr = (k, fb) => fb,
}) {
  const [blocks, setBlocks] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const noteCount = useMemo(() => countNotesInSnapshot(snapshot), [snapshot]);
  const mode = snapshot?.notationMode || snapshot?.sourceNotationMode || '—';
  const rawKey = useMemo(() => {
    if (!snapshot) return '';
    // Stable-enough key for re-render when import changes
    return `${displayName}|${noteCount}|${mode}|${snapshot?.updatedAt || snapshot?.songTitle || ''}|${Array.isArray(snapshot?.staves) ? snapshot.staves.length : 0}`;
  }, [snapshot, displayName, noteCount, mode]);

  useEffect(() => {
    if (!snapshot) {
      setBlocks([]);
      setBusy('');
      setError('');
      return undefined;
    }
    let cancelled = false;
    const raw = snapshotToRaw(snapshot);
    if (!raw) {
      setError(tr('studio.scoreRenderInvalid', 'Tööfaili snapshot ei ole loetav.'));
      return undefined;
    }

    setBusy(tr('studio.scoreRendering', 'Joonistan noodigraafikat…'));
    setError('');
    setBlocks([]);

    createComposerSvgBlocksFromProjectJson(raw, displayName || 'score', {
      onProgress: (_step, detail) => {
        if (!cancelled && detail) setBusy(String(detail));
      },
    })
      .then((result) => {
        if (cancelled) return;
        setBlocks(Array.isArray(result?.blocks) ? result.blocks : []);
        setBusy('');
        if (!result?.blocks?.length) {
          setError(tr('studio.scoreRenderEmpty', 'Noodigraafika lehti ei saadud.'));
        }
      })
      .catch((e) => {
        if (cancelled) return;
        setBusy('');
        setError(e?.message || tr('studio.scoreRenderFail', 'Noodigraafika eelvaade ebaõnnestus.'));
      });

    return () => { cancelled = true; };
  }, [rawKey, snapshot, displayName, tr]);

  return (
    <div className="h-full flex flex-col min-h-0 relative">
      <div className="shrink-0 px-3 py-2 border-b border-zinc-200 bg-white/90 space-y-0.5">
        <p className="text-sm font-semibold text-zinc-800 truncate">
          {displayName || tr('studio.scoreLoaded', 'Partituur laetud')}
        </p>
        {sourceLabel ? <p className="text-xs text-zinc-600 truncate">{sourceLabel}</p> : null}
        <p className="text-[11px] text-zinc-500 font-mono">
          notes: {noteCount || '—'}
          {' · '}
          mode: {mode}
          {blocks.length > 1 ? ` · ${blocks.length} lk` : ''}
        </p>
        {busy ? (
          <p className="text-[11px] text-teal-800 animate-pulse">{busy}</p>
        ) : null}
        {error ? (
          <p className="text-[11px] text-red-700">{error}</p>
        ) : null}
      </div>

      <div className="flex-1 min-h-0 overflow-auto bg-zinc-100/80 p-3 relative">
        {blocks.length > 0 ? (
          <div className="space-y-3">
            {blocks.map((block, i) => (
              <div
                key={`${block.name || 'page'}-${i}`}
                className="mx-auto bg-white shadow-sm border border-zinc-200 rounded-md overflow-hidden"
                style={{
                  width: '100%',
                  maxWidth: Math.min(720, Number(block.width) || 560),
                }}
              >
                <div
                  className="w-full [&_svg]:w-full [&_svg]:h-auto [&_svg]:max-w-full"
                  // SVG tuleb meie enda noodigraafika rendererist (capture/fallback)
                  dangerouslySetInnerHTML={{ __html: block.svgMarkup || '' }}
                />
              </div>
            ))}
          </div>
        ) : !busy && !error ? (
          <div className="h-full flex items-center justify-center text-sm text-zinc-500 p-6 text-center">
            {tr('studio.scoreWaitingRender', 'Ootan noodigraafika eelvaadet…')}
          </div>
        ) : busy ? (
          <div className="h-full flex items-center justify-center text-sm text-teal-800 p-6 text-center animate-pulse">
            {busy}
          </div>
        ) : null}
        {playhead}
      </div>
    </div>
  );
}
