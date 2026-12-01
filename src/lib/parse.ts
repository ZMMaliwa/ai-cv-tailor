import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";

export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

/** Turn an uploaded CV (PDF, DOCX or TXT) into plain text. */
export async function fileToText(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new Error("File is larger than 5 MB");
  const buffer = Buffer.from(await file.arrayBuffer());
  const name = file.name.toLowerCase();

  if (name.endsWith(".pdf")) {
    const parser = new PDFParse({ data: buffer });
    try {
      return (await parser.getText()).text;
    } finally {
      await parser.destroy();
    }
  }
  if (name.endsWith(".docx")) {
    return (await mammoth.extractRawText({ buffer })).value;
  }
  if (name.endsWith(".txt") || name.endsWith(".md")) {
    return buffer.toString("utf8");
  }
  throw new Error("Unsupported file type. Upload a PDF, DOCX or TXT file.");
}
