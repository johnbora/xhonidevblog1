// Sand for the homepage hourglass.
//
// Each bulb holds its sand as a grid of columns that stand upright in the
// room, not in the glass. A column runs from where it enters the bulb (its
// floor) to where it leaves it (its ceiling), and holds a depth of sand from
// the floor up. Dry sand at rest has one surface per bulb, so one depth per
// column describes it exactly, whatever the angle of the glass.
//
// Three things move the sand:
//   turn     the glass turns and the sand turns with it, as one body, by
//            friction against the glass;
//   slide    wherever the surface is steeper than the angle of repose, sand
//            slides to the lower column until it is not;
//   pour     sand leaves the upper bulb at its neck and lands in the lower
//            bulb straight below the other neck.
// The amount of sand in each bulb is kept exactly; any rounding in a turn is
// put back across the surface.

export interface GlassShape {
  /** Height of each neck above or below the waist. */
  neckY: number;
  /** Inner radius at the neck. */
  neckR: number;
  /** Height of each rim above or below the waist. */
  rimY: number;
  /** Inner radius at the rim. */
  rimR: number;
}

export interface SandGridOptions {
  /** Column width, in the same units as the glass. */
  cell: number;
  /** Half width of the grid across the turning plane; must hold the glass at any angle. */
  xMax: number;
  /** Half depth of the grid along the turning axis. */
  zMax: number;
  /** Angle of repose, radians. */
  repose: number;
}

export type Bulb = 0 | 1;

const EMPTY = -10;

export class SandGlass {
  readonly shape: GlassShape;
  readonly nx: number;
  readonly nz: number;
  readonly cell: number;
  readonly xMax: number;
  readonly zMax: number;
  readonly tanRepose: number;
  /** Bulb volume on this grid, at rest upright. */
  readonly bulbVolume: number;
  /** Angle of the glass, radians, counter-clockwise about the turning axis. */
  phi = 0;
  /** Sand depth per column, per bulb. Bulb 0 sits above the waist when the glass is upright. */
  readonly depth: [Float32Array, Float32Array];
  /** Column floor and ceiling per bulb; a column that misses the bulb has ceiling < floor. */
  readonly floor: [Float32Array, Float32Array];
  readonly ceil: [Float32Array, Float32Array];
  /** Recent movement per column, 0..1, for the shimmer of running sand. */
  readonly motion: [Float32Array, Float32Array];
  /** Sand held by each bulb, as a volume. */
  readonly mass: [number, number] = [0, 0];

  // The eight neighbours of a column; the first four share a side with it.
  // Sand crosses sides only, along the true slope of the surface measured
  // across the whole neighbourhood, so a crater comes out round. (Testing
  // each neighbour on its own leaves a polygon, and where its flat sides
  // meet the round glass the rim of the crater rises and falls.)
  private static readonly DI = [1, -1, 0, 0, 1, 1, -1, -1];
  private static readonly DK = [0, 0, 1, -1, 1, -1, 1, -1];
  private static readonly Q = 4;
  private readonly n: number;
  private readonly plan: Float32Array;
  private readonly flux: Float32Array;
  private readonly before: Float32Array;
  private readonly surfTmp: Float32Array;
  private readonly recvTmp: Float32Array;
  private readonly slope: number;
  /**
   * Columns the slide must look at: those that changed lately and their
   * neighbours. Sand at rest costs nothing to keep at rest.
   */
  private readonly wake: [Uint8Array, Uint8Array];
  private readonly wakeNext: Uint8Array;
  private readonly planned: Int32Array;

  constructor(shape: GlassShape, opts: SandGridOptions) {
    this.shape = shape;
    this.cell = opts.cell;
    this.nx = Math.ceil((2 * opts.xMax) / opts.cell);
    this.nz = Math.ceil((2 * opts.zMax) / opts.cell);
    this.xMax = (this.nx * opts.cell) / 2;
    this.zMax = (this.nz * opts.cell) / 2;
    this.tanRepose = Math.tan(opts.repose);
    this.slope = (shape.rimR - shape.neckR) / (shape.rimY - shape.neckY);
    this.n = this.nx * this.nz;
    const mk = () => new Float32Array(this.n);
    this.depth = [mk(), mk()];
    this.floor = [mk(), mk()];
    this.ceil = [mk(), mk()];
    this.motion = [mk(), mk()];
    this.flux = mk();
    this.plan = new Float32Array(this.n * SandGlass.Q);
    this.before = mk();
    this.surfTmp = mk();
    this.recvTmp = mk();
    this.wake = [new Uint8Array(this.n), new Uint8Array(this.n)];
    this.wakeNext = new Uint8Array(this.n);
    this.planned = new Int32Array(this.n);
    this.computeSpans();
    this.bulbVolume = this.capacity(0);
  }

  /** Centre of column (i, k). */
  colX(i: number) {
    return -this.xMax + (i + 0.5) * this.cell;
  }
  colZ(k: number) {
    return -this.zMax + (k + 0.5) * this.cell;
  }

  /** Where a bulb's neck is, in the room: x and height. */
  neckAt(b: Bulb) {
    const y = b === 0 ? this.shape.neckY : -this.shape.neckY;
    return { x: -y * Math.sin(this.phi), y: y * Math.cos(this.phi) };
  }

  /** The bulb that sits higher, and so pours, at the current angle. */
  upperBulb(): Bulb {
    return Math.cos(this.phi) >= 0 ? 0 : 1;
  }

  /** Total room for sand in a bulb at the current angle. */
  capacity(b: Bulb) {
    const fl = this.floor[b];
    const ce = this.ceil[b];
    let v = 0;
    for (let c = 0; c < this.n; c++) if (ce[c] > fl[c]) v += ce[c] - fl[c];
    return v * this.cell * this.cell;
  }

  /** Volume of sand in a bulb as the grid holds it now. */
  held(b: Bulb) {
    const d = this.depth[b];
    let v = 0;
    for (let c = 0; c < this.n; c++) v += d[c];
    return v * this.cell * this.cell;
  }

  /** Level a share of a full bulb into it, flat, with nothing in the other. */
  fill(b: Bulb, share: number) {
    const target = Math.max(0, Math.min(1, share)) * this.bulbVolume;
    this.depth[0].fill(0);
    this.depth[1].fill(0);
    this.mass[0] = 0;
    this.mass[1] = 0;
    this.mass[b] = target;
    const fl = this.floor[b];
    const ce = this.ceil[b];
    let lo = -2;
    let hi = 2;
    for (let it = 0; it < 60; it++) {
      const mid = (lo + hi) / 2;
      let v = 0;
      for (let c = 0; c < this.n; c++) if (ce[c] > fl[c]) v += Math.max(0, Math.min(mid, ce[c]) - fl[c]);
      if (v * this.cell * this.cell < target) lo = mid;
      else hi = mid;
    }
    const d = this.depth[b];
    for (let c = 0; c < this.n; c++) d[c] = ce[c] > fl[c] ? Math.max(0, Math.min(hi, ce[c]) - fl[c]) : 0;
    this.settleMass(b);
    this.wake[0].fill(1);
    this.wake[1].fill(1);
  }

  /** Height of the sand surface in a column, or of the floor where there is no sand; null outside the bulb. */
  surfaceAt(b: Bulb, x: number) {
    const i = Math.max(0, Math.min(this.nx - 1, Math.floor((x + this.xMax) / this.cell)));
    const k = Math.floor(this.nz / 2);
    const c = k * this.nx + i;
    if (this.ceil[b][c] <= this.floor[b][c]) return null;
    return this.floor[b][c] + this.depth[b][c];
  }

  /**
   * The glass looks the same after half a turn. Take the angle back by a
   * number of half turns; after an odd number the bulbs trade places.
   */
  rebase(halfTurns: number) {
    if (halfTurns === 0) return;
    this.phi -= halfTurns * Math.PI;
    if (Math.abs(halfTurns) % 2 === 1) {
      this.depth.reverse();
      this.floor.reverse();
      this.ceil.reverse();
      this.motion.reverse();
      this.mass.reverse();
      this.wake.reverse();
    }
  }

  /**
   * Turn the glass to a new angle. The sand turns with it as one body, in
   * steps small enough that the surface stays one surface.
   */
  turnTo(phi: number) {
    let left = phi - this.phi;
    while (Math.abs(left) > 1e-7) {
      const step = Math.max(-0.035, Math.min(0.035, left));
      this.turnStep(step);
      left -= step;
    }
  }

  private turnStep(delta: number) {
    const cosD = Math.cos(delta);
    const sinD = Math.sin(delta);
    const nx = this.nx;
    // Surfaces before the turn.
    const surf: [Float32Array, Float32Array] = [new Float32Array(this.n), new Float32Array(this.n)];
    for (const b of [0, 1] as Bulb[]) {
      const fl = this.floor[b];
      const ce = this.ceil[b];
      const d = this.depth[b];
      const s = surf[b];
      for (let c = 0; c < this.n; c++) s[c] = ce[c] > fl[c] ? fl[c] + d[c] : NaN;
    }
    this.phi += delta;
    this.computeSpans();
    const x0 = -this.xMax + 0.5 * this.cell;
    const inv = 1 / this.cell;
    for (const b of [0, 1] as Bulb[]) {
      if (this.mass[b] <= 0) continue;
      const fl = this.floor[b];
      const ce = this.ceil[b];
      const d = this.depth[b];
      const s = surf[b];
      for (let k = 0; k < this.nz; k++) {
        const row = k * nx;
        for (let i = 0; i < nx; i++) {
          const c = row + i;
          if (ce[c] <= fl[c]) {
            d[c] = 0;
            continue;
          }
          const x = this.colX(i);
          // Find the old surface point that the turn carries over this column.
          let t = fl[c];
          let ok = false;
          for (let it = 0; it < 3; it++) {
            const xo = x * cosD + t * sinD;
            const f = (xo - x0) * inv;
            const i0 = Math.floor(f);
            const w = f - i0;
            const a = i0 >= 0 && i0 < nx ? s[row + i0] : NaN;
            const bb = i0 + 1 >= 0 && i0 + 1 < nx ? s[row + i0 + 1] : NaN;
            let so: number;
            if (Number.isNaN(a) && Number.isNaN(bb)) {
              ok = false;
              break;
            } else if (Number.isNaN(a)) so = bb;
            else if (Number.isNaN(bb)) so = a;
            else so = a + (bb - a) * w;
            t = (so + x * sinD) / cosD;
            ok = true;
          }
          d[c] = ok ? Math.max(0, Math.min(ce[c] - fl[c], t - fl[c])) : 0;
          if (d[c] < 1e-6) d[c] = 0;
        }
      }
      this.settleMass(b);
      this.wake[b].fill(1);
    }
  }

  /**
   * Put the bulb's sand back to its true amount after rounding, by raising
   * or lowering the surface evenly where there is sand.
   */
  settleMass(b: Bulb) {
    const d = this.depth[b];
    const fl = this.floor[b];
    const ce = this.ceil[b];
    const area = this.cell * this.cell;
    const target = this.mass[b];
    for (let pass = 0; pass < 6; pass++) {
      const err = target - this.held(b);
      if (Math.abs(err) < 1e-9) return;
      let active = 0;
      for (let c = 0; c < this.n; c++) {
        if (ce[c] <= fl[c]) continue;
        const room = ce[c] - fl[c];
        if (err > 0 ? d[c] > 0 && d[c] < room : d[c] > 0) active++;
      }
      if (active === 0) {
        if (err < 0) return;
        // Sand but nowhere to put it: start at the lowest open column.
        let best = -1;
        let bestY = Infinity;
        for (let c = 0; c < this.n; c++) {
          if (ce[c] <= fl[c] || d[c] >= ce[c] - fl[c]) continue;
          const y = fl[c] + d[c];
          if (y < bestY) {
            bestY = y;
            best = c;
          }
        }
        if (best < 0) return;
        d[best] = Math.min(ce[best] - fl[best], d[best] + err / area);
        continue;
      }
      const step = err / (active * area);
      for (let c = 0; c < this.n; c++) {
        if (ce[c] <= fl[c]) continue;
        const room = ce[c] - fl[c];
        if (err > 0 ? d[c] > 0 && d[c] < room : d[c] > 0) d[c] = Math.max(0, Math.min(room, d[c] + step));
      }
    }
  }

  /**
   * Let the sand slide. Where the surface drops faster than the angle of
   * repose from one column to the next, sand moves downhill, shared among
   * the lower neighbours by how far each is past the angle. Returns true
   * when any sand moved.
   */
  slide(iterations: number, rate: number) {
    let movedAny = false;
    const nx = this.nx;
    const nz = this.nz;
    const n = this.n;
    const cell = this.cell;
    const tan = this.tanRepose;
    const di = SandGlass.DI;
    const dk = SandGlass.DK;
    const Q = SandGlass.Q;
    const off = Int32Array.from(di, (v, q) => dk[q] * nx + v);
    // Across a side in x the cross slope is measured in z, and the other way.
    const perp = Int32Array.from([nx, nx, 1, 1]);
    const inv = 1 / cell;
    // Share of the excess drop moved per pass. A quarter is the most that
    // four sides can carry at once without a spike overshooting into a pit;
    // past it the sand rings, spreads and lies down flat.
    const kappa = 0.25 * Math.min(1, rate);
    const plan = this.plan;
    // Height of each column as a taker of sand: NaN where it cannot take
    // any (outside the glass, or full), so every test against it fails.
    const recv = this.recvTmp;
    const excess = new Float64Array(Q);
    for (const b of [0, 1] as Bulb[]) {
      if (this.mass[b] <= 0) continue;
      const d = this.depth[b];
      const fl = this.floor[b];
      const ce = this.ceil[b];
      const surf = this.surfTmp;
      const flux = this.flux;
      const wk = this.wake[b];
      const nxt = this.wakeNext;
      const planned = this.planned;
      this.before.set(d);
      for (let it = 0; it < iterations; it++) {
        for (let c = 0; c < n; c++) {
          const room = ce[c] - fl[c];
          surf[c] = room > 0 ? fl[c] + d[c] : NaN;
          recv[c] = room > 0 && d[c] < room - 1e-7 ? surf[c] : NaN;
        }
        flux.fill(0);
        let any = false;
        let np = 0;
        // Plan the moves from each column.
        for (let k = 2; k < nz - 2; k++) {
          for (let i = 2; i < nx - 2; i++) {
            const c = k * nx + i;
            if (!wk[c] || d[c] <= 0) continue;
            const h = surf[c];
            let total = 0;
            for (let q = 0; q < Q; q++) {
              excess[q] = 0;
              const cn = c + off[q];
              const hn = recv[cn];
              if (!(hn < h)) continue;
              const along = (h - hn) * inv;
              const po = perp[q];
              const across =
                (this.sideHeight(surf, d, c + po, h) -
                  this.sideHeight(surf, d, c - po, h) +
                  this.sideHeight(surf, d, cn + po, hn) -
                  this.sideHeight(surf, d, cn - po, hn)) *
                0.25 *
                inv;
              const g = Math.sqrt(along * along + across * across);
              if (g <= tan + 1e-6) continue;
              const m = kappa * (g - tan) * (along / g) * cell;
              excess[q] = m;
              total += m;
            }
            if (total <= 1e-9) continue;
            any = true;
            planned[np++] = c;
            const scale = total > d[c] ? d[c] / total : 1;
            for (let q = 0; q < Q; q++) {
              if (excess[q] <= 0) continue;
              const m = excess[q] * scale;
              plan[c * Q + q] = m;
              flux[c] -= m;
              flux[c + off[q]] += m;
            }
          }
        }
        if (!any) {
          wk.fill(0);
          break;
        }
        movedAny = true;
        // Carry them out. A column offered more than it has room for
        // sends the surplus back to its givers.
        for (let c = 0; c < n; c++) {
          if (flux[c] === 0) continue;
          d[c] = Math.max(0, d[c] + flux[c]);
        }
        for (let c = 0; c < n; c++) {
          const room = ce[c] - fl[c];
          if (room > 0 && d[c] > room) {
            const over = d[c] - room;
            d[c] = room;
            // Back to the givers, in proportion.
            let given = 0;
            for (let q = 0; q < Q; q++) {
              const src = c - off[q];
              if (src >= 0 && src < n) given += plan[src * Q + q];
            }
            if (given > 0) {
              for (let q = 0; q < Q; q++) {
                const src = c - off[q];
                if (src >= 0 && src < n && plan[src * Q + q] > 0) d[src] += (over * plan[src * Q + q]) / given;
              }
            }
          }
        }
        for (let j = 0; j < np; j++) plan.fill(0, planned[j] * Q, planned[j] * Q + Q);
        // Next time look only where something changed, and next to it.
        nxt.fill(0);
        for (let c = 0; c < n; c++) {
          if (flux[c] === 0) continue;
          nxt[c] = 1;
          for (let q = 0; q < 8; q++) {
            const cn = c + dk[q] * nx + di[q];
            if (cn >= 0 && cn < n) nxt[cn] = 1;
          }
        }
        wk.set(nxt);
      }
      this.settleMass(b);
      const mo = this.motion[b];
      for (let c = 0; c < n; c++) {
        const moved = Math.abs(d[c] - this.before[c]) / cell;
        mo[c] = Math.min(1, mo[c] * 0.9 + moved * 6);
      }
    }
    return movedAny;
  }

  /** Can sand leave this bulb at its neck now: is the neck under the sand? */
  neckCovered(b: Bulb) {
    const neck = this.neckAt(b);
    const r = this.shape.neckR;
    const k0 = Math.floor(this.nz / 2);
    const fl = this.floor[b];
    const ce = this.ceil[b];
    const d = this.depth[b];
    let best = -Infinity;
    for (let k = k0 - 4; k <= k0 + 3; k++) {
      if (k < 0 || k >= this.nz) continue;
      for (let i = 0; i < this.nx; i++) {
        const dx = this.colX(i) - neck.x;
        const dz = this.colZ(k);
        if (dx * dx + dz * dz > r * r) continue;
        const c = k * this.nx + i;
        if (ce[c] <= fl[c] || d[c] <= 0) continue;
        best = Math.max(best, fl[c] + d[c]);
      }
    }
    return best > neck.y + 0.002;
  }

  /**
   * Pour: take sand from the bulb at its neck and drop it in the other bulb
   * straight below that bulb's neck. Returns the volume moved.
   */
  pour(from: Bulb, volume: number) {
    if (volume <= 0 || this.mass[from] <= 0) return 0;
    const to: Bulb = from === 0 ? 1 : 0;
    const take = Math.min(volume, this.mass[from]);
    let moved = this.takeNear(from, this.neckAt(from).x, take, this.shape.neckR * 0.6);
    if (this.mass[from] - moved < 1e-7 || this.held(from) < 1e-7) {
      // The last grains: whatever rounding left behind goes with them.
      moved = this.mass[from];
      this.depth[from].fill(0);
    }
    this.mass[from] -= moved;
    if (this.mass[from] < 1e-12) this.mass[from] = 0;
    this.mass[to] += moved;
    this.dropAt(to, this.neckAt(to).x, moved, this.cell * 0.9);
    return moved;
  }

  private takeNear(b: Bulb, x: number, volume: number, sigma: number) {
    const d = this.depth[b];
    const area = this.cell * this.cell;
    let left = volume / area;
    // First from the columns over the neck, weighted to the middle.
    const w = this.flux;
    w.fill(0);
    let sum = 0;
    const k0 = Math.floor(this.nz / 2);
    const reach = Math.ceil((3 * sigma) / this.cell) + 1;
    for (let k = k0 - reach; k <= k0 + reach; k++) {
      if (k < 0 || k >= this.nz) continue;
      for (let i = 0; i < this.nx; i++) {
        const dx = this.colX(i) - x;
        const dz = this.colZ(k);
        const r2 = dx * dx + dz * dz;
        if (r2 > 9 * sigma * sigma) continue;
        const c = k * this.nx + i;
        if (d[c] <= 0) continue;
        const ww = Math.exp(-r2 / (2 * sigma * sigma));
        w[c] = ww;
        sum += ww;
      }
    }
    if (sum > 0) {
      const want = left;
      for (let c = 0; c < this.n; c++) {
        if (w[c] <= 0) continue;
        const m = Math.min(d[c], (want * w[c]) / sum);
        d[c] -= m;
        left -= m;
        this.wakeAround(b, c);
      }
    }
    // Whatever the neck could not give comes from the lowest sand; the
    // slide brings the rest down to the neck in the frames that follow.
    for (let guard = 0; left > 1e-9 && guard < 8; guard++) {
      let total = 0;
      for (let c = 0; c < this.n; c++) total += d[c];
      if (total <= 0) break;
      const f = Math.min(1, left / total);
      this.wake[b].fill(1);
      for (let c = 0; c < this.n; c++) {
        const m = d[c] * f;
        d[c] -= m;
        left -= m;
      }
    }
    return volume - Math.max(0, left) * area;
  }

  private dropAt(b: Bulb, x: number, volume: number, sigma: number) {
    const d = this.depth[b];
    const fl = this.floor[b];
    const ce = this.ceil[b];
    const area = this.cell * this.cell;
    let left = volume / area;
    const k0 = Math.floor(this.nz / 2);
    for (let grow = 1; grow <= 6 && left > 1e-9; grow++) {
      const s = sigma * grow;
      const reach = Math.ceil((3 * s) / this.cell) + 1;
      let sum = 0;
      const w = this.flux;
      w.fill(0);
      for (let k = k0 - reach; k <= k0 + reach; k++) {
        if (k < 0 || k >= this.nz) continue;
        for (let i = 0; i < this.nx; i++) {
          const c = k * this.nx + i;
          if (ce[c] <= fl[c] || d[c] >= ce[c] - fl[c]) continue;
          const dx = this.colX(i) - x;
          const dz = this.colZ(k);
          const r2 = dx * dx + dz * dz;
          if (r2 > 9 * s * s) continue;
          const ww = Math.exp(-r2 / (2 * s * s));
          w[c] = ww;
          sum += ww;
        }
      }
      if (sum <= 0) continue;
      const want = left;
      for (let c = 0; c < this.n; c++) {
        if (w[c] <= 0) continue;
        const m = Math.min(ce[c] - fl[c] - d[c], (want * w[c]) / sum);
        d[c] += m;
        left -= m;
        this.wakeAround(b, c);
      }
    }
    if (left > 1e-9) {
      this.settleMass(b);
      this.wake[b].fill(1);
    }
  }

  /**
   * Height of a neighbour for measuring the cross slope. The glass is a
   * mirror: a column outside it, or bare glass above the sand, reads as
   * level with the sand beside it.
   */
  private sideHeight(surf: Float32Array, d: Float32Array, m: number, ref: number) {
    const v = surf[m];
    return v === v && (d[m] > 0 || v < ref) ? v : ref;
  }

  /** Mark a column and its neighbours for the next slide. */
  private wakeAround(b: Bulb, c: number) {
    const wk = this.wake[b];
    wk[c] = 1;
    for (let q = 0; q < 8; q++) {
      const cn = c + SandGlass.DK[q] * this.nx + SandGlass.DI[q];
      if (cn >= 0 && cn < this.n) wk[cn] = 1;
    }
  }

  /**
   * Surfaces for drawing, two per column (one per bulb), into a buffer of
   * 4 floats per column: surface 0, surface 1, motion 0, motion 1. A column
   * with no sand reports a surface that joins its neighbours smoothly at the
   * glass; a column outside the bulb copies its nearest neighbour.
   */
  writeSurfaces(out: Float32Array) {
    const nx = this.nx;
    const nz = this.nz;
    for (const b of [0, 1] as Bulb[]) {
      const fl = this.floor[b];
      const ce = this.ceil[b];
      const d = this.depth[b];
      const s = this.surfTmp;
      const has = this.mass[b] > 0;
      // A film thinner than a third of a column on glass steeper than the
      // angle of repose is left out of the picture: there it breaks up into
      // ragged flecks. It still counts as sand, and shows once it gathers.
      // On a gentle floor every film shows, so a thin sheet has no holes.
      const film = this.cell / 3;
      const steep = 2 * this.cell * this.tanRepose;
      for (let c = 0; c < this.n; c++) {
        s[c] = NaN;
        if (ce[c] <= fl[c] || d[c] <= 0) continue;
        if (d[c] < film) {
          const k = Math.floor(c / nx);
          const i = c - k * nx;
          const fx = i > 0 && i < nx - 1 ? Math.abs(fl[c + 1] - fl[c - 1]) : 0;
          const fz = k > 0 && k < nz - 1 ? Math.abs(fl[c + nx] - fl[c - nx]) : 0;
          if (Math.hypot(fx, fz) > steep) continue;
        }
        s[c] = fl[c] + d[c];
      }
      for (let k = 0; k < nz; k++) {
        for (let i = 0; i < nx; i++) {
          const c = k * nx + i;
          let v: number;
          if (!has) v = EMPTY;
          else if (!Number.isNaN(s[c])) v = s[c];
          else {
            // Empty: meet the nearest sand at the glass, or lie on the floor.
            let near = -Infinity;
            for (let dk = -1; dk <= 1; dk++) {
              for (let dii = -1; dii <= 1; dii++) {
                const ii = i + dii;
                const kk = k + dk;
                if (ii < 0 || ii >= nx || kk < 0 || kk >= nz) continue;
                const sn = s[kk * nx + ii];
                if (!Number.isNaN(sn) && sn > near) near = sn;
              }
            }
            if (ce[c] > fl[c]) v = near > -Infinity ? Math.min(fl[c], near) : fl[c] - this.cell;
            else v = near > -Infinity ? near : EMPTY;
          }
          out[c * 4 + b] = v;
          out[c * 4 + 2 + b] = this.motion[b][c];
        }
      }
      // A light blur for drawing only: rounds off the corners the grid
      // leaves on a heap without moving any sand.
      const raw = this.surfTmp;
      for (let c = 0; c < this.n; c++) raw[c] = out[c * 4 + b];
      for (let k = 1; k < nz - 1; k++) {
        for (let i = 1; i < nx - 1; i++) {
          const c = k * nx + i;
          if (raw[c] <= EMPTY + 1) continue;
          let sum = 0;
          let w = 0;
          for (let dk = -1; dk <= 1; dk++) {
            for (let dii = -1; dii <= 1; dii++) {
              const v = raw[c + dk * nx + dii];
              if (v <= EMPTY + 1) continue;
              const ww = (dk === 0 ? 2 : 1) * (dii === 0 ? 2 : 1);
              sum += v * ww;
              w += ww;
            }
          }
          out[c * 4 + b] = sum / w;
        }
      }
    }
  }

  /** Floor and ceiling of every column for both bulbs at the current angle. */
  private computeSpans() {
    const { neckY, neckR, rimY } = this.shape;
    const k = this.slope;
    for (const b of [0, 1] as Bulb[]) {
      // Bulb 1 is bulb 0 turned half a turn.
      const ang = this.phi + (b === 0 ? 0 : Math.PI);
      const cosP = Math.cos(ang);
      const sinP = Math.sin(ang);
      const fl = this.floor[b];
      const ce = this.ceil[b];
      for (let kk = 0; kk < this.nz; kk++) {
        const z = this.colZ(kk);
        for (let i = 0; i < this.nx; i++) {
          const c = kk * this.nx + i;
          const x = this.colX(i);
          // The upright line (x, t, z) in the glass's own frame.
          const al = x * cosP;
          const be = sinP;
          const ga = -x * sinP;
          const de = cosP;
          // Between the neck and the rim along the glass.
          let t0 = -Infinity;
          let t1 = Infinity;
          if (Math.abs(de) < 1e-9) {
            if (ga < neckY || ga > rimY) {
              fl[c] = 1;
              ce[c] = 0;
              continue;
            }
          } else {
            const ta = (neckY - ga) / de;
            const tb = (rimY - ga) / de;
            t0 = Math.min(ta, tb);
            t1 = Math.max(ta, tb);
          }
          // Inside the cone: (al + be t)^2 + z^2 <= (u + v t)^2.
          const u = neckR + k * (ga - neckY);
          const v = k * de;
          const a2 = be * be - v * v;
          const a1 = 2 * (al * be - u * v);
          const a0 = al * al + z * z - u * u;
          let lo = t0;
          let hi = t1;
          if (Math.abs(a2) < 1e-9) {
            if (Math.abs(a1) < 1e-12) {
              if (a0 > 0) {
                lo = 1;
                hi = 0;
              }
            } else {
              const r = -a0 / a1;
              if (a1 > 0) hi = Math.min(hi, r);
              else lo = Math.max(lo, r);
            }
          } else {
            const disc = a1 * a1 - 4 * a2 * a0;
            if (disc < 0) {
              if (a2 > 0) {
                lo = 1;
                hi = 0;
              }
            } else {
              const sq = Math.sqrt(disc);
              const r1 = (-a1 - sq) / (2 * a2);
              const r2 = (-a1 + sq) / (2 * a2);
              const ra = Math.min(r1, r2);
              const rb = Math.max(r1, r2);
              if (a2 > 0) {
                lo = Math.max(lo, ra);
                hi = Math.min(hi, rb);
              } else {
                // Two pieces; the slab keeps the one on the right side of the apex.
                const loA = lo;
                const hiA = Math.min(hi, ra);
                const loB = Math.max(lo, rb);
                const hiB = hi;
                if (hiA - loA >= hiB - loB) {
                  lo = loA;
                  hi = hiA;
                } else {
                  lo = loB;
                  hi = hiB;
                }
              }
            }
          }
          if (hi - lo < 1e-6) {
            fl[c] = 1;
            ce[c] = 0;
          } else {
            fl[c] = lo;
            ce[c] = hi;
          }
        }
      }
    }
  }
}
