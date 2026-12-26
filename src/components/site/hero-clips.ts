import type { HeroClip } from "@/components/site/hero-video";

// Dolphins: WiseAfrica's own footage (Mnemba); others generated (docs/IMAGES.md).
const DHOW: HeroClip = { src: "/video/hero-dhow.mp4", poster: "/video/hero-dhow-poster.jpg", label: "Dhow off Stone Town" };
const DOLPHINS: HeroClip = { src: "/video/hero-dolphins.mp4", poster: "/video/hero-dolphins-poster.jpg", label: "Dolphins off Mnemba" };
const NUNGWI: HeroClip = { src: "/video/hero-nungwi.mp4", poster: "/video/hero-nungwi-poster.jpg", label: "Nungwi beach" };
const STONE_TOWN: HeroClip = { src: "/video/hero-stone-town.mp4", poster: "/video/hero-stone-town-poster.jpg", label: "Stone Town" };
const SAFARI: HeroClip = { src: "/video/hero-safari.mp4", poster: "/video/hero-safari-poster.jpg", label: "Lion and the wildebeest migration" };
const SERENGETI: HeroClip = { src: "/video/hero-serengeti.mp4", poster: "/video/hero-serengeti-poster.jpg", label: "Elephants in the Serengeti" };

/** Home page: island and safari clips mixed. */
export const HOME_CLIPS: HeroClip[] = [DHOW, DOLPHINS, NUNGWI, SERENGETI, STONE_TOWN];
/** Zanzibar Tours page: island clips only. */
export const ZANZIBAR_CLIPS: HeroClip[] = [DHOW, DOLPHINS, NUNGWI, STONE_TOWN];
/** Safaris page: Tanzania safari clips only. Add more safari footage here as it arrives. */
export const SAFARI_CLIPS: HeroClip[] = [SAFARI];
