import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdown, sanitizeImageUrl, sanitizeUrl, stripMarkdown } from "./markdown";

describe("markdown URL sanitization", () => {
  it("allows internal paths, anchors, http(s), mailto, and tel", () => {
    expect(sanitizeUrl("/tours/stone-town")).toEqual({ href: "/tours/stone-town", internal: true });
    expect(sanitizeUrl("#overview")).toEqual({ href: "#overview", internal: true });
    expect(sanitizeUrl("https://wiseafricatravel.com")).toEqual({ href: "https://wiseafricatravel.com", internal: false });
    expect(sanitizeUrl("mailto:info@wiseafricatravel.com")).toEqual({ href: "mailto:info@wiseafricatravel.com", internal: false });
    expect(sanitizeUrl("tel:+255652130816")).toEqual({ href: "tel:+255652130816", internal: false });
  });

  it("blocks javascript:, data:, and protocol-relative URLs", () => {
    expect(sanitizeUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeUrl("JAVASCRIPT:alert(1)")).toBeNull();
    expect(sanitizeUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeUrl("//evil.example/phish")).toBeNull();
  });

  it("sanitizes image URLs strictly", () => {
    expect(sanitizeImageUrl("/images/tours/test.webp")).toBe("/images/tours/test.webp");
    expect(sanitizeImageUrl("https://example.com/a.jpg")).toBe("https://example.com/a.jpg");
    expect(sanitizeImageUrl("http://insecure.example/a.jpg")).toBeNull();
    expect(sanitizeImageUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeImageUrl("//evil.example/x.png")).toBeNull();
  });
});

describe("parseMarkdown & parseInline", () => {
  it("parses headings, paragraphs, internal links, lists, and standalone images", () => {
    const md = [
      "## Plan your Zanzibar trip",
      "",
      "Book our **private** [Airport Transfer](/services/transfer) or visit [Stone Town](/tours/stone-town).",
      "",
      "- Toyota Alphard",
      "- Toyota Noah",
      "- Volkswagen",
      "",
      "![Zanzibar dhow at sunset](/images/site/stone-town-dhow.webp)",
    ].join("\n");

    const blocks = parseMarkdown(md);
    expect(blocks).toHaveLength(4);
    expect(blocks[0]).toMatchObject({ type: "heading", level: 2 });
    expect(blocks[1].type).toBe("paragraph");
    expect(blocks[2]).toMatchObject({ type: "list", ordered: false });
    expect(blocks[3]).toEqual({
      type: "image",
      src: "/images/site/stone-town-dhow.webp",
      alt: "Zanzibar dhow at sunset",
    });
  });

  it("degrades unsafe links to plain text", () => {
    const nodes = parseInline("Click [here](javascript:alert(1)) now");
    expect(nodes).toEqual([
      { type: "text", text: "Click " },
      { type: "text", text: "here" },
      { type: "text", text: " now" },
    ]);
  });

  it("strips markdown syntax cleanly for meta descriptions", () => {
    expect(stripMarkdown("## Hello **world**! See [Zanzibar Tours](/zanzibar-tours).")).toBe(
      "Hello world! See Zanzibar Tours.",
    );
  });
});
