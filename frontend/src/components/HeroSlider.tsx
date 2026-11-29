"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { FillPhoto } from "@/components/Photo";
import { A11Y_EVENT, motionStopped } from "@/lib/a11y";
import type { HeroSlide, SiteVideo } from "@/lib/images";

const INTERVAL_MS = 7000;
/** If a slide's video can't play (autoplay refused, slow connection, error), move on after this long instead. */
const VIDEO_FALLBACK_MS = 10000;
/** Never stay on one video longer than this, even if it stalls. */
const VIDEO_MAX_MS = 5 * 60_000;

/**
 * Silent background video. Starts from the beginning each time its slide shows and plays to
 * the end once; the slider then moves on. With only one slide it simply loops.
 */
function HeroVideo({
  video,
  playing,
  loop,
  focus,
  onEnded,
  onFailed,
}: {
  video: SiteVideo;
  playing: boolean;
  loop: boolean;
  focus?: string;
  onEnded: () => void;
  onFailed: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (playing) {
      el.currentTime = 0;
      el.play().catch(onFailed); // autoplay can be refused (e.g. low-power mode): the poster stays
    } else el.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the slide comes and goes
  }, [playing]);
  return (
    <video
      ref={ref}
      aria-hidden="true"
      muted
      loop={loop}
      playsInline
      preload={playing ? "auto" : "metadata"}
      poster={video.poster ?? undefined}
      onEnded={playing ? onEnded : undefined}
      onError={playing ? onFailed : undefined}
      className="absolute inset-0 h-full w-full object-cover"
      style={{ objectPosition: focus ?? "80% 50%" }}
    >
      {video.webm && <source src={video.webm} type="video/webm" />}
      <source
        src={video.src}
        type="video/mp4"
        onError={playing && !video.webm ? onFailed : undefined}
      />
    </video>
  );
}

/**
 * Full-width homepage slider. Fades between slides, pauses while the visitor hovers,
 * focuses or switches tab, and never moves on its own for people who prefer reduced motion.
 * A slide with a video stays up until the video has finished playing.
 */
export function HeroSlider({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [tick, setTick] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const regionRef = useRef<HTMLElement>(null);
  const count = slides.length;
  // The video on the current slide couldn't play, so fall back to a timer.
  const [videoFailed, setVideoFailed] = useState(false);
  // The video finished while the visitor was hovering: move on when they leave.
  const [endedWhilePaused, setEndedWhilePaused] = useState(false);

  const go = useCallback(
    (next: number) => setIndex(((next % count) + count) % count),
    [count],
  );

  // Device setting "reduce motion", or "Stop animations" in the ♿ menu.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(motionStopped());
    sync();
    mq.addEventListener("change", sync);
    window.addEventListener(A11Y_EVENT, sync);
    return () => {
      mq.removeEventListener("change", sync);
      window.removeEventListener(A11Y_EVENT, sync);
    };
  }, []);

  // A new slide: its video gets a fresh chance to play.
  useEffect(() => {
    setVideoFailed(false);
    setEndedWhilePaused(false);
  }, [index]);

  const hasVideo = slides.some((sl) => sl.video);
  const playsVideo = !!slides[index]?.video && !reducedMotion && !videoFailed;

  useEffect(() => {
    if (count < 2 || paused || reducedMotion) return;
    if (endedWhilePaused) {
      setIndex((i) => (i + 1) % count);
      return;
    }
    // A playing video moves the slider on when it ends (below); the long timer is only a safety net.
    const timer = window.setTimeout(
      () => {
        if (!document.hidden) setIndex((i) => (i + 1) % count);
        else setTick((t) => t + 1); // tab hidden: check again after another interval
      },
      playsVideo
        ? VIDEO_MAX_MS
        : slides[index]?.video
          ? VIDEO_FALLBACK_MS
          : INTERVAL_MS,
    );
    return () => window.clearTimeout(timer);
  }, [
    count,
    paused,
    reducedMotion,
    index,
    slides,
    tick,
    playsVideo,
    endedWhilePaused,
  ]);

  const onVideoEnded = useCallback(() => {
    if (count < 2 || reducedMotion) return;
    if (paused) setEndedWhilePaused(true);
    else setIndex((i) => (i + 1) % count);
  }, [count, paused, reducedMotion]);
  const onVideoFailed = useCallback(() => setVideoFailed(true), []);

  if (!count) return null;

  return (
    <section
      ref={regionRef}
      aria-roledescription="carousel"
      aria-label="Highlights"
      className="relative isolate overflow-hidden bg-brand-900 text-white"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!regionRef.current?.contains(e.relatedTarget as Node))
          setPaused(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(index + 1);
        if (e.key === "ArrowLeft") go(index - 1);
      }}
    >
      <div
        className={`relative sm:min-h-[38rem] lg:min-h-[40rem] ${hasVideo ? "min-h-[calc(56.25vw+31rem)]" : "min-h-[34rem]"}`}
      >
        {slides.map((slide, i) => {
          const active = i === index;
          return (
            <div
              key={i}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              aria-hidden={!active}
              inert={!active}
              className={`absolute inset-0 transition-opacity duration-1000 ease-out ${active ? "z-10 opacity-100" : "z-0 opacity-0"}`}
            >
              {/* Phones: a video slide shows the whole video (uncropped) at the top, with the text below it.
                  Larger screens: the picture or video fills the slide behind the text. */}
              <div
                className={
                  slide.video
                    ? "absolute inset-x-0 top-0 aspect-video overflow-hidden sm:inset-0 sm:aspect-auto"
                    : "absolute inset-0"
                }
              >
                <FillPhoto
                  image={slide.image}
                  sizes="100vw"
                  priority={i === 0}
                  variant={i}
                  watermark={false}
                />
                {slide.video && !reducedMotion && (
                  <HeroVideo
                    video={slide.video}
                    playing={active}
                    loop={count < 2}
                    focus={slide.image.focus}
                    onEnded={onVideoEnded}
                    onFailed={onVideoFailed}
                  />
                )}
                {/* Phones: blend the bottom of the video into the purple text area. */}
                {slide.video && (
                  <div className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-b from-transparent to-brand-900 sm:hidden" />
                )}
              </div>
              {/* Purple tint so white text is always readable over any photo. */}
              <div
                className={`absolute inset-0 bg-gradient-to-r from-brand-950/90 via-brand-900/70 to-brand-800/20 ${slide.video ? "hidden sm:block" : ""}`}
              />
              {/* On phones the text covers the whole picture, so darken all of it (a video sits above the text instead). */}
              {!slide.video && (
                <div className="absolute inset-0 bg-brand-950/55 sm:hidden" />
              )}
              <div
                className={`relative mx-auto flex h-full max-w-6xl flex-col px-4 pb-20 sm:min-h-[38rem] sm:justify-center sm:px-6 sm:pt-14 lg:min-h-[40rem] lg:px-8 ${
                  slide.video
                    ? "pt-[calc(56.25vw+1rem)]"
                    : "min-h-[34rem] justify-center pt-14"
                }`}
              >
                {slide.eyebrow && (
                  <p className="mb-4 text-sm font-semibold uppercase tracking-widest text-accent-400">
                    {slide.eyebrow}
                  </p>
                )}
                {i === 0 ? (
                  <h1
                    className={`max-w-3xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl ${slide.video ? "text-3xl" : "text-4xl"}`}
                  >
                    {slide.heading}
                  </h1>
                ) : (
                  <h2
                    className={`max-w-3xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl ${slide.video ? "text-3xl" : "text-4xl"}`}
                  >
                    {slide.heading}
                  </h2>
                )}
                <p
                  className={`max-w-xl leading-relaxed text-brand-100 sm:mt-6 sm:text-lg ${slide.video ? "mt-4 text-base" : "mt-6 text-lg"}`}
                >
                  {slide.text}
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  {slide.buttons.map((b, bi) => (
                    <Link
                      key={b.href + b.label}
                      href={b.href}
                      className={`inline-flex min-h-11 items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold transition-colors ${
                        bi === 0
                          ? "bg-accent-500 text-brand-950 hover:bg-accent-400"
                          : "bg-white text-brand-800 hover:bg-brand-50"
                      }`}
                    >
                      {b.label}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {count > 1 && (
        <div className="absolute inset-x-0 bottom-6 z-20">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2">
              {slides.map((s, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => go(i)}
                  aria-label={`Show slide ${i + 1}: ${s.heading}`}
                  aria-current={i === index}
                  className="flex h-11 items-center px-1"
                >
                  <span
                    className={`block h-2 rounded-full transition-all ${i === index ? "w-8 bg-accent-500" : "w-2 bg-white/60 hover:bg-white"}`}
                  />
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => go(index - 1)}
                aria-label="Previous slide"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/40 bg-brand-950/30 hover:bg-brand-950/60"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M15 6l-6 6 6 6" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => go(index + 1)}
                aria-label="Next slide"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/40 bg-brand-950/30 hover:bg-brand-950/60"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
