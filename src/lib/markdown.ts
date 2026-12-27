/**
 * Safe, dependency-free Markdown parser for tour descriptions, blog posts, destination pages,
 * landing pages, and services. Strict URL allowlist prevents XSS (blocks javascript:, data:, etc.).
 */

export type InlineNode =
  | { type: "text"; text: string }
  | { type: "strong"; children: InlineNode[] }
  | { type: "em"; children: InlineNode[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; internal: boolean; children: InlineNode[] }
  | { type: "image"; src: string; alt: string };

export type BlockNode =
  | { type: "heading"; level: 2 | 3 | 4; children: InlineNode[] }
  | { type: "paragraph"; children: InlineNode[] }
  | { type: "list"; ordered: boolean; items: InlineNode[][] }
  | { type: "blockquote"; children: InlineNode[] }
  | { type: "image"; src: string; alt: string };

/** Allow relative paths, hash anchors, http(s), mailto, and tel only. Reject protocol-relative `//`. */
export function sanitizeUrl(raw: string): { href: string; internal: boolean } | null {
  const url = raw.trim();
  if (!url) return null;
  if (url.startsWith("/") && !url.startsWith("//")) return { href: url, internal: true };
  if (url.startsWith("#")) return { href: url, internal: true };
  if (/^https?:\/\/\S+$/i.test(url)) return { href: url, internal: false };
  if (/^(mailto|tel):[^\s]+$/i.test(url)) return { href: url, internal: false };
  return null;
}

/** Allow local `/...` image paths and `https://` image URLs only. */
export function sanitizeImageUrl(raw: string): string | null {
  const url = raw.trim();
  if (!url) return null;
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  if (/^https:\/\/\S+$/i.test(url)) return url;
  return null;
}

const URL_PART = String.raw`(?:[^()\s]+|\([^()\s]*\))+`;
const INLINE_RE = new RegExp(
  String.raw`!\[([^\]]*)\]\((${URL_PART})\)|\[([^\]]+)\]\((${URL_PART})\)|\*\*([^*]+)\*\*|(?<!\*)\*([^*]+)\*(?!\*)|` + "`([^`]+)`",
  "g",
);

export function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) nodes.push({ type: "text", text: text.slice(last, idx) });
    if (m[1] !== undefined && m[2] !== undefined) {
      const src = sanitizeImageUrl(m[2]);
      if (src) nodes.push({ type: "image", src, alt: m[1].trim() });
      else nodes.push({ type: "text", text: m[1] || "" });
    } else if (m[3] !== undefined && m[4] !== undefined) {
      const safe = sanitizeUrl(m[4]);
      if (safe) {
        nodes.push({ type: "link", href: safe.href, internal: safe.internal, children: parseInline(m[3]) });
      } else {
        nodes.push({ type: "text", text: m[3] });
      }
    } else if (m[5] !== undefined) {
      nodes.push({ type: "strong", children: parseInline(m[5]) });
    } else if (m[6] !== undefined) {
      nodes.push({ type: "em", children: parseInline(m[6]) });
    } else if (m[7] !== undefined) {
      nodes.push({ type: "code", text: m[7] });
    }
    last = idx + m[0].length;
  }
  if (last < text.length) nodes.push({ type: "text", text: text.slice(last) });
  return nodes;
}

export function parseMarkdown(source: string | null | undefined): BlockNode[] {
  if (!source) return [];
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed) {
      i++;
      continue;
    }

    // Standalone image line: ![alt](src)
    const imgOnly = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (imgOnly) {
      const src = sanitizeImageUrl(imgOnly[2]);
      if (src) blocks.push({ type: "image", src, alt: imgOnly[1].trim() });
      i++;
      continue;
    }

    // Heading (# -> h2 so page keeps single H1; ## -> h2, ### -> h3, ####+ -> h4)
    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const hashes = heading[1].length;
      const level: 2 | 3 | 4 = hashes <= 2 ? 2 : hashes === 3 ? 3 : 4;
      blocks.push({ type: "heading", level, children: parseInline(heading[2].trim()) });
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "blockquote", children: parseInline(qLines.join(" ").trim()) });
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: InlineNode[][] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(parseInline(lines[i].trim().replace(/^[-*]\s+/, "")));
        i++;
      }
      blocks.push({ type: "list", ordered: false, items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: InlineNode[][] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(parseInline(lines[i].trim().replace(/^\d+\.\s+/, "")));
        i++;
      }
      blocks.push({ type: "list", ordered: true, items });
      continue;
    }

    // Paragraph (coalesce consecutive plain lines)
    const pLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^#{1,6}\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith(">") &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^!\[([^\]]*)\]\(([^)\s]+)\)$/.test(lines[i].trim())
    ) {
      pLines.push(lines[i].trim());
      i++;
    }
    if (pLines.length) {
      blocks.push({ type: "paragraph", children: parseInline(pLines.join(" ")) });
    }
  }

  return blocks;
}

/** Strip HTML tags and Markdown syntax for plain-text meta descriptions and JSON-LD. */
export function stripMarkdown(source: string | null | undefined): string {
  if (!source) return "";
  return source
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
