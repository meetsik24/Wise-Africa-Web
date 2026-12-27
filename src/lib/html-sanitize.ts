/**
 * Strict HTML sanitizer for CMS pages, tour descriptions, and services.
 * Allows WordPress-style visual formatting, tables, images with alt text, links, and safe custom HTML/styles
 * while stripping scripts, iframes, event handlers, and unsafe protocols.
 */
import sanitizeHtml from "sanitize-html";

const SAFE_COLOR = /^(?:#[0-9a-fA-F]{3,8}|rgb\([\d\s,%.]+\)|rgba\([\d\s,%.]+\)|[a-zA-Z]{3,24})$/;
const SAFE_SIZE = /^(?:\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw)|auto|0)$/;
const SAFE_SPACING = /^(?:(?:\d+(?:\.\d+)?(?:px|em|rem|%)|auto|0)\s*){1,4}$/;
const SAFE_BORDER = /^(?:\d+px\s+(?:solid|dashed|dotted|none)\s+(?:#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,24}|rgba?\([^)]+\))|none|0)$/;

export function sanitizeHtmlContent(html: string | null | undefined): string {
  if (!html) return "";
  return sanitizeHtml(html, {
    allowedTags: [
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "p",
      "div",
      "section",
      "article",
      "header",
      "footer",
      "span",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "del",
      "mark",
      "small",
      "sub",
      "sup",
      "br",
      "hr",
      "ul",
      "ol",
      "li",
      "dl",
      "dt",
      "dd",
      "blockquote",
      "pre",
      "code",
      "a",
      "img",
      "figure",
      "figcaption",
      "table",
      "caption",
      "colgroup",
      "col",
      "thead",
      "tbody",
      "tfoot",
      "tr",
      "th",
      "td",
      "details",
      "summary",
    ],
    allowedAttributes: {
      "*": ["class", "id", "style", "dir", "lang"],
      a: ["href", "target", "rel", "title"],
      img: ["src", "alt", "title", "width", "height", "loading"],
      th: ["colspan", "rowspan", "scope", "align", "colwidth"],
      td: ["colspan", "rowspan", "align", "colwidth"],
      col: ["span", "width"],
      details: ["open"],
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesAppliedToAttributes: ["href", "src"],
    allowProtocolRelative: false,
    allowedStyles: {
      "*": {
        color: [SAFE_COLOR],
        "background-color": [SAFE_COLOR],
        "text-align": [/^(?:left|right|center|justify)$/],
        "font-weight": [/^(?:normal|bold|[1-9]00)$/],
        "font-style": [/^(?:normal|italic)$/],
        "font-size": [SAFE_SIZE],
        "line-height": [/^(?:\d+(?:\.\d+)?(?:px|em|rem|%)?)$/],
        width: [SAFE_SIZE],
        "max-width": [SAFE_SIZE],
        "min-width": [SAFE_SIZE],
        height: [SAFE_SIZE],
        padding: [SAFE_SPACING],
        "padding-top": [SAFE_SIZE],
        "padding-right": [SAFE_SIZE],
        "padding-bottom": [SAFE_SIZE],
        "padding-left": [SAFE_SIZE],
        margin: [SAFE_SPACING],
        "margin-top": [SAFE_SIZE],
        "margin-right": [SAFE_SIZE],
        "margin-bottom": [SAFE_SIZE],
        "margin-left": [SAFE_SIZE],
        border: [SAFE_BORDER],
        "border-top": [SAFE_BORDER],
        "border-right": [SAFE_BORDER],
        "border-bottom": [SAFE_BORDER],
        "border-left": [SAFE_BORDER],
        "border-radius": [SAFE_SPACING],
        display: [/^(?:block|inline|inline-block|flex|grid)$/],
        gap: [SAFE_SPACING],
      },
    },
    transformTags: {
      // Keep single H1 per page by promoting pasted <h1> inside body to <h2>
      h1: "h2",
      a: (tagName, attribs) => {
        const href = attribs.href ?? "";
        const isExternal = /^https?:\/\//i.test(href);
        const next = { ...attribs };
        if (isExternal) {
          next.target = "_blank";
          next.rel = "noopener noreferrer";
        } else {
          delete next.target;
          delete next.rel;
        }
        return { tagName, attribs: next };
      },
      img: (tagName, attribs) => ({
        tagName,
        attribs: {
          ...attribs,
          loading: attribs.loading || "lazy",
        },
      }),
    },
  });
}
