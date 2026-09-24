import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { excelSerialToIso, readSheet, unzip } from "./xlsx";

/** A real zip archive: local headers, central directory, end record. */
function zip(files: Record<string, string | Buffer>, method: 0 | 8 = 8): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
    const data = method === 8 ? deflateRawSync(raw) : raw;
    const nameBuf = Buffer.from(name, "utf8");

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);

    offset += 30 + nameBuf.length + data.length;
  }
  const dir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

const WORKBOOK = `<workbook xmlns:r="r"><sheets>
<sheet name="info" sheetId="1" r:id="rId1"/>
<sheet name="3. spot, short end" sheetId="4" r:id="rId4"/>
</sheets></workbook>`;

const RELS = `<Relationships>
<Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId4" Type="worksheet" Target="worksheets/sheet4.xml"/>
</Relationships>`;

const SHARED = `<sst><si><t>years:</t></si><si><r><t>UK OIS </t></r><r><t>&amp; more</t></r></si></sst>`;

const SHEET = `<worksheet><sheetData>
<row r="1"><c r="B1" t="s"><v>1</v></c></row>
<row r="3" spans="1:3"/>
<row r="4"><c r="A4" t="s"><v>0</v></c><c r="B4" s="2"><v>8.3333333333333329E-2</v></c><c r="C4"><v>0.25</v></c></row>
<row r="5"><c r="A5" t="e"><v>#VALUE!</v></c><c r="B5" s="3"/></row>
<row r="6"><c r="A6" s="5"><v>46266</v></c><c r="B6"><v>3.7396</v></c><c r="C6" t="inlineStr"><is><t>n/a</t></is></c></row>
</sheetData></worksheet>`;

const XLSX = zip({
  "xl/workbook.xml": WORKBOOK,
  "xl/_rels/workbook.xml.rels": RELS,
  "xl/sharedStrings.xml": SHARED,
  "xl/worksheets/sheet1.xml": "<worksheet><sheetData/></worksheet>",
  "xl/worksheets/sheet4.xml": SHEET,
});

describe("unzip", () => {
  it("reads deflated and stored entries", () => {
    for (const method of [0, 8] as const) {
      const files = unzip(zip({ "a.txt": "hello", "b/c.txt": "world" }, method));
      expect(files.get("a.txt")?.toString()).toBe("hello");
      expect(files.get("b/c.txt")?.toString()).toBe("world");
    }
  });

  it("only inflates picked entries", () => {
    const files = unzip(zip({ "keep.xlsx": "x", "skip.xlsx": "y" }), (n) => n.startsWith("keep"));
    expect([...files.keys()]).toEqual(["keep.xlsx"]);
  });

  it("finds a zip nested in a zip, as the BoE ships them", () => {
    const outer = zip({ "OIS daily data current month.xlsx": XLSX });
    const inner = unzip(outer).get("OIS daily data current month.xlsx");
    expect(inner && readSheet(inner, "3. spot, short end")[5][1]).toBe(3.7396);
  });

  it("rejects something that is not a zip", () => {
    expect(() => unzip(Buffer.from("<html>blocked</html>"))).toThrow("zip");
  });
});

describe("readSheet", () => {
  const rows = readSheet(XLSX, "3. spot, short end");

  it("resolves the sheet by name through the workbook relationships", () => {
    expect(rows[0][1]).toBe("UK OIS & more");
  });

  it("keeps numbers, shared and inline strings, and nulls errors", () => {
    expect(rows[3]).toEqual(["years:", 8.3333333333333329e-2, 0.25]);
    expect(rows[4][0]).toBeNull();
    expect(rows[5]).toEqual([46266, 3.7396, "n/a"]);
  });

  it("does not let an empty row swallow the next one", () => {
    expect(rows[2]).toEqual([]);
    expect(rows[3][0]).toBe("years:");
  });

  it("names a missing sheet", () => {
    expect(() => readSheet(XLSX, "nope")).toThrow('no sheet "nope"');
  });
});

describe("excelSerialToIso", () => {
  it("uses the 1900 date system", () => {
    expect(excelSerialToIso(46266)).toBe("2026-09-01");
  });
});
