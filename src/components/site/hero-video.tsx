"use client";

import { useEffect, useRef, useState } from "react";

export type HeroClip = { src: string; poster: string; label: string };

/**
 * Background video for the home hero. Plays the clips one after another with a crossfade.
 * Muted + playsInline so mobile browsers autoplay. With prefers-reduced-motion the first
 * poster is shown and nothing plays.
 */
export function HeroVideo({ clips }: { clips: HeroClip[] }) {
  const [active, setActive] = useState(0);
  const [reduced, setReduced] = useState(false);
  const refs = useRef<(HTMLVideoElement | null)[]>([]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (reduced) {
      refs.current.forEach((v) => v?.pause());
      return;
    }
    refs.current.forEach((v, i) => {
      if (!v) return;
      if (i === active) {
        v.currentTime = 0;
        v.play().catch(() => {});
      } else {
        v.pause();
      }
    });
  }, [active, reduced]);

  if (!clips.length) return null;
  const next = () => setActive((i) => (i + 1) % clips.length);

  return (
    <div className="absolute inset-0 -z-10" aria-hidden="true">
      {clips.map((c, i) => (
        <video
          key={c.src}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${i === active ? "opacity-100" : "opacity-0"}`}
          src={reduced ? undefined : c.src}
          poster={c.poster}
          muted
          playsInline
          preload={i === 0 ? "auto" : "metadata"}
          loop={clips.length === 1}
          onEnded={next}
        />
      ))}
    </div>
  );
}
