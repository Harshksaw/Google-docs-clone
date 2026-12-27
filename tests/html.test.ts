import { describe, expect, it } from "vitest";
import { cleanHtml } from "@/lib/server/html";

describe("cleanHtml", () => {
  it("keeps the formatting the editor supports", () => {
    const html =
      "<h1>T</h1><h2>S</h2><h3>s</h3><p><strong>b</strong> <em>i</em> <u>u</u> <s>x</s></p><ul><li><p>a</p></li></ul><ol><li><p>1</p></li></ol>";
    expect(cleanHtml(html)).toBe(html);
  });

  it("removes scripts, event handlers and styles", () => {
    expect(cleanHtml('<p onclick="steal()">hi<script>alert(1)</script></p><img src=x onerror=alert(1)>')).toBe(
      "<p>hi</p>",
    );
    expect(cleanHtml('<p style="color:red">x</p><style>p{}</style>')).toBe("<p>x</p>");
  });

  it("allows only http, https and mailto links, and opens them safely", () => {
    expect(cleanHtml('<a href="javascript:alert(1)">x</a>')).toBe('<a target="_blank" rel="noopener noreferrer">x</a>');
    expect(cleanHtml('<a href="https://example.com">x</a>')).toBe(
      '<a href="https://example.com" target="_blank" rel="noopener noreferrer">x</a>',
    );
  });

  it("maps similar tags to supported ones", () => {
    expect(cleanHtml("<b>b</b><i>i</i><h5>h</h5>")).toBe("<strong>b</strong><em>i</em><h3>h</h3>");
  });
});
