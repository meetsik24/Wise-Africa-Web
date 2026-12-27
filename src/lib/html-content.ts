/**
 * Shared HTML <-> Markdown content utilities (pure: safe in client components, server components, and unit tests).
 */
import { parseMarkdown, type InlineNode } from "./markdown";

const HTML_TAG_RE =
  /^\s*<(?:!doctype|p|div|section|article|header|footer|h[1-6]|ul|ol|li|table|thead|tbody|tr|th|td|blockquote|figure|img|a|strong|em|span|hr|br|details|pre)\b/i;

const ANY_BLOCK_HTML_RE =
  /<(?:p|div|section|article|h[1-6]|ul|ol|table|blockquote|figure|details|hr)\b[^>]*>/i;

/** Detect whether content is already HTML (vs legacy plain text / Markdown). */
export function isHtmlContent(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return HTML_TAG_RE.test(trimmed) || ANY_BLOCK_HTML_RE.test(trimmed);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inlineToHtml(nodes: InlineNode[]): string {
  return nodes
    .map((n) => {
      switch (n.type) {
        case "text":
          return escapeHtml(n.text);
        case "strong":
          return `<strong>${inlineToHtml(n.children)}</strong>`;
        case "em":
          return `<em>${inlineToHtml(n.children)}</em>`;
        case "code":
          return `<code>${escapeHtml(n.text)}</code>`;
        case "link": {
          const attrs = n.internal ? "" : ` target="_blank" rel="noopener noreferrer"`;
          return `<a href="${escapeHtml(n.href)}"${attrs}>${inlineToHtml(n.children)}</a>`;
        }
        case "image":
          return `<img src="${escapeHtml(n.src)}" alt="${escapeHtml(n.alt)}" />`;
      }
    })
    .join("");
}

/** Convert legacy Markdown / plain text into clean semantic HTML for the Visual WYSIWYG editor. */
export function markdownToHtml(source: string | null | undefined): string {
  const blocks = parseMarkdown(source);
  if (!blocks.length) return "";
  return blocks
    .map((b) => {
      switch (b.type) {
        case "heading":
          return `<h${b.level}>${inlineToHtml(b.children)}</h${b.level}>`;
        case "paragraph":
          return `<p>${inlineToHtml(b.children)}</p>`;
        case "list": {
          const tag = b.ordered ? "ol" : "ul";
          const items = b.items.map((it) => `<li>${inlineToHtml(it)}</li>`).join("");
          return `<${tag}>${items}</${tag}>`;
        }
        case "blockquote":
          return `<blockquote><p>${inlineToHtml(b.children)}</p></blockquote>`;
        case "image":
          return `<img src="${escapeHtml(b.src)}" alt="${escapeHtml(b.alt)}" />`;
      }
    })
    .join("\n");
}

/** Return HTML directly if already HTML, otherwise convert Markdown/plain text to HTML. */
export function ensureHtml(source: string | null | undefined): string {
  if (!source?.trim()) return "";
  return isHtmlContent(source) ? source : markdownToHtml(source);
}

const BLOCK = "p|div|section|article|h[1-6]|ul|ol|li|table|thead|tbody|tr|th|td|blockquote|figure|details|pre";
const CONTAINER = "ul|ol|table|thead|tbody|tr|blockquote|figure";
/** Closing block tags and opening containers: the only places where a line break does not add a visible space. */
const BREAK_AFTER_RE = new RegExp(`(</(?:${BLOCK})>|<(?:${CONTAINER})\\b[^>]*>|<hr\\b[^>]*>)\\s*(?=<)`, "gi");

/** Pretty-break block tags so HTML Code mode is clean and readable. */
export function formatHtmlForEditing(html: string): string {
  if (!html) return "";
  return html
    .replace(BREAK_AFTER_RE, "$1\n")
    .replace(/<(li|td|th|tr)\b/g, "  <$1")
    .trim();
}

/**
 * Update the alt text of one image inside HTML or Markdown content.
 * Only images whose current alt passes `isOld` change, so alt text written specially for a page is kept.
 */
export function replaceImageAlt(content: string, url: string, isOld: (alt: string) => boolean, alt: string): string {
  const unescape = (s: string) =>
    s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  return content
    .replace(/<img\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi, (tag) => {
      const src = /\ssrc="([^"]*)"/i.exec(tag);
      if (!src || unescape(src[1]) !== url) return tag;
      const cur = /\salt="([^"]*)"/i.exec(tag);
      if (!cur && /\salt\s*=/i.test(tag)) return tag;
      if (!isOld(unescape(cur?.[1] ?? ""))) return tag;
      const attr = ` alt="${escapeHtml(alt)}"`;
      return cur ? tag.replace(cur[0], () => attr) : tag.replace(/^<img/i, (m) => m + attr);
    })
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (md, cur: string, src: string) =>
      src === url && isOld(cur) ? `![${alt.replace(/[[\]]/g, "")}](${src})` : md,
    );
}

/** Strip both HTML tags and Markdown syntax for plain-text excerpts, word count, meta descriptions, and JSON-LD. */
export function stripRichText(source: string | null | undefined): string {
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
