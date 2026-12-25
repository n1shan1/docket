/**
 * Draws a QR code from a short web address, after ISO/IEC 18004. Byte mode, versions 1 to 10, error correction Q:
 * a quarter of the code may be dirty or torn, which suits a van.
 */
const SIZE = (version: number) => 17 + 4 * version;
/** For each version at level Q: check bytes in a block, then [blocks, data bytes in each] once or twice. */
const BLOCKS: [number, [number, number][]][] = [
  [13, [[1, 13]]], [22, [[1, 22]]], [18, [[2, 17]]], [26, [[2, 24]]], [18, [[2, 15], [2, 16]]],
  [24, [[4, 19]]], [18, [[2, 14], [4, 15]]], [22, [[4, 18], [2, 19]]], [20, [[4, 16], [4, 17]]], [24, [[6, 19], [2, 20]]],
];
const ALIGNMENT = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0, (_, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

// Numbers from 0 to 255 that multiply without carrying, as the check bytes need.
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = (x << 1) ^ (x & 128 ? 0x11d : 0); }
const times = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function checkBytes(data: number[], count: number): number[] {
  let generator = [1];
  for (let i = 0; i < count; i++) {
    const next = [...generator, 0];
    generator.forEach((g, j) => { next[j + 1] ^= times(g, EXP[i]); });
    generator = next;
  }
  const rest = [...data, ...Array<number>(count).fill(0)];
  for (let i = 0; i < data.length; i++) { const lead = rest[i]; generator.forEach((g, j) => { rest[i + j] ^= times(g, lead); }); }
  return rest.slice(data.length);
}

/** The data and check bytes, in the order in which they are drawn. */
function codewords(bytes: Uint8Array, version: number): number[] {
  const [checks, groups] = BLOCKS[version - 1];
  const capacity = groups.reduce((sum, [n, size]) => sum + n * size, 0);
  const bits = [[4, 4], [bytes.length, version < 10 ? 8 : 16], ...[...bytes].map((b) => [b, 8])].flatMap(([value, length]) => Array.from({ length }, (_, i) => (value >> (length - 1 - i)) & 1));
  bits.push(...Array<number>(Math.min(4, capacity * 8 - bits.length)).fill(0));
  while (bits.length % 8) bits.push(0);
  const data = Array.from({ length: bits.length / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((n, b) => n * 2 + b, 0));
  for (let i = 0; data.length < capacity; i++) data.push(i % 2 ? 0x11 : 0xec);
  let at = 0;
  const blocks = groups.flatMap(([n, size]) => Array.from({ length: n }, () => data.slice(at, (at += size))));
  const checked = blocks.map((b) => checkBytes(b, checks));
  const across = (rows: number[][]) => Array.from({ length: Math.max(...rows.map((r) => r.length)) }, (_, i) => rows.flatMap((r) => (i < r.length ? [r[i]] : []))).flat();
  return [...across(blocks), ...across(checked)];
}

/** The remainder that protects the format and version numbers. */
function protect(value: number, polynomial: number, bits: number): number {
  let rest = value << bits;
  for (let i = 31 - Math.clz32(rest); i >= bits; i--) if ((rest >> i) & 1) rest ^= polynomial << (i - bits);
  return (value << bits) | rest;
}

/** How hard a pattern is to read. Large areas of one color and lookalikes of the three corners count against it. */
function penalty(cells: boolean[][]): number {
  const n = cells.length, columns = cells.map((_, x) => cells.map((row) => row[x]));
  let points = 0, dark = 0;
  for (const line of [...cells, ...columns]) {
    let run = 0;
    line.forEach((c, i) => { run = i && c === line[i - 1] ? run + 1 : 1; points += run === 5 ? 3 : run > 5 ? 1 : 0; });
    const text = line.map(Number).join("");
    for (const corner of ["10111010000", "00001011101"]) for (let i = text.indexOf(corner); i >= 0; i = text.indexOf(corner, i + 1)) points += 40;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    dark += Number(cells[y][x]);
    if (y && x && cells[y][x] === cells[y - 1][x] && cells[y][x] === cells[y][x - 1] && cells[y][x] === cells[y - 1][x - 1]) points += 3;
  }
  return points + 10 * Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5);
}

/** Rows of cells, true for dark. The light border around it isn't included. */
export function qr(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const version = BLOCKS.findIndex(([, groups], i) => groups.reduce((sum, [n, size]) => sum + n * size, 0) >= bytes.length + (i < 9 ? 2 : 3)) + 1;
  if (!version) throw new Error("This address is too long for the code.");
  const n = SIZE(version);
  const cells: (boolean | undefined)[][] = Array.from({ length: n }, () => Array<boolean | undefined>(n));
  const put = (x: number, y: number, dark: boolean) => { if (x >= 0 && y >= 0 && x < n && y < n) cells[y][x] = dark; };

  for (let i = 0; i < n; i++) { put(i, 6, i % 2 === 0); put(6, i, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const ring = Math.max(Math.abs(x), Math.abs(y)); put(cx + x, cy + y, ring !== 2 && ring !== 4); }
  const centers = ALIGNMENT[version - 1];
  for (const cy of centers) for (const cx of centers) {
    if ((cx === 6 && cy === 6) || (cx === 6 && cy === n - 7) || (cx === n - 7 && cy === 6)) continue; // The corners are there already.
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) put(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  }
  const versionBits = version > 6 ? protect(version, 0x1f25, 12) : 0;
  if (version > 6) for (let i = 0; i < 18; i++) { const dark = !!((versionBits >> i) & 1), a = n - 11 + (i % 3), b = Math.floor(i / 3); put(a, b, dark); put(b, a, dark); }

  /** Level Q and the mask, written twice beside the corners. */
  const format = (mask: number) => {
    const bits = protect((3 << 3) | mask, 0x537, 10) ^ 0x5412, bit = (i: number) => !!((bits >> i) & 1);
    for (let i = 0; i < 15; i++) {
      put(8, i < 6 ? i : i < 8 ? i + 1 : n - 15 + i, bit(i));
      put(i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i, 8, bit(i));
    }
    put(8, n - 8, true);
  };
  format(0);

  const fixed = cells.map((row) => Array.from(row, (c) => c !== undefined));
  const stream = codewords(bytes, version);
  let at = 0;
  for (let right = n - 1; right > 0; right -= 2) {
    if (right === 6) right = 5; // The timing line takes this column.
    const up = ((n - 1 - right + (right < 6 ? 1 : 0)) / 2) % 2 === 0;
    for (let i = 0; i < n; i++) for (const x of [right, right - 1]) {
      const y = up ? n - 1 - i : i;
      if (fixed[y][x]) continue;
      cells[y][x] = !!((stream[at >> 3] >> (7 - (at & 7))) & 1);
      at++;
    }
  }

  let best: boolean[][] = [], least = Infinity;
  MASKS.forEach((mask, k) => {
    format(k);
    const tried = cells.map((row, y) => row.map((c, x) => (fixed[y][x] ? !!c : !!c !== mask(x, y))));
    const points = penalty(tried);
    if (points < least) { least = points; best = tried; }
  });
  return best;
}

/** One path for an SVG whose view box is the code's size plus a border of four cells, as the standard asks. */
export function qrPath(text: string): { size: number; d: string } {
  const cells = qr(text);
  let d = "";
  cells.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x]) { const from = x; while (row[x + 1]) x++; d += `M${from + 4} ${y + 4}h${x - from + 1}v1h-${x - from + 1}z`; } });
  return { size: cells.length + 8, d };
}
