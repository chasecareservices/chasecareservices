import { describe, expect, it } from "vitest";
import { canEditInDashboard, editedName, previewKind } from "./preview";

describe("previewKind", () => {
  it("recognises each kind", () => {
    expect(previewKind("application/pdf")).toBe("pdf");
    expect(previewKind("image/png")).toBe("image");
    expect(previewKind("application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toBe("word");
    expect(previewKind("text/plain")).toBe("text");
  });
  it("falls back to the file name", () => {
    expect(previewKind("application/octet-stream", "Care plan.DOCX")).toBe("word");
    expect(previewKind("", "scan.jpg")).toBe("image");
  });
  it("downloads what browsers can't show", () => {
    expect(previewKind("image/heic", "photo.heic")).toBe("none");
    expect(previewKind("application/msword", "old.doc")).toBe("none");
    expect(previewKind("application/vnd.ms-excel", "sheet.xls")).toBe("none");
  });
});

describe("editing", () => {
  it("only Word and text files are edited in the dashboard", () => {
    expect(canEditInDashboard("word")).toBe(true);
    expect(canEditInDashboard("text")).toBe(true);
    expect(canEditInDashboard("pdf")).toBe(false);
  });
  it("keeps the name with the right ending", () => {
    expect(editedName("Care plan.docx", "word")).toBe("Care plan.docx");
    expect(editedName("Notes", "text")).toBe("Notes.txt");
  });
});
