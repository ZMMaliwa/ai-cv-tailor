import mammoth from "mammoth";

export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * PDF text extraction. pdf-parse is loaded only when a PDF is uploaded, so text
 * and DOCX CVs never depend on it. On serverless hosts (Vercel) pdf.js needs a
 * canvas implementation and an explicit worker: `pdf-parse/worker` provides
 * both, and importing it also makes Vercel bundle the native @napi-rs/canvas.
 */
async function pdfToText(buffer: Buffer): Promise<string> {
  const { CanvasFactory, getData } = await import("pdf-parse/worker");
  const { PDFParse } = await import("pdf-parse");
  PDFParse.setWorker(getData());
  const parser = new PDFParse({ data: buffer, CanvasFactory });
  try {
    return (await parser.getText()).text;
  } finally {
    await parser.destroy();
  }
}

/** Turn an uploaded CV (PDF, DOCX or TXT) into plain text. */
export async function fileToText(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new Error("File is larger than 5 MB");
  const buffer = Buffer.from(await file.arrayBuffer());
  const name = file.name.toLowerCase();

  if (name.endsWith(".pdf")) return pdfToText(buffer);
  if (name.endsWith(".docx")) return (await mammoth.extractRawText({ buffer })).value;
  if (name.endsWith(".txt") || name.endsWith(".md")) return buffer.toString("utf8");
  throw new Error("Unsupported file type. Upload a PDF, DOCX or TXT file.");
}
