const { RecursiveCharacterTextSplitter } = require('@langchain/textsplitters');

const getPositiveInteger = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const getChunkConfig = () => ({
  chunkSize: getPositiveInteger(process.env.CHUNK_SIZE, 1000),
  chunkOverlap: getPositiveInteger(process.env.CHUNK_OVERLAP, 200)
});

const splitTextIntoChunks = async ({ text, metadata = {} }) => {
  const { chunkSize, chunkOverlap } = getChunkConfig();
  if (chunkOverlap >= chunkSize) {
    throw new Error('CHUNK_OVERLAP must be smaller than CHUNK_SIZE.');
  }

  const normalized = String(text || '').replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').trim();
  if (!normalized) return [];

  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize,
    chunkOverlap,
    separators: ['\n\n', '\n', '. ', ' ', ''],
    keepSeparator: true
  });

  const textChunks = await splitter.splitText(normalized);

  return textChunks
    .map((chunkText, chunkIndex) => ({
      text: String(chunkText || '').trim(),
      chunkIndex,
      metadata: {
        ...metadata,
        chunkIndex,
        chunkSize,
        chunkOverlap
      }
    }))
    .filter((chunk) => chunk.text);
};

const splitPagesIntoChunks = async ({ pages = [], metadata = {} }) => {
  if (!pages.length) {
    const { text, ...chunkMetadata } = metadata;
    return splitTextIntoChunks({ text: text || '', metadata: chunkMetadata });
  }

  const allChunks = [];
  for (const page of pages) {
    const pageChunks = await splitTextIntoChunks({
      text: page.text,
      metadata: { ...metadata, pageNumber: page.pageNumber }
    });
    for (const chunk of pageChunks) {
      const chunkIndex = allChunks.length;
      allChunks.push({
        text: chunk.text,
        chunkIndex,
        metadata: {
          ...chunk.metadata,
          chunkIndex
        }
      });
    }
  }

  return allChunks;
};

module.exports = {
  getChunkConfig,
  splitTextIntoChunks,
  splitPagesIntoChunks
};
