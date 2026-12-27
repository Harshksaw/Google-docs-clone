import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { importFile } from "@/lib/server/importer";

const rejects = async (name: string, data: string | Buffer, status: number) =>
  expect(importFile(name, Buffer.from(data as string))).rejects.toMatchObject({ status });

describe("importFile", () => {
  it("turns Markdown into formatted content and says what was left out", async () => {
    const result = await importFile("Résumé notes.md", Buffer.from("# Title\n\n**Bold** text\n\n- one\n- two\n\n![pic](a.png)"));
    expect(result.title).toBe("Résumé notes");
    expect(result.content).toMatch(/<h1>Title<\/h1>\s*<p><strong>Bold<\/strong> text<\/p>\s*<ul>\s*<li>one<\/li>/);
    expect(result.warnings).toEqual(["Images were left out."]);
  });

  it("turns Markdown tables into paragraphs and says so", async () => {
    const result = await importFile("t.md", Buffer.from("| a | b |\n|---|---|\n| 1 | 2 |"));
    expect(result.content).not.toContain("<table");
    expect(result.content).toContain("<p>1</p>");
    expect(result.warnings).toEqual(["Tables were turned into plain paragraphs."]);
  });

  it("keeps plain text literal", async () => {
    const result = await importFile("a.txt", Buffer.from("One <b>\r\ntwo\r\n\r\nThree"));
    expect(result.content).toBe("<p>One &lt;b&gt;<br />two</p><p>Three</p>");
  });

  it("removes scripts from Markdown", async () => {
    const result = await importFile("x.md", Buffer.from("Hi <script>alert(1)</script> <a href=\"javascript:x\">l</a>"));
    expect(result.content).not.toMatch(/script|javascript/);
  });

  it("keeps headings, bold and underline from Word files", async () => {
    const result = await importFile("Brief.docx", await wordFile());
    expect(result.title).toBe("Brief");
    expect(result.content).toBe("<h1>Brief</h1><p><strong>Bold</strong><u>Under</u></p>");
  });

  it("rejects files it cannot use, each with its own reason", async () => {
    await rejects("a.pdf", "%PDF", 415);
    await rejects("a.txt", "", 400);
    await rejects("a.txt", Buffer.from([0xff, 0xfe, 0x00]), 400);
    await rejects("a.docx", "not a zip", 400);
    await rejects("a.txt", "x".repeat(2 * 1024 * 1024 + 1), 413);
  });
});

/** The smallest .docx with a heading, a bold run and an underlined run. */
async function wordFile(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file("_rels/.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file("word/document.xml", `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Brief</w:t></w:r></w:p>
    <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Bold</w:t></w:r><w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>Under</w:t></w:r></w:p>
    </w:body></w:document>`);
  zip.file("word/styles.xml", `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>`);
  zip.file("word/_rels/document.xml.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="r2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  return zip.generateAsync({ type: "nodebuffer" });
}
