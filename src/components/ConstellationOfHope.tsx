import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import {
  KINDNESS_CATEGORIES,
  KINDNESS_NOTES,
  KindnessNote,
  KindnessTheme,
} from '../data/content';
import {
  ConstellationHopeController,
  createConstellationHopeScene,
} from '../three/constellationHopeScene';
import { ViewportThreeCanvas } from './ViewportThreeCanvas';

export function ConstellationOfHope() {
  const [activeTheme, setActiveTheme] = useState<'all' | KindnessTheme>('all');
  const [selectedId, setSelectedId] = useState<string>(KINDNESS_NOTES[0].id);
  const [hoveredStarId, setHoveredStarId] = useState<string | null>(null);
  const controllerRef = useRef<ConstellationHopeController | null>(null);

  const visibleNotes = useMemo<KindnessNote[]>(() => {
    if (activeTheme === 'all') return KINDNESS_NOTES;
    return KINDNESS_NOTES.filter((n) => n.theme === activeTheme);
  }, [activeTheme]);

  const selectedNote = useMemo<KindnessNote>(() => {
    return (
      visibleNotes.find((n) => n.id === selectedId) ??
      visibleNotes[0] ??
      KINDNESS_NOTES[0]
    );
  }, [visibleNotes, selectedId]);

  useEffect(() => {
    if (!visibleNotes.some((n) => n.id === selectedId) && visibleNotes[0]) {
      setSelectedId(visibleNotes[0].id);
    }
  }, [visibleNotes, selectedId]);

  useEffect(() => {
    controllerRef.current?.setFilterState(KINDNESS_NOTES, activeTheme, selectedNote.id);
  }, [activeTheme, selectedNote.id]);

  const handleControllerReady = useCallback(
    (ctrl: ConstellationHopeController | null) => {
      controllerRef.current = ctrl;
      if (ctrl) {
        ctrl.setFilterState(KINDNESS_NOTES, activeTheme, selectedNote.id);
      }
    },
    [activeTheme, selectedNote.id]
  );

  const handlePointerMove = useCallback(
    (nx: number, ny: number, ctrl: ConstellationHopeController) => {
      setHoveredStarId(ctrl.hoverStar(nx, ny));
    },
    []
  );

  const handleClick = useCallback((nx: number, ny: number, ctrl: ConstellationHopeController) => {
    const pickedId = ctrl.pickStar(nx, ny);
    if (pickedId) {
      setSelectedId(pickedId);
      window.dispatchEvent(
        new CustomEvent('unheard:live-pulse', {
          detail: { x: nx, y: ny, strength: 0.72 },
        })
      );
    }
  }, []);

  return (
    <section
      id="constellation-of-hope"
      aria-labelledby="constellation-heading"
      className="bg-sanctuary-gradient relative overflow-hidden border-t border-[#E9D5FF]/12 py-18 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-[#FFC66D] uppercase">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Constellation of Hope
            </div>
            <h2
              id="constellation-heading"
              className="mt-3 font-serif text-3xl leading-[1.12] font-normal text-[#FFF8FC] sm:text-4xl lg:text-[2.75rem]"
            >
              Each star holds a quiet note of encouragement.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#E9D5FF] sm:text-base">
              Switch constellations by category, select any glowing star in 3D space or from the
              star guide below, and read curated sample messages created for heavy evenings.
            </p>
          </div>

          <button
            type="button"
            onClick={() => controllerRef.current?.randomizeLayout()}
            className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-2 self-start rounded-xl border border-[#E9D5FF]/20 bg-[#130B26]/85 px-4 py-2 text-xs font-semibold text-[#E9D5FF] transition-colors hover:border-[#FFC66D]/60 hover:text-[#FFF8FC]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Rearrange Stars
          </button>
        </div>

        {/* Category Filters matching the 5 Kindness themes */}
        <div
          role="group"
          aria-label="Filter constellation by message category"
          className="mt-7 flex flex-wrap gap-2"
        >
          <button
            type="button"
            onClick={() => setActiveTheme('all')}
            aria-pressed={activeTheme === 'all'}
            className={`min-h-[40px] cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
              activeTheme === 'all'
                ? 'border-[#FFC66D]/75 bg-[#241044] text-[#FFC66D] shadow-[0_0_20px_rgba(255,198,109,0.22)]'
                : 'border-[#E9D5FF]/15 bg-[#130B26]/85 text-[#E9D5FF] hover:border-[#E9D5FF]/35 hover:text-[#FFF8FC]'
            }`}
          >
            All Constellations ({KINDNESS_NOTES.length})
          </button>
          {KINDNESS_CATEGORIES.map((cat) => {
            const active = activeTheme === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveTheme(cat.id)}
                aria-pressed={active}
                className={`min-h-[40px] cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                  active
                    ? 'border-[#F044A7]/75 bg-[#241044] text-[#FFF8FC] shadow-[0_0_20px_rgba(240,68,167,0.25)]'
                    : 'border-[#E9D5FF]/15 bg-[#130B26]/85 text-[#E9D5FF] hover:border-[#E9D5FF]/35 hover:text-[#FFF8FC]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* Interactive 3D Starfield */}
          <div className="relative lg:col-span-7">
            <div className="relative h-[300px] overflow-hidden rounded-3xl border border-[#E9D5FF]/16 bg-[#130B26]/90 shadow-[0_24px_70px_rgba(19,11,38,0.65)] sm:h-[360px]">
              <ViewportThreeCanvas
                createScene={({ isSoftwareGl, isMobile }) =>
                  createConstellationHopeScene(KINDNESS_NOTES, { isSoftwareGl, isMobile })
                }
                interactive
                onControllerReady={handleControllerReady}
                onPointerMoveCanvas={handlePointerMove}
                onClickCanvas={handleClick}
                ariaLabel="Interactive 3D Constellation of Hope stars"
                className={`h-full w-full ${hoveredStarId ? 'cursor-pointer' : 'cursor-grab'}`}
              />
              <div className="pointer-events-none absolute right-4 bottom-3 left-4 flex items-center justify-between text-[11px] text-[#E9D5FF]/85">
                <span className="rounded-lg border border-[#E9D5FF]/15 bg-[#130B26]/80 px-2.5 py-1 backdrop-blur-sm">
                  Click any star to read its note
                </span>
                <span className="hidden rounded-lg border border-[#FFC66D]/25 bg-[#130B26]/80 px-2.5 py-1 text-[#FFC66D] sm:inline-block">
                  {visibleNotes.length} stars connected
                </span>
              </div>
            </div>
          </div>

          {/* Selected Star Note Reader + Accessible Star Guide */}
          <div className="flex flex-col justify-between rounded-3xl border border-[#E9D5FF]/16 bg-[#241044]/85 p-6 shadow-[0_24px_70px_rgba(19,11,38,0.6)] backdrop-blur-md lg:col-span-5 sm:p-7">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold tracking-[0.16em] text-[#FFC66D] uppercase">
                  {selectedNote.themeLabel}
                </span>
                <span className="rounded-lg border border-[#E9D5FF]/18 bg-[#130B26]/80 px-2.5 py-0.5 text-[11px] text-[#E9D5FF]">
                  {selectedNote.attribution}
                </span>
              </div>

              <blockquote className="mt-5 font-serif text-xl leading-relaxed text-[#FFF8FC] sm:text-2xl">
                “{selectedNote.message}”
              </blockquote>

              <p className="mt-4 text-xs leading-relaxed text-[#E9D5FF]/80">
                Curated sample messages — written with care to remind visitors they do not have to
                carry heavy evenings alone.
              </p>
            </div>

            {/* Keyboard & No-3D accessible star selector */}
            <div className="mt-6 border-t border-[#E9D5FF]/12 pt-4">
              <p className="text-[11px] font-semibold tracking-wider text-[#E9D5FF]/85 uppercase">
                Select star directly
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {visibleNotes.map((note, idx) => {
                  const isSel = note.id === selectedNote.id;
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => setSelectedId(note.id)}
                      aria-pressed={isSel}
                      aria-label={`Select star ${idx + 1}: ${note.themeLabel}`}
                      className={`inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border px-2.5 text-xs font-semibold transition-all ${
                        isSel
                          ? 'bg-aurora-cta border-transparent text-[#130B26] shadow-[0_0_16px_rgba(255,198,109,0.45)]'
                          : 'border-[#E9D5FF]/18 bg-[#130B26]/80 text-[#E9D5FF] hover:border-[#FFC66D]/55 hover:text-[#FFF8FC]'
                      }`}
                    >
                      ★ {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
