import "server-only";
import { extname } from 'node:path';
import mammoth from 'mammoth';
import { marked } from 'marked';
import { HttpError } from './errors';
import { cleanHtml, escapeHtml } from './html';

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export interface ImportedFile {
  title: string;
  content: string;
  /** Things in the source file that Folio could not keep. */
  warnings: string[];
}

export async function importFile(filename: string, data: Buffer): Promise<ImportedFile> {
  if (data.length > MAX_UPLOAD_BYTES) {
    throw new HttpError(413, 'too_large', 'That file is larger than 2 MB. Split it or remove images, then try again.');
  }
  const extension = extname(filename).toLowerCase();
  const title = filename.slice(0, filename.length - extension.length).trim().slice(0, 200);
  if (data.length === 0) throw new HttpError(400, 'empty_file', 'That file is empty.');

  const { html, warnings } = await convert(extension, data);
  return { title: title || 'Imported document', content: cleanHtml(html), warnings };
}

async function convert(extension: string, data: Buffer): Promise<{ html: string; warnings: string[] }> {
  switch (extension) {
    case '.txt':
      return { html: textToHtml(decodeText(data)), warnings: [] };
    case '.md':
      return markdownToHtml(decodeText(data));
    case '.docx':
      return docxToHtml(data);
    default:
      throw new HttpError(415, 'unsupported_file', 'Folio can import .txt, .md and .docx files.');
  }
}

function decodeText(data: Buffer): string {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(data);
    if (!text.includes('\0')) return text.replaceAll('\r\n', '\n');
  } catch {
    // Fall through to the same message as binary data.
  }
  throw new HttpError(400, 'unreadable_file', 'That file is not readable as UTF-8 text. Save it as UTF-8 and try again.');
}

function textToHtml(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replaceAll('\n', '<br>')}</p>`)
    .join('');
}

async function markdownToHtml(text: string): Promise<{ html: string; warnings: string[] }> {
  const html = await marked.parse(text);
  const warnings: string[] = [];
  if (html.includes('<img')) warnings.push('Images were left out.');
  if (html.includes('<table')) warnings.push('Tables were turned into plain paragraphs.');
  // Table cells hold bare text, so give each one its own paragraph.
  return { html: html.replace(/<(\/?)t[dh]\b[^>]*>/g, '<$1p>'), warnings };
}

async function docxToHtml(data: Buffer): Promise<{ html: string; warnings: string[] }> {
  let images = 0;
  try {
    const { value: html } = await mammoth.convertToHtml(
      { buffer: data },
      {
        styleMap: ['u => u'], // Mammoth ignores underline unless told otherwise.
        convertImage: mammoth.images.imgElement(async () => {
          images += 1;
          return { src: '' };
        }),
      },
    );
    const warnings: string[] = [];
    if (images > 0) warnings.push('Images were left out.');
    if (html.includes('<table')) warnings.push('Tables were turned into plain paragraphs.');
    return { html, warnings };
  } catch {
    throw new HttpError(400, 'unreadable_file', 'That .docx file could not be read. It may be damaged or password protected.');
  }
}
