/**
 * Lets the visual editor keep custom HTML (styled boxes, captions, expandable questions, coloured text)
 * and detects the markup it still cannot keep, so it is never removed without the editor's consent.
 */
import { Extension, Mark, Node, mergeAttributes } from "@tiptap/react";

const BOX_TAGS = ["div", "section", "article", "header", "footer"];
const INLINE_TAGS = ["span", "mark", "small", "sub", "sup"];

const HtmlBox = Node.create({
  name: "htmlBox",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return { tag: { default: "div", rendered: false, parseHTML: (el) => el.tagName.toLowerCase() } };
  },
  parseHTML() {
    // A plain <div> carries no meaning; only keep the ones with a class or style.
    return BOX_TAGS.map((tag) => ({ tag: tag === "div" ? "div[class], div[style], div[id]" : tag }));
  },
  renderHTML({ node, HTMLAttributes }) {
    return [BOX_TAGS.includes(node.attrs.tag) ? node.attrs.tag : "div", mergeAttributes(HTMLAttributes), 0];
  },
});

const HtmlFigure = Node.create({
  name: "htmlFigure",
  group: "block",
  content: "(block | htmlFigcaption)+",
  defining: true,
  parseHTML: () => [{ tag: "figure" }],
  renderHTML: ({ HTMLAttributes }) => ["figure", mergeAttributes(HTMLAttributes), 0],
});

const HtmlFigcaption = Node.create({
  name: "htmlFigcaption",
  content: "inline*",
  defining: true,
  parseHTML: () => [{ tag: "figcaption" }],
  renderHTML: ({ HTMLAttributes }) => ["figcaption", mergeAttributes(HTMLAttributes), 0],
});

const HtmlDetails = Node.create({
  name: "htmlDetails",
  group: "block",
  content: "htmlSummary block*",
  defining: true,
  addAttributes() {
    return { open: { default: null, parseHTML: (el) => (el.hasAttribute("open") ? "" : null) } };
  },
  parseHTML: () => [{ tag: "details" }],
  renderHTML: ({ HTMLAttributes }) => ["details", mergeAttributes(HTMLAttributes), 0],
  // A closed <details> would hide its text from the person editing it.
  addNodeView() {
    return () => {
      const dom = document.createElement("div");
      dom.className = "editor-details";
      return { dom, contentDOM: dom };
    };
  },
});

const HtmlSummary = Node.create({
  name: "htmlSummary",
  content: "inline*",
  defining: true,
  parseHTML: () => [{ tag: "summary" }],
  renderHTML: ({ HTMLAttributes }) => ["summary", mergeAttributes(HTMLAttributes), 0],
});

const HtmlInline = Mark.create({
  name: "htmlInline",
  excludes: "",
  addAttributes() {
    return { tag: { default: "span", rendered: false, parseHTML: (el) => el.tagName.toLowerCase() } };
  },
  parseHTML() {
    return INLINE_TAGS.map((tag) => ({ tag: tag === "span" ? "span[class], span[style], span[id]" : tag }));
  },
  renderHTML({ mark, HTMLAttributes }) {
    return [INLINE_TAGS.includes(mark.attrs.tag) ? mark.attrs.tag : "span", mergeAttributes(HTMLAttributes), 0];
  },
});

/** These have their own text alignment setting, which must win over a pasted style. */
const ALIGNED = ["paragraph", "heading", "tableCell", "tableHeader"];
const STYLED = [
  ...["bulletList", "orderedList", "listItem", "blockquote", "codeBlock", "horizontalRule", "table", "tableRow", "image"],
  ...["htmlBox", "htmlFigure", "htmlFigcaption", "htmlDetails", "htmlSummary", "htmlInline"],
];

const keepAttribute = (name: string) => ({
  default: null,
  keepOnSplit: false,
  parseHTML: (el: HTMLElement) => el.getAttribute(name),
});

const KeepHtmlAttributes = Extension.create({
  name: "keepHtmlAttributes",
  addGlobalAttributes() {
    const common = { class: keepAttribute("class"), id: keepAttribute("id"), dir: keepAttribute("dir"), lang: keepAttribute("lang") };
    return [
      { types: STYLED, attributes: { ...common, style: keepAttribute("style") } },
      {
        types: ALIGNED,
        attributes: {
          ...common,
          style: {
            ...keepAttribute("style"),
            parseHTML: (el: HTMLElement) => {
              const rest = (el.getAttribute("style") ?? "")
                .split(";")
                .filter((d) => d.trim() && !/^\s*text-align\s*:/i.test(d))
                .join(";");
              return rest || null;
            },
          },
        },
      },
      { types: ["tableHeader"], attributes: { scope: keepAttribute("scope") } },
    ];
  },
});

export const customHtmlExtensions = [HtmlBox, HtmlFigure, HtmlFigcaption, HtmlDetails, HtmlSummary, HtmlInline, KeepHtmlAttributes];

const SAME_TAG: Record<string, string> = { b: "strong", i: "em", del: "s", strike: "s" };
/** Structure the editor adds or drops without changing what visitors see. */
const QUIET_TAGS = new Set(["p", "div", "span", "thead", "tbody", "tfoot", "colgroup", "col", "br"]);
const QUIET_ATTRS = new Set(["target", "rel", "loading", "align", "colwidth"]);

function fingerprint(html: string): { parts: Map<string, number>; text: string } {
  // The wrapper keeps a leading <style> or <script> in the body, where it is counted.
  const body = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html").body;
  const root = body.firstElementChild ?? body;
  const parts = new Map<string, number>();
  const add = (key: string) => parts.set(key, (parts.get(key) ?? 0) + 1);
  for (const el of body.querySelectorAll<HTMLElement>("*")) {
    if (el === root) continue;
    const raw = el.tagName.toLowerCase();
    const tag = SAME_TAG[raw] ?? raw;
    if (!QUIET_TAGS.has(tag)) add(tag);
    if (tag === "col" || tag === "colgroup") continue;
    for (const { name, value } of Array.from(el.attributes)) {
      if (QUIET_ATTRS.has(name) || name.startsWith("data-")) continue;
      if ((name === "colspan" || name === "rowspan") && value === "1") continue;
      if (name === "style") for (const prop of Array.from(el.style ?? [])) add(`${tag}|${prop}`);
      else if (name === "class") for (const c of Array.from(el.classList)) add(`${tag}|.${c}`);
      else if (value || name === "open") add(`${tag}|${name}=${value}`);
    }
  }
  return { parts, text: (body.textContent ?? "").replace(/\s+/g, "") };
}

/** Names the parts of `source` that are missing from the visual editor's version of it. Empty = nothing is lost. */
export function lostInVisual(source: string, visual: string): string[] {
  if (!source.trim()) return [];
  const a = fingerprint(source);
  const b = fingerprint(visual);
  const lost = new Set<string>();
  for (const [key, n] of a.parts) if ((b.parts.get(key) ?? 0) < n) lost.add(key.split("|")[0]);
  if (!lost.size && a.text !== b.text) lost.add("text");
  return [...lost];
}
