"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Play } from "lucide-react";
import { filmVariantForZone } from "@/lib/home-film";
import { GUIDE_FILMS, eventVariant, filmCurrent, guideFilmFile, guideFilmPoster, pageFilm, type GuideFilmCode, type GuideFilmSurface, type GuideFilmVariant } from "@/lib/guide-film";

/**
 * A film below a page's first screen (lib/guide-film.ts says why and where).
 *
 * Loading: the still only, lazily, until the reader taps play, or until the
 * frame is half on screen on a computer (1024px and wider) when the device
 * allows motion and data. Then the small file under 700px wide, the full one
 * above. A reader who asked for less motion keeps the still: the short loops
 * show no play button at all; the walkthrough, a film with controls, plays
 * only when she taps it.
 *
 * One film per page: this renders nothing unless pageFilm() names this film
 * for the page it is on.
 */
export default function GuideFilm({
  film,
  surface,
  variant: fixed,
  className = "",
}: {
  film: GuideFilmCode;
  surface: GuideFilmSurface;
  /** The country's film; left out, the visitor's time zone decides (as on the home page). */
  variant?: GuideFilmVariant;
  className?: string;
}) {
  const pathname = usePathname();
  const meta = GUIDE_FILMS[film];
  const [variant, setVariant] = useState<GuideFilmVariant>(fixed ?? "au");
  // A film whose words have run out of date (GUIDE_FILMS until) is hidden in the browser too,
  // after hydration, so a page built before the date never shows it after.
  const [current, setCurrent] = useState(true);
  const [src, setSrc] = useState<string | null>(null);
  const [calm, setCalm] = useState(false);
  const frame = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const counted = useRef({ play: false, complete: false });
  const show = pageFilm(pathname) === film && current;

  useEffect(() => {
    if (!filmCurrent(film)) setCurrent(false);
  }, [film]);

  useEffect(() => {
    if (!show) return;
    let chosen: GuideFilmVariant | undefined = fixed;
    if (!chosen) {
      let zone = "";
      try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ""; } catch { /* the default */ }
      chosen = filmVariantForZone(zone);
      setVariant(chosen);
    }
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const saving = Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
    setCalm(reduced);
    const el = frame.current;
    if (reduced || saving || !el || typeof IntersectionObserver === "undefined" || window.innerWidth < 1024) return;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSrc((current) => current ?? guideFilmFile(film, chosen!, false));
          void video.current?.play().catch(() => {});
        } else {
          video.current?.pause();
        }
      },
      { threshold: 0.5 },
    );
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [show, film, fixed]);

  // A source that arrives starts by itself (muted, so the browser allows it).
  useEffect(() => {
    if (src) void video.current?.play().catch(() => {});
  }, [src]);

  if (!show) return null;

  const event = (name: "film_play" | "film_complete") => {
    const key = name === "film_play" ? "play" : "complete";
    if (counted.current[key]) return;
    counted.current[key] = true;
    import("@/lib/analytics/track-event")
      .then(({ trackEvent }) => trackEvent(name, { variant: eventVariant(variant), film, surface }))
      .catch(() => {});
  };

  const start = () => setSrc(guideFilmFile(film, variant, window.innerWidth < 700));
  const stillOnly = calm && meta.loop;

  return (
    <figure ref={frame} className={`mx-auto w-full max-w-sm ${className}`} data-testid={`guide-film-${film}`} data-film={film}>
      <div className="relative overflow-hidden rounded-3xl border border-clay-100 bg-cream-100 shadow-soft" style={{ aspectRatio: "1080 / 1350" }}>
        {src ? (
          <video
            ref={video}
            className="block h-full w-full"
            src={src}
            poster={guideFilmPoster(film, variant)}
            muted
            playsInline
            preload="none"
            controls={!meta.loop}
            aria-label={meta.description}
            onPlay={() => event("film_play")}
            onEnded={() => {
              event("film_complete");
              // The loops come round again by themselves; the walkthrough stops on its end card.
              if (meta.loop && video.current) {
                video.current.currentTime = 0;
                void video.current.play().catch(() => {});
              }
            }}
          />
        ) : (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a plain lazy still: nothing else loads before play */}
            <img src={guideFilmPoster(film, variant)} alt={meta.description} loading="lazy" decoding="async" width={1080} height={1350} className="block h-full w-full object-cover" />
            {!stillOnly && (
              <button
                type="button"
                onClick={start}
                className="absolute inset-0 flex items-center justify-center bg-ink-900/0 transition-colors hover:bg-ink-900/5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-clay-300"
                aria-label={`Play the film (${meta.seconds} seconds, no sound)`}
                data-testid="guide-film-play"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-clay-700 text-paper shadow-[0_18px_40px_-16px_rgba(84,55,37,0.7)]">
                  <Play className="ml-1 h-7 w-7" fill="currentColor" aria-hidden="true" />
                </span>
              </button>
            )}
          </>
        )}
      </div>
      <figcaption className="mt-2 text-center text-xs text-ink-500">{meta.caption}</figcaption>
    </figure>
  );
}
