import { describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { toCSV, toXLSX, type Table } from "@/lib/tabular";

const table: Table = {
  columns: [{ key: "name", label: "Cliente" }, { key: "total", label: "Total", type: "money" }, { key: "d", label: "Fecha", type: "date" }],
  rows: [
    { name: "=HYPERLINK(\"http://x\")", total: "1500.555", d: new Date("2026-03-01T15:00:00Z") },
    { name: "Pérez, \"Juan\"", total: 10, d: null },
  ],
};

describe("exportaciones", () => {
  it("CSV con BOM, comillas escapadas y sin inyección de fórmulas", () => {
    const csv = toCSV(table);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain('"Pérez, ""Juan"""');
    expect(csv).toContain("1500.56");
    expect(csv).toContain("2026-03-01");
  });
  it("XLSX es un paquete OOXML válido con los datos", () => {
    const files = unzipSync(toXLSX(table, "Prueba"));
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["[Content_Types].xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml", "xl/styles.xml"]));
    const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain("Cliente");
    expect(sheet).toContain("&apos;=HYPERLINK");
    expect(sheet).not.toContain("<script");
  });
});
