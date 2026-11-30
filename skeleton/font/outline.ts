/**
 * Glyph outlines from pixel bitmaps: the boundary of the union of the ink
 * pixels as closed polygons on the pixel grid, ready for a TrueType `glyf`
 * table. Pure functions, no dependency.
 *
 * ## Coordinates
 * Points are grid corners in a y-up space (TrueType's): `x` is the column
 * edge (0 is the left edge of column 0), `y` is counted up from the bottom
 * edge of the last row, so the top edge of row `r` of an `h`-row bitmap is at
 * `y = h - r`. The encoder scales and shifts them to font units.
 *
 * ## Orientation and fill
 * Every boundary edge is directed with the ink on its right. An outer contour
 * therefore runs clockwise and a hole counter-clockwise, and the nonzero rule
 * (and the even-odd rule too) fills exactly the ink pixels: crossing any edge
 * steps the winding number between 0 (clear) and -1 (ink).
 *
 * ## Diagonal neighbours
 * Where two ink pixels touch only at a corner, the walk turns right (hugs the
 * ink), so they become separate shapes (ink is 4-connected). A walk that
 * still comes back to a corner it already passed (a notch whose opening is
 * one corner wide) is split there into two loops. Every contour is a simple
 * polygon: no point is repeated, no edge crosses another. Two contours may
 * share a corner point, never an edge.
 *
 * ## Output
 * Collinear points are merged, so every point is a corner. Each contour starts
 * at its top-most, then left-most point; contours are sorted by that point
 * (top to bottom, then left to right). The same bitmap always gives the same
 * contours.
 */

/** A corner of the pixel grid in the y-up space described above. */
export interface GridPoint {
  readonly x: number;
  readonly y: number;
}

/** One closed polygon: the last point connects back to the first. */
export type Contour = readonly GridPoint[];

/** One boundary edge of an ink pixel, a unit step on the grid. */
interface Edge {
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
}

/** True when the pixel at column `c`, row `r` (from the top) is ink; outside the bitmap is clear. */
function inkAt(rows: readonly string[], c: number, r: number): boolean {
  return rows[r]?.[c] === '#';
}

/**
 * Every boundary edge of the ink, directed with the ink on its right
 * (clockwise around each pixel in y-up space), in scan order: rows from the
 * top, columns from the left, then left, top, right, bottom edge.
 */
function boundaryEdges(rows: readonly string[]): Edge[] {
  const height = rows.length;
  const edges: Edge[] = [];
  for (let r = 0; r < height; r++) {
    const row = rows[r] ?? '';
    const bottom = height - r - 1;
    const top = height - r;
    for (let c = 0; c < row.length; c++) {
      if (!inkAt(rows, c, r)) continue;
      if (!inkAt(rows, c - 1, r)) edges.push({ x: c, y: bottom, dx: 0, dy: 1 });
      if (!inkAt(rows, c, r - 1)) edges.push({ x: c, y: top, dx: 1, dy: 0 });
      if (!inkAt(rows, c + 1, r)) edges.push({ x: c + 1, y: top, dx: 0, dy: -1 });
      if (!inkAt(rows, c, r + 1)) edges.push({ x: c + 1, y: bottom, dx: -1, dy: 0 });
    }
  }
  return edges;
}

/** A map key for a grid point. */
function key(x: number, y: number): string {
  return `${x},${y}`;
}

/**
 * The closed walks of the boundary: each edge is followed by an edge leaving
 * its end point, preferring a right turn, then straight on, then a left turn.
 * That choice pairs every incoming edge with exactly one outgoing edge, so the
 * walks partition the edges. Each walk is returned as its corner points.
 */
function walks(edges: readonly Edge[]): GridPoint[][] {
  const leaving = new Map<string, number[]>();
  edges.forEach((edge, index) => {
    const k = key(edge.x, edge.y);
    const list = leaving.get(k);
    if (list === undefined) leaving.set(k, [index]);
    else list.push(index);
  });

  const next = (edge: Edge): number => {
    const options = leaving.get(key(edge.x + edge.dx, edge.y + edge.dy)) ?? [];
    // Right turn of (dx, dy) in y-up space is (dy, -dx); left is (-dy, dx).
    const preferred: ReadonlyArray<readonly [number, number]> = [
      [edge.dy, -edge.dx],
      [edge.dx, edge.dy],
      [-edge.dy, edge.dx],
    ];
    for (const [dx, dy] of preferred) {
      const found = options.find((i) => edges[i]?.dx === dx && edges[i]?.dy === dy);
      if (found !== undefined) return found;
    }
    throw new Error(`outline: open boundary at ${key(edge.x + edge.dx, edge.y + edge.dy)}`);
  };

  const used = new Uint8Array(edges.length);
  const out: GridPoint[][] = [];
  for (let start = 0; start < edges.length; start++) {
    if (used[start] === 1) continue;
    const points: GridPoint[] = [];
    let index = start;
    while (used[index] !== 1) {
      used[index] = 1;
      const edge = edges[index] as Edge;
      points.push({ x: edge.x, y: edge.y });
      index = next(edge);
    }
    if (index !== start) throw new Error('outline: walk did not close');
    out.push(points);
  }
  return out;
}

/**
 * Split a closed walk into simple loops wherever it passes the same point
 * twice. Each loop keeps the walk's direction.
 */
function splitAtRepeats(walk: readonly GridPoint[]): GridPoint[][] {
  const loops: GridPoint[][] = [];
  const stack: GridPoint[] = [];
  const position = new Map<string, number>();
  for (const point of [...walk, walk[0] as GridPoint]) {
    const k = key(point.x, point.y);
    const seen = position.get(k);
    if (seen !== undefined) {
      const loop = stack.splice(seen);
      for (const p of loop) position.delete(key(p.x, p.y));
      loops.push(loop);
    }
    position.set(k, stack.length);
    stack.push(point);
  }
  // The walk closes on its first point, so the stack ends holding just that point.
  return loops;
}

/** The loop without the points where it goes straight on. */
function mergeCollinear(loop: readonly GridPoint[]): GridPoint[] {
  const n = loop.length;
  return loop.filter((point, i) => {
    const prev = loop[(i + n - 1) % n] as GridPoint;
    const next = loop[(i + 1) % n] as GridPoint;
    const ax = point.x - prev.x;
    const ay = point.y - prev.y;
    const bx = next.x - point.x;
    const by = next.y - point.y;
    return ax * by - ay * bx !== 0;
  });
}

/** -1, 0 or 1: `a` before `b` when it is higher, or as high and further left. */
function compareTopLeft(a: GridPoint, b: GridPoint): number {
  if (a.y !== b.y) return a.y > b.y ? -1 : 1;
  if (a.x !== b.x) return a.x < b.x ? -1 : 1;
  return 0;
}

/** The loop rotated to start at its top-most, then left-most point. */
function rotateToTopLeft(loop: readonly GridPoint[]): GridPoint[] {
  let best = 0;
  loop.forEach((point, i) => {
    if (compareTopLeft(point, loop[best] as GridPoint) < 0) best = i;
  });
  return [...loop.slice(best), ...loop.slice(0, best)];
}

/**
 * Twice the signed area of a contour (the shoelace sum): positive when it
 * runs counter-clockwise in y-up space (a hole), negative when clockwise (an
 * outer contour).
 */
export function signedArea2(contour: Contour): number {
  let sum = 0;
  contour.forEach((p, i) => {
    const q = contour[(i + 1) % contour.length] as GridPoint;
    sum += p.x * q.y - q.x * p.y;
  });
  return sum;
}

/**
 * The outline of a bitmap (`rows` of `#` ink and `.` clear, row 0 at the
 * top): outer contours clockwise, holes counter-clockwise, in the y-up grid
 * space. An empty bitmap gives no contours.
 */
export function traceOutline(rows: readonly string[]): Contour[] {
  const contours = walks(boundaryEdges(rows))
    .flatMap(splitAtRepeats)
    .map(mergeCollinear)
    .filter((loop) => loop.length >= 4)
    .map(rotateToTopLeft);
  contours.sort((a, b) => compareTopLeft(a[0] as GridPoint, b[0] as GridPoint) || signedArea2(a) - signedArea2(b));
  return contours.map((contour) => Object.freeze(contour.map((p) => Object.freeze({ x: p.x, y: p.y }))));
}
