/**
 * Minimal .zip / .xlsx reader.
 *
 * Just enough for the Bank of England yield-curve workbooks (a zip of .xlsx
 * files, each itself a zip of XML), so the app keeps its no-dependency
 * server. Stored and deflated entries only; no zip64, no encryption — neither
 * appears in those files.
 */
import { inflateRawSync } from "node:zlib";

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;

/**
 * Entries of a zip archive, by path. `pick` skips inflating entries the caller
 * does not need, which matters for the 12 MB BoE archive.
 */
export function unzip(buf: Buffer, pick: (name: string) => boolean = () => true): Map<string, Buffer> {
  // The end-of-central-directory record is 22 bytes plus an optional comment.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("zip: end of central directory not found");

  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map<string, Buffer>();

  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== CENTRAL) throw new Error("zip: corrupt central directory");
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;

    if (!pick(name)) continue;
    // The local header carries its own name/extra lengths, which can differ
    // from the central directory's.
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    if (method === 0) out.set(name, data);
    else if (method === 8) out.set(name, inflateRawSync(data));
  }
  return out;
}

export type Cell = string | number | null;

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&");
}

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? decodeXml(m[1]) : null;
}

/** Text of every <t> run inside a fragment — rich text splits one string into several. */
function textRuns(xml: string): string {
  let out = "";
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) out += decodeXml(m[1]);
  return out;
}

function columnIndex(ref: string): number {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, "")) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/**
 * One worksheet as a row-major grid (row 1 is index 0). Missing cells are
 * undefined, error cells are null, numbers stay numbers.
 */
export function readSheet(xlsx: Buffer, sheetName: string): Cell[][] {
  const files = unzip(xlsx);
  const text = (path: string) => files.get(path)?.toString("utf8") ?? "";

  const sheetTag = [...text("xl/workbook.xml").matchAll(/<sheet\s[^>]*>/g)]
    .map((m) => m[0])
    .find((tag) => attr(tag, "name") === sheetName);
  if (!sheetTag) throw new Error(`xlsx: no sheet "${sheetName}"`);
  const rid = attr(sheetTag, "r:id");

  const relTag = [...text("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\s[^>]*>/g)]
    .map((m) => m[0])
    .find((tag) => attr(tag, "Id") === rid);
  const target = relTag ? attr(relTag, "Target") : null;
  if (!target) throw new Error(`xlsx: sheet "${sheetName}" has no part`);
  const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;

  const shared = [...text("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    textRuns(m[1]),
  );

  const rows: Cell[][] = [];
  // Empty rows and cells are self-closing, so both patterns accept `/>`.
  for (const row of text(path).matchAll(/<row\s([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const r = Number(attr(` ${row[1]}`, "r"));
    if (!Number.isInteger(r) || r < 1) continue;
    const cells: Cell[] = [];
    for (const c of (row[2] ?? "").matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(` ${c[1]}`, "r");
      if (!ref) continue;
      const type = attr(` ${c[1]}`, "t");
      const inner = c[2] ?? "";
      const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
      let value: Cell;
      if (type === "s") value = v != null ? (shared[Number(v)] ?? null) : null;
      else if (type === "inlineStr") value = textRuns(inner);
      else if (type === "str") value = v != null ? decodeXml(v) : null;
      else if (type === "e") value = null;
      else if (v == null || v === "") continue;
      else value = Number(v);
      cells[columnIndex(ref)] = value;
    }
    rows[r - 1] = cells;
  }
  return rows;
}

/** Excel's 1900 date system, as an ISO day. */
export function excelSerialToIso(serial: number): string {
  return new Date(Date.UTC(1899, 11, 30) + Math.round(serial) * 86400_000).toISOString().slice(0, 10);
}
