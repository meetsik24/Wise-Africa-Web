import { describe, expect, it } from "vitest";
import { ensureHtml, formatHtmlForEditing, isHtmlContent, markdownToHtml, replaceImageAlt, stripRichText } from "./html-content";
import { sanitizeHtmlContent } from "./html-sanitize";
import { can } from "./permissions";

describe("HTML / Markdown content conversion", () => {
  it("detects HTML vs Markdown accurately", () => {
    expect(isHtmlContent("<h2>Hello</h2><p>World</p>")).toBe(true);
    expect(isHtmlContent("<table><tr><th>Tour</th><th>Price</th></tr></table>")).toBe(true);
    expect(isHtmlContent("## Hello\n\nParagraph with [link](/tours/a).")).toBe(false);
    expect(isHtmlContent("Plain tour description.")).toBe(false);
  });

  it("converts legacy Markdown into clean semantic HTML for the Visual editor", () => {
    const html = markdownToHtml("## Dry Season\n\nBook a **private** [Transfer](/services/transfer).\n\n- Alphard\n- Noah");
    expect(html).toContain("<h2>Dry Season</h2>");
    expect(html).toContain("<strong>private</strong>");
    expect(html).toContain('<a href="/services/transfer">Transfer</a>');
    expect(html).toContain("<ul><li>Alphard</li><li>Noah</li></ul>");
  });

  it("preserves existing HTML unchanged in ensureHtml and strips tags cleanly in stripRichText", () => {
    const raw = '<div class="callout"><h3>Rates</h3><table><tr><td>Transfer</td><td>USD 25</td></tr></table></div>';
    expect(ensureHtml(raw)).toBe(raw);
    expect(stripRichText(raw)).toBe("Rates Transfer USD 25");
    expect(formatHtmlForEditing("<h2>A</h2><p>B</p>")).toBe("<h2>A</h2>\n<p>B</p>");
  });
});

describe("HTML sanitization (tables, custom layouts & XSS protection)", () => {
  it("keeps tables, images with alt text, links, and safe styles while stripping scripts and event handlers", () => {
    const input = `
      <h1>Promoted Heading</h1>
      <div class="box" style="background-color: #fbf8f2; padding: 12px;" onclick="alert(1)">
        <table>
          <thead><tr><th>Service</th><th>Price</th></tr></thead>
          <tbody><tr><td>Transfer</td><td>USD 25</td></tr></tbody>
        </table>
        <img src="/images/site/zanzibar.webp" alt="Zanzibar beach" onerror="alert(2)" />
        <a href="https://example.com">External</a>
        <a href="javascript:alert(3)">Bad</a>
      </div>
      <script>alert("xss")</script>
    `;
    const clean = sanitizeHtmlContent(input);
    expect(clean).toContain("<h2>Promoted Heading</h2>");
    expect(clean).toContain("<table>");
    expect(clean).toContain("<th>Service</th>");
    expect(clean).toContain("<td>USD 25</td>");
    expect(clean).toContain('alt="Zanzibar beach"');
    expect(clean).toContain('rel="noopener noreferrer"');
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("javascript:");
  });
});

describe("Media Library RBAC", () => {
  it("grants media:manage to super_admin, manager, and seo_editor only", () => {
    expect(can("super_admin", "media:manage")).toBe(true);
    expect(can("manager", "media:manage")).toBe(true);
    expect(can("seo_editor", "media:manage")).toBe(true);
    expect(can("sales", "media:manage")).toBe(false);
    expect(can("accountant", "media:manage")).toBe(false);
  });

  it("does not add spaces between inline tags when formatting for HTML mode", () => {
    const html = '<ul><li><p><a href="/safaris"><strong>Safaris</strong></a><strong>:</strong> go</p></li></ul><p>End</p>';
    const out = formatHtmlForEditing(html);
    expect(out).toContain('<a href="/safaris"><strong>Safaris</strong></a><strong>:</strong> go');
    expect(out).toContain("</ul>\n<p>End</p>");
  });

  it("updates image alt text only where the old text was used", () => {
    const isOld = (a: string) => a === "" || a === "Old";
    const html = '<p>Old</p><img src="/a.webp" alt="Old"><img alt="Special" src="/a.webp"><img src="/b.webp" alt="Old"><img src="/a.webp">';
    expect(replaceImageAlt(html, "/a.webp", isOld, 'New "x" $1')).toBe(
      '<p>Old</p><img src="/a.webp" alt="New &quot;x&quot; $1"><img alt="Special" src="/a.webp"><img src="/b.webp" alt="Old"><img alt="New &quot;x&quot; $1" src="/a.webp">',
    );
    expect(replaceImageAlt("![Old](/a.webp) ![Own](/a.webp)", "/a.webp", isOld, "New")).toBe("![New](/a.webp) ![Own](/a.webp)");
  });
});
