# Images and video

| Asset | Source |
|---|---|
| `public/video/hero-dolphins.mp4` | WiseAfrica's own footage (WhatsApp video, 27 Nov 2026), re-encoded without audio |
| `public/video/hero-*.mp4` (other clips) | AI-generated with Grok (GenerateVideo), Dec 2026 |
| `public/images/tours/*.webp` | AI-generated with Grok (GenerateImage), one per tour/safari, named by package slug |
| `public/images/categories/*.webp` | AI-generated with Grok, one per Zanzibar tour category |
| `public/images/site/*.webp` | AI-generated with Grok (page headers) |
| `public/brand/logo-mark.png`, icons | Flat redraw (Grok) of the logo on facebook.com/wiseafricatravel, background removed |

The generated images are **illustrations**, not photos of WiseAfrica's own tours. Replace them with real
photos as they become available:

- Tours and safaris: Admin → Tours & Packages → open a package → Images → upload, then "Set primary".
  Uploaded images take priority over nothing else; delete the generated one if you no longer want it.
- Category tiles: Admin → Categories → image URL.
- Hero video: add an `.mp4` (H.264, no audio, ≤ 10 MB) to `public/video/` and list it in `HERO_CLIPS`
  in `src/app/(site)/page.tsx`.

The original logo artwork (3D mock-up) is the Facebook profile picture; ask the designer for the source
vector (SVG/AI) and replace `public/brand/logo-mark.png` with an export of it.
