import Link from "next/link";
import { Fragment } from "react";
import { parseMarkdown, type InlineNode } from "@/lib/markdown";
import { isHtmlContent } from "@/lib/html-content";
import { sanitizeHtmlContent } from "@/lib/html-sanitize";

function renderInline(nodes: InlineNode[]) {
  return nodes.map((n, i) => {
    switch (n.type) {
      case "text":
        return <Fragment key={i}>{n.text}</Fragment>;
      case "strong":
        return (
          <strong key={i} className="font-semibold text-navy-900">
            {renderInline(n.children)}
          </strong>
        );
      case "em":
        return <em key={i}>{renderInline(n.children)}</em>;
      case "code":
        return (
          <code key={i} className="rounded bg-slate-100 px-1.5 py-0.5 text-sm text-navy-900">
            {n.text}
          </code>
        );
      case "link":
        return n.internal ? (
          <Link
            key={i}
            href={n.href}
            className="font-medium text-ocean-600 underline decoration-ocean-600/40 underline-offset-2 hover:text-navy-900 hover:decoration-navy-900"
          >
            {renderInline(n.children)}
          </Link>
        ) : (
          <a
            key={i}
            href={n.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-ocean-600 underline decoration-ocean-600/40 underline-offset-2 hover:text-navy-900 hover:decoration-navy-900"
          >
            {renderInline(n.children)}
          </a>
        );
      case "image":
        return (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src={n.src}
            alt={n.alt}
            loading="lazy"
            className="my-4 max-h-[420px] w-full rounded-xl object-cover"
          />
        );
    }
  });
}

/**
 * Renders rich content safely on public pages and in Admin Live Preview.
 * Supports both sanitized HTML (from the Visual WYSIWYG / Table / HTML Code editor) and legacy Markdown.
 */
export function RichText({
  content,
  className = "space-y-4 leading-relaxed text-slate-600",
}: {
  content: string | null | undefined;
  className?: string;
}) {
  if (!content?.trim()) return null;

  if (isHtmlContent(content)) {
    // Wide tables scroll inside their own box instead of widening the whole page on phones.
    const clean = sanitizeHtmlContent(content)
      .replace(/<table\b/g, '<div class="table-scroll"><table')
      .replace(/<\/table>/g, "</table></div>");
    if (!clean.trim()) return null;
    return <div className={`rich-content ${className}`} dangerouslySetInnerHTML={{ __html: clean }} />;
  }

  const blocks = parseMarkdown(content);
  if (!blocks.length) return null;
  return (
    <div className={className}>
      {blocks.map((b, i) => {
        switch (b.type) {
          case "heading":
            if (b.level === 2) {
              return (
                <h2 key={i} className="pt-4 text-2xl font-bold text-navy-900 first:pt-0">
                  {renderInline(b.children)}
                </h2>
              );
            }
            if (b.level === 3) {
              return (
                <h3 key={i} className="pt-3 text-xl font-bold text-navy-900 first:pt-0">
                  {renderInline(b.children)}
                </h3>
              );
            }
            return (
              <h4 key={i} className="pt-2 text-lg font-semibold text-navy-900 first:pt-0">
                {renderInline(b.children)}
              </h4>
            );
          case "paragraph":
            return <p key={i}>{renderInline(b.children)}</p>;
          case "list":
            return b.ordered ? (
              <ol key={i} className="list-decimal space-y-1.5 pl-6">
                {b.items.map((item, j) => (
                  <li key={j}>{renderInline(item)}</li>
                ))}
              </ol>
            ) : (
              <ul key={i} className="list-disc space-y-1.5 pl-6">
                {b.items.map((item, j) => (
                  <li key={j}>{renderInline(item)}</li>
                ))}
              </ul>
            );
          case "blockquote":
            return (
              <blockquote key={i} className="border-l-4 border-gold-500 bg-sand-50 px-4 py-3 text-slate-700 italic">
                {renderInline(b.children)}
              </blockquote>
            );
          case "image":
            return (
              <figure key={i} className="my-6">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={b.src}
                  alt={b.alt}
                  loading="lazy"
                  className="max-h-[480px] w-full rounded-2xl border border-slate-200 object-cover"
                />
                {b.alt && <figcaption className="mt-2 text-xs text-slate-500">{b.alt}</figcaption>}
              </figure>
            );
        }
      })}
    </div>
  );
}
