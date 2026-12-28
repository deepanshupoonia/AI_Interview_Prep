const mammoth = require('mammoth');
const { PDFParse } = require('pdf-parse');

const normalizeText = (text) => String(text || '')
  .replace(/\r\n?/g, '\n')
  .replace(/[^\S\n]+/g, ' ')
  .replace(/[ \t]+\n/g, '\n')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

const extractPdfText = async (buffer) => {
  if (!buffer?.length) throw new Error('The PDF file is empty.');

  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    const pages = (result.pages || [])
      .filter((page) => String(page.text || '').trim())
      .map((page) => ({
        pageNumber: Number(page.num),
        text: normalizeText(page.text)
      }));

    const combinedText = pages.map((page) => page.text).join('\n\n');
    if (!combinedText.trim()) {
      throw new Error('No extractable text was found. The PDF may contain scanned pages.');
    }

    return { text: combinedText, pages, pageCount: result.total || pages.length };
  } finally {
    await parser.destroy();
  }
};

const extractDocxText = async (buffer) => {
  const result = await mammoth.extractRawText({ buffer });
  const text = normalizeText(result.value);
  if (!text) throw new Error('No extractable text was found in the DOCX document.');
  return { text, pages: [], pageCount: null };
};

const extractText = async ({ buffer, mimeType, fileName }) => {
  const lowerName = String(fileName || '').toLowerCase();
  const lowerMime = String(mimeType || '').toLowerCase();

  if (lowerName.endsWith('.pdf') || lowerMime === 'application/pdf') {
    return extractPdfText(buffer);
  }

  if (
    lowerName.endsWith('.docx')
    || lowerMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return extractDocxText(buffer);
  }

  if (
    lowerName.endsWith('.txt')
    || lowerName.endsWith('.md')
    || lowerMime.includes('text/')
  ) {
    const text = normalizeText(buffer.toString('utf8'));
    if (!text) throw new Error('No extractable text was found in the text document.');
    return { text, pages: [], pageCount: null };
  }

  throw new Error(`Unsupported document type: ${fileName || mimeType || 'unknown'}`);
};

module.exports = {
  normalizeText,
  extractPdfText,
  extractDocxText,
  extractText
};
