"use client";

import { useMemo, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import LinkExt from "@tiptap/extension-link";
import ImageExt from "@tiptap/extension-image";
import UnderlineExt from "@tiptap/extension-underline";
import TextAlignExt from "@tiptap/extension-text-align";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Code2,
  Eye,
  Heading2,
  Heading3,
  Heading4,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Redo2,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
  Unlink,
} from "lucide-react";
import type { InternalLinkTarget } from "@/lib/server/cms";
import { ensureHtml, formatHtmlForEditing, stripRichText } from "@/lib/html-content";
import { MediaPickerModal } from "@/components/admin/media/media-picker";
import { RichText } from "@/components/site/rich-text";
import { customHtmlExtensions, lostInVisual } from "@/components/admin/rich-editor-html";

type EditorMode = "visual" | "html" | "preview";

/**
 * WordPress-style Visual WYSIWYG + Tables + HTML Code editor.
 * - Backward-compatible with existing Markdown / plain-text descriptions (converted to clean HTML on load).
 * - Visual mode <-> HTML mode stay synchronized. Looking at another mode never changes the content.
 * - Content the visual editor cannot fully keep opens in HTML mode, and Visual asks before simplifying it.
 */
export function RichEditor({
  id,
  name,
  label,
  value,
  onChange,
  linkTargets = [],
  mediaFolder = "content",
  placeholder = "Start writing your content visually, insert tables or images, or switch to HTML Code mode…",
  minHeightClass = "min-h-[300px]",
}: {
  id: string;
  /** Optional form field name: renders a hidden input keeping the latest HTML value in FormData. */
  name?: string;
  label?: string;
  value: string;
  onChange: (nextHtml: string) => void;
  linkTargets?: InternalLinkTarget[];
  mediaFolder?: string;
  placeholder?: string;
  minHeightClass?: string;
}) {
  const initialHtml = useMemo(() => ensureHtml(value), [value]);
  const [mode, setMode] = useState<EditorMode>("visual");
  const [htmlValue, setHtmlValue] = useState<string>(initialHtml);
  const [showLinkBar, setShowLinkBar] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkText, setLinkText] = useState("");
  const [linkQuery, setLinkQuery] = useState("");
  const [showMedia, setShowMedia] = useState(false);
  /** Custom HTML parts that Visual would remove; set = Visual is waiting for the person's decision. */
  const [visualLoss, setVisualLoss] = useState<string[] | null>(null);
  /** True while `htmlValue` holds content the visual editor has not taken over. */
  const htmlDirtyRef = useRef(false);
  const syncingRef = useRef(false);
  const htmlTextareaRef = useRef<HTMLTextAreaElement>(null);

  const editor = useEditor({
    immediatelyRender: false,
    // Keeps the toolbar (table controls, image alt text) in step with the cursor.
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4, 5, 6] },
        link: false,
        underline: false,
      }),
      UnderlineExt,
      LinkExt.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { target: null, rel: null },
      }),
      ImageExt.configure({
        allowBase64: false,
      }),
      TextAlignExt.configure({
        types: ["heading", "paragraph"],
      }),
      Table.configure({
        resizable: false,
      }),
      TableRow,
      TableHeader,
      TableCell,
      ...customHtmlExtensions,
    ],
    content: initialHtml,
    editorProps: {
      attributes: {
        id,
        class: `ProseMirror ${minHeightClass}`,
        "aria-label": label || "Content editor",
        "data-placeholder": placeholder,
      },
    },
    onCreate: ({ editor: ed }) => {
      const lost = lostInVisual(initialHtml, ed.getHTML());
      if (!lost.length) return;
      htmlDirtyRef.current = true;
      setVisualLoss(lost);
      setHtmlValue(readableHtml(initialHtml));
      setMode("html");
    },
    onUpdate: ({ editor: ed }) => {
      if (syncingRef.current) return;
      // The editor keeps an empty last line for typing; it is not part of the content.
      const cleaned = ed.getHTML().replace(/(?:<p><\/p>)+$/, "");
      htmlDirtyRef.current = false;
      setHtmlValue(cleaned);
      onChange(cleaned);
    },
  });

  function switchMode(next: EditorMode) {
    if (next === mode) return;
    // Visual edits are already in htmlValue, so switching only changes the view.
    if (next === "html") setHtmlValue(readableHtml(htmlValue));
    if (next === "visual" && editor && htmlDirtyRef.current) {
      syncingRef.current = true;
      editor.commands.setContent(htmlValue, { emitUpdate: false });
      syncingRef.current = false;
      const lost = lostInVisual(htmlValue, editor.getHTML());
      if (lost.length) {
        setVisualLoss(lost);
        setMode("html");
        return;
      }
      htmlDirtyRef.current = false;
    }
    setVisualLoss(null);
    setMode(next);
  }

  function openVisualAnyway() {
    if (!editor) return;
    syncingRef.current = true;
    editor.commands.setContent(htmlValue, { emitUpdate: false });
    syncingRef.current = false;
    htmlDirtyRef.current = false;
    setVisualLoss(null);
    setMode("visual");
  }

  function handleHtmlInput(nextRaw: string) {
    htmlDirtyRef.current = true;
    setHtmlValue(nextRaw);
    onChange(nextRaw);
  }

  function openLinkEditor() {
    if (!editor) return;
    const prevHref = (editor.getAttributes("link").href as string | undefined) ?? "";
    const { from, to } = editor.state.selection;
    const selectedText = editor.state.doc.textBetween(from, to, " ");
    setLinkUrl(prevHref);
    setLinkText(selectedText);
    setLinkQuery("");
    setShowLinkBar((s) => !s);
  }

  function applyLink(hrefOverride?: string, labelOverride?: string) {
    const href = (hrefOverride ?? linkUrl).trim();
    if (!href) return;
    const isSafe =
      (href.startsWith("/") && !href.startsWith("//")) ||
      href.startsWith("#") ||
      /^https?:\/\/\S+$/i.test(href) ||
      /^(mailto|tel):[^\s]+$/i.test(href);
    if (!isSafe) return;

    if (mode === "html") {
      const txt = (labelOverride ?? linkText).trim() || href;
      const tag = `<a href="${href}">${txt}</a>`;
      insertIntoHtmlTextarea(tag);
      setShowLinkBar(false);
      return;
    }
    if (!editor) return;
    const { empty } = editor.state.selection;
    const labelToInsert = (labelOverride ?? linkText).trim();
    if (empty && labelToInsert) {
      editor
        .chain()
        .focus()
        .insertContent(`<a href="${href.replace(/"/g, "&quot;")}">${labelToInsert.replace(/</g, "&lt;")}</a> `)
        .run();
    } else if (empty) {
      editor
        .chain()
        .focus()
        .insertContent(`<a href="${href.replace(/"/g, "&quot;")}">${href.replace(/</g, "&lt;")}</a> `)
        .run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    }
    setShowLinkBar(false);
  }

  function insertIntoHtmlTextarea(snippet: string) {
    const el = htmlTextareaRef.current;
    if (!el) {
      handleHtmlInput(htmlValue ? `${htmlValue}\n${snippet}` : snippet);
      return;
    }
    const start = el.selectionStart ?? htmlValue.length;
    const end = el.selectionEnd ?? htmlValue.length;
    const next = htmlValue.slice(0, start) + snippet + htmlValue.slice(end);
    handleHtmlInput(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function handleMediaSelected(picked: { url: string; alt: string }) {
    if (mode === "html") {
      const safeAlt = picked.alt.replace(/"/g, "&quot;");
      insertIntoHtmlTextarea(`<img src="${picked.url}" alt="${safeAlt}" />`);
      return;
    }
    if (!editor) return;
    editor.chain().focus().setImage({ src: picked.url, alt: picked.alt }).run();
  }

  const filteredTargets = useMemo(() => {
    const q = linkQuery.trim().toLowerCase();
    if (!q) return linkTargets.slice(0, 18);
    return linkTargets
      .filter((t) => t.label.toLowerCase().includes(q) || t.path.toLowerCase().includes(q) || t.group.toLowerCase().includes(q))
      .slice(0, 24);
  }, [linkTargets, linkQuery]);

  const plain = stripRichText(htmlValue);
  const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  const readMins = Math.max(1, Math.round(words / 200));
  const inTable = editor?.isActive("table") ?? false;

  return (
    <div className="space-y-2">
      {name && <input type="hidden" name={name} value={htmlValue} />}

      {/* Label + Word count + Visual / HTML / Preview tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {label ? (
          <label className="label mb-0" htmlFor={id}>
            {label}
          </label>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-slate-400">
            {words} word{words === 1 ? "" : "s"} · ~{readMins} min read
          </span>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs" role="tablist" aria-label="Editor mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "visual"}
              onClick={() => switchMode("visual")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                mode === "visual" ? "bg-white text-navy-900 shadow-xs" : "text-slate-600 hover:text-navy-900"
              }`}
            >
              Visual
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "html"}
              onClick={() => switchMode("html")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                mode === "html" ? "bg-white text-navy-900 shadow-xs" : "text-slate-600 hover:text-navy-900"
              }`}
            >
              <Code2 className="h-3.5 w-3.5" /> HTML Code
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "preview"}
              onClick={() => switchMode("preview")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                mode === "preview" ? "bg-white text-navy-900 shadow-xs" : "text-slate-600 hover:text-navy-900"
              }`}
            >
              <Eye className="h-3.5 w-3.5" /> Preview
            </button>
          </div>
        </div>
      </div>

      {/* Main Editor Card */}
      <div className="overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-navy-600 focus-within:ring-2 focus-within:ring-navy-600/20">
        {/* Visual Toolbar */}
        {mode === "visual" && editor && (
          <div className="border-b border-slate-200 bg-slate-50 px-2 py-1.5">
            <div className="flex flex-wrap items-center gap-0.5">
              <TbBtn label="Paragraph" active={editor.isActive("paragraph")} onClick={() => editor.chain().focus().setParagraph().run()}>
                <Pilcrow className="h-4 w-4" />
              </TbBtn>
              <TbBtn label="Heading 2" active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
                <Heading2 className="h-4 w-4" />
              </TbBtn>
              <TbBtn label="Heading 3" active={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
                <Heading3 className="h-4 w-4" />
              </TbBtn>
              <TbBtn label="Heading 4" active={editor.isActive("heading", { level: 4 })} onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}>
                <Heading4 className="h-4 w-4" />
              </TbBtn>
              <Sep />
              <TbBtn label="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>
                <Bold className="h-4 w-4" />
              </TbBtn>
              <TbBtn label="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
                <Italic className="h-4 w-4" />
              </TbBtn>
              <TbBtn label="Underline" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}>
                <UnderlineIcon className="h-4 w-4" />
              </TbBtn>
              <TbBtn label="Strikethrough" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}>
                <Strikethrough className="h-4 w-4" />
              </TbBtn>
              <Sep />
              <TbBtn label="Align left" active={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()}>
                <AlignLeft className="h-4 w-4" />
              </TbBtn>
              <TbBtn label="Align center" active={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()}>
                <AlignCenter className="h-4 w-4" />
              </TbBtn>
              <TbBtn label="Align right" active={editor.isActive({ textAlign: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()}>
                <AlignRight className="h-4 w-4" />
              </TbBtn>
              <Sep />
              <TbBtn label="Bullet list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>
                <List className="h-4 w-4" />
              </TbBtn>
              <TbBtn label="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
                <ListOrdered className="h-4 w-4" />
              </TbBtn>
              <TbBtn label="Quote" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
                <Quote className="h-4 w-4" />
              </TbBtn>
              <TbBtn label="Divider line" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
                <Minus className="h-4 w-4" />
              </TbBtn>
              <Sep />
              <TbBtn label="Insert / edit link" active={editor.isActive("link") || showLinkBar} onClick={openLinkEditor}>
                <Link2 className="h-4 w-4" />
              </TbBtn>
              {editor.isActive("link") && (
                <TbBtn label="Remove link" onClick={() => editor.chain().focus().unsetLink().run()}>
                  <Unlink className="h-4 w-4" />
                </TbBtn>
              )}
              <button
                type="button"
                onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition ${
                  inTable ? "bg-navy-900 text-white" : "text-slate-700 hover:bg-white hover:text-navy-900"
                }`}
                title="Insert a 3×3 table"
              >
                <TableIcon className="h-3.5 w-3.5" /> Table
              </button>
              <button
                type="button"
                onClick={() => setShowMedia(true)}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-700 transition hover:bg-white hover:text-navy-900"
                title="Insert or upload image from Media Library"
              >
                <ImagePlus className="h-3.5 w-3.5" /> Media
              </button>
              <div className="ml-auto flex items-center gap-0.5">
                <TbBtn label="Undo" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}>
                  <Undo2 className="h-4 w-4" />
                </TbBtn>
                <TbBtn label="Redo" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}>
                  <Redo2 className="h-4 w-4" />
                </TbBtn>
              </div>
            </div>

            {/* Contextual Table Controls */}
            {inTable && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1 border-t border-slate-200 pt-1.5 text-xs">
                <span className="mr-1 font-semibold text-navy-900">Table:</span>
                <SmallBtn onClick={() => editor.chain().focus().addRowBefore().run()}>+ Row above</SmallBtn>
                <SmallBtn onClick={() => editor.chain().focus().addRowAfter().run()}>+ Row below</SmallBtn>
                <SmallBtn onClick={() => editor.chain().focus().deleteRow().run()}>− Row</SmallBtn>
                <span className="mx-0.5 h-3.5 w-px bg-slate-300" />
                <SmallBtn onClick={() => editor.chain().focus().addColumnBefore().run()}>+ Col left</SmallBtn>
                <SmallBtn onClick={() => editor.chain().focus().addColumnAfter().run()}>+ Col right</SmallBtn>
                <SmallBtn onClick={() => editor.chain().focus().deleteColumn().run()}>− Col</SmallBtn>
                <span className="mx-0.5 h-3.5 w-px bg-slate-300" />
                <SmallBtn onClick={() => editor.chain().focus().toggleHeaderRow().run()}>Header row</SmallBtn>
                <SmallBtn onClick={() => editor.chain().focus().mergeOrSplit().run()}>Merge / split</SmallBtn>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().deleteTable().run()}
                  className="ml-auto inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2 py-0.5 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3 w-3" /> Delete table
                </button>
              </div>
            )}

            {/* Selected image: alt text */}
            {editor.isActive("image") && <ImageAltBar key={editor.state.selection.from} editor={editor} />}
          </div>
        )}

        {/* Custom HTML that Visual cannot keep */}
        {mode === "html" && visualLoss && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-2 border-b border-gold-400 bg-sand-50 px-3 py-2 text-xs text-slate-700">
            <span className="max-w-xl">
              <strong className="text-navy-900">This content has custom HTML that Visual mode cannot keep</strong> ({visualLoss.join(", ")}). Edit it here to
              keep everything. In Visual mode these parts are removed as soon as you change something.
            </span>
            <button type="button" onClick={openVisualAnyway} className="btn btn-outline h-7 px-2.5 text-xs">
              Open Visual anyway
            </button>
          </div>
        )}

        {/* HTML Mode Quick Bar */}
        {mode === "html" && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <span>
              Paste or edit custom HTML directly (headings, tables, divs, styled sections). Your markup is saved as you write it.
            </span>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => setShowLinkBar((s) => !s)} className="btn btn-outline h-7 px-2.5 text-xs">
                <Link2 className="h-3.5 w-3.5" /> Insert link
              </button>
              <button type="button" onClick={() => setShowMedia(true)} className="btn btn-outline h-7 px-2.5 text-xs">
                <ImagePlus className="h-3.5 w-3.5" /> Insert image
              </button>
            </div>
          </div>
        )}

        {/* Link & Internal Link Picker Bar */}
        {showLinkBar && mode !== "preview" && (
          <div
            className="space-y-2.5 border-b border-slate-200 bg-sand-50 p-3 text-xs"
            onKeyDown={(e) => {
              // Enter in these boxes must not save the whole page.
              if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault();
            }}
          >
            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input
                type="text"
                value={linkText}
                onChange={(e) => setLinkText(e.target.value)}
                placeholder="Link text (optional if text selected)"
                className="input h-8 bg-white text-xs"
              />
              <input
                type="text"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="/tours/stone-town or https://..."
                className="input h-8 bg-white text-xs"
              />
              <div className="flex gap-1">
                <button type="button" onClick={() => applyLink()} className="btn btn-primary h-8 px-3 text-xs">
                  Apply link
                </button>
                <button type="button" onClick={() => setShowLinkBar(false)} className="btn btn-ghost h-8 px-2 text-xs">
                  Close
                </button>
              </div>
            </div>
            {linkTargets.length > 0 && (
              <div className="space-y-1.5 border-t border-slate-200 pt-2">
                <input
                  type="search"
                  value={linkQuery}
                  onChange={(e) => setLinkQuery(e.target.value)}
                  placeholder="Or pick an internal page (tours, safaris, services, destinations, blog)…"
                  className="input h-8 bg-white text-xs"
                />
                <ul className="max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                  {filteredTargets.map((t) => (
                    <li key={`${t.group}:${t.path}`} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                      <div className="min-w-0">
                        <span className="font-medium text-navy-900">{t.label}</span>
                        <span className="ml-2 text-slate-400">{t.path}</span>
                        <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">{t.group}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => applyLink(t.path, linkText || t.label)}
                        className="btn btn-outline h-6 shrink-0 px-2 text-[11px]"
                      >
                        Insert
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Editor surface */}
        {mode === "visual" && <EditorContent editor={editor} />}

        {mode === "html" && (
          <textarea
            ref={htmlTextareaRef}
            id={`${id}-html`}
            rows={16}
            value={htmlValue}
            onChange={(e) => handleHtmlInput(e.target.value)}
            className={`block w-full resize-y border-0 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-emerald-100 focus:outline-none ${minHeightClass}`}
            placeholder="<h2>Section heading</h2>\n<p>Write or paste custom HTML here…</p>"
            spellCheck={false}
          />
        )}

        {mode === "preview" && (
          <div className={`p-5 ${minHeightClass}`}>
            {htmlValue.trim() ? (
              <RichText content={htmlValue} className="space-y-4 leading-relaxed text-slate-700" />
            ) : (
              <p className="text-sm text-slate-400">Nothing written yet — switch to Visual or HTML Code to add content.</p>
            )}
          </div>
        )}
      </div>

      <MediaPickerModal
        open={showMedia}
        onClose={() => setShowMedia(false)}
        onSelect={handleMediaSelected}
        defaultFolder={mediaFolder}
        title="Insert image from Media Library"
      />
    </div>
  );
}

function readableHtml(html: string): string {
  return html.includes("\n") ? html : formatHtmlForEditing(html);
}

/** Alt text of the image that is selected in the visual editor. */
function ImageAltBar({ editor }: { editor: Editor }) {
  const [alt, setAlt] = useState<string>(editor.getAttributes("image").alt ?? "");

  function save(next: string) {
    setAlt(next);
    editor.commands.command(({ tr, state }) => {
      const { from } = state.selection;
      const node = state.doc.nodeAt(from);
      if (node?.type.name !== "image") return false;
      tr.setNodeMarkup(from, undefined, { ...node.attrs, alt: next });
      tr.setSelection(NodeSelection.create(tr.doc, from));
      return true;
    });
  }

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-1.5 text-xs">
      <label className="flex min-w-60 flex-1 items-center gap-2 font-semibold text-navy-900">
        Image alt text:
        <input
          type="text"
          value={alt}
          maxLength={255}
          onChange={(e) => save(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
          placeholder="Describe this image for Google and screen readers"
          className="input h-8 flex-1 bg-white text-xs font-normal"
        />
      </label>
      <button
        type="button"
        onClick={() => editor.chain().focus().deleteSelection().run()}
        className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2 py-0.5 text-xs font-medium text-red-700 hover:bg-red-50"
      >
        <Trash2 className="h-3 w-3" /> Remove image
      </button>
    </div>
  );
}

function TbBtn({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`rounded p-1.5 transition disabled:opacity-40 ${
        active ? "bg-navy-900 text-white" : "text-slate-700 hover:bg-white hover:text-navy-900"
      }`}
    >
      {children}
    </button>
  );
}

function SmallBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 hover:border-navy-600 hover:text-navy-900"
    >
      {children}
    </button>
  );
}

function Sep() {
  return <span className="mx-1 h-4 w-px bg-slate-300" aria-hidden="true" />;
}
