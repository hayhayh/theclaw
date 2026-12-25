import * as CANNON from 'cannon-es';

// Gauss-Seidel solver with real Coulomb friction, plus flattened storage so it costs less than the stock one.
//
// The stock solver bounds each friction row by mu * g * reducedMass, applied as an impulse per step. That
// ignores how hard the surfaces are pressed together and is about 1/dt (120x) too strong.
// Here each pair of tangent rows is limited to a disc of radius mu * (current normal impulse of its contact).
//
// Rows that are not tagged as friction follow the stock update exactly (same order, SPOOK terms, clamps,
// cold start and tolerance test). Friction rows are solved after the others so that they see fresh normal impulses.

const STRIDE = 24; // per row: J (12) then invM * J^T (12), as [linA, angA, linB, angB]

export class CoulombSolver extends CANNON.GSSolver {
  constructor() {
    super();
    this.capacity = 0;
    this.rows = [];
  }

  reserve(nRows, nBodies) {
    if (nRows > this.capacity) {
      const cap = Math.max(64, nRows * 2);
      this.capacity = cap;
      this.J = new Float64Array(cap * STRIDE);
      this.B = new Float64Array(cap);
      this.invC = new Float64Array(cap);
      this.eps = new Float64Array(cap);
      this.lambda = new Float64Array(cap);
      this.lo = new Float64Array(cap);
      this.hi = new Float64Array(cap);
      this.mu = new Float64Array(cap);
      this.a = new Int32Array(cap);
      this.b = new Int32Array(cap);
      this.normalRow = new Int32Array(cap);
    }
    if (!this.V || this.V.length < nBodies * 6) this.V = new Float64Array(nBodies * 12);
  }

  solve(dt, world) {
    const equations = this.equations;
    const n = equations.length;
    if (n === 0) return 0;
    const bodies = world.bodies;
    this.reserve(n, bodies.length);
    const { J, B, invC, eps, lambda, lo, hi, mu, a, b, normalRow, V, rows } = this;

    for (let i = 0; i < bodies.length; i++) {
      bodies[i].updateSolveMassProperties();
      bodies[i].solverSlot = i;
    }
    V.fill(0, 0, bodies.length * 6);

    // Non-friction rows first, in stock order, then the friction pairs.
    rows.length = 0;
    for (let i = 0; i < n; i++) if (!equations[i].frictionNormal) rows.push(equations[i]);
    const firstFriction = rows.length;
    for (let i = 0; i < n; i++) if (equations[i].frictionNormal) rows.push(equations[i]);

    for (let r = 0; r < n; r++) {
      const eq = rows[r];
      const bi = eq.bi;
      const bj = eq.bj;
      eq.solverRow = r;
      lambda[r] = 0;
      B[r] = eq.computeB(dt); // also fills the jacobians
      a[r] = bi.solverSlot * 6;
      b[r] = bj.solverSlot * 6;
      eps[r] = eq.eps;
      lo[r] = eq.minForce;
      hi[r] = eq.maxForce;
      const c = writeSide(J, r * STRIDE, eq.jacobianElementA, bi) + writeSide(J, r * STRIDE + 6, eq.jacobianElementB, bj);
      invC[r] = 1 / (c + eq.eps);
      if (r >= firstFriction) {
        // A contact that was disabled after its friction rows were made is not in the list: then no friction.
        const row = eq.frictionNormal.solverRow;
        normalRow[r] = row < firstFriction && rows[row] === eq.frictionNormal ? row : -1;
        mu[r] = eq.frictionMu;
      }
    }

    const tolSquared = this.tolerance * this.tolerance;
    let iter = 0;
    for (; iter < this.iterations; iter++) {
      let total = 0;
      for (let r = 0; r < firstFriction; r++) {
        const old = lambda[r];
        let next = old + invC[r] * (B[r] - rowVelocity(J, V, r * STRIDE, a[r], b[r]) - eps[r] * old);
        if (next < lo[r]) next = lo[r];
        else if (next > hi[r]) next = hi[r];
        const d = next - old;
        if (d === 0) continue;
        lambda[r] = next;
        total += d < 0 ? -d : d;
        applyRow(J, V, r * STRIDE, a[r], b[r], d);
      }
      for (let r = firstFriction; r + 1 < n; r += 2) {
        const s = r + 1;
        const nr = normalRow[r];
        const limit = nr < 0 ? 0 : mu[r] * Math.max(0, lambda[nr]);
        const old1 = lambda[r];
        const old2 = lambda[s];
        if (limit === 0 && old1 === 0 && old2 === 0) continue;
        let l1 = old1 + invC[r] * (B[r] - rowVelocity(J, V, r * STRIDE, a[r], b[r]) - eps[r] * old1);
        let l2 = old2 + invC[s] * (B[s] - rowVelocity(J, V, s * STRIDE, a[s], b[s]) - eps[s] * old2);
        const len2 = l1 * l1 + l2 * l2;
        if (len2 > limit * limit) {
          const k = limit / Math.sqrt(len2);
          l1 *= k;
          l2 *= k;
        }
        const d1 = l1 - old1;
        const d2 = l2 - old2;
        lambda[r] = l1;
        lambda[s] = l2;
        total += Math.abs(d1) + Math.abs(d2);
        applyRow(J, V, r * STRIDE, a[r], b[r], d1);
        applyRow(J, V, s * STRIDE, a[s], b[s], d2);
      }
      if (total * total < tolSquared) break;
    }

    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i];
      const o = i * 6;
      body.vlambda.set(V[o], V[o + 1], V[o + 2]);
      body.wlambda.set(V[o + 3], V[o + 4], V[o + 5]);
      body.velocity.vadd(body.vlambda, body.velocity);
      body.angularVelocity.vadd(body.wlambda, body.angularVelocity);
    }
    const invDt = 1 / dt;
    for (let r = 0; r < n; r++) rows[r].multiplier = lambda[r] * invDt;
    return iter;
  }
}

const tmp = new CANNON.Vec3();

// Stores one body's half of a row and returns its share of J * invM * J^T.
// A direction locked by linearFactor or angularFactor counts as immovable (the stock solver only finds out at the end).
// As in the stock solver, linear jacobians are taken as unit length (or zero, for rotational rows) in the mass term.
function writeSide(J, o, el, body) {
  const s = el.spatial;
  const q = el.rotational;
  const m = body.invMassSolve;
  const lf = body.linearFactor;
  const af = body.angularFactor;
  body.invInertiaWorldSolve.vmult(q, tmp);
  J[o] = s.x;
  J[o + 1] = s.y;
  J[o + 2] = s.z;
  J[o + 3] = q.x;
  J[o + 4] = q.y;
  J[o + 5] = q.z;
  J[o + 12] = m * s.x * lf.x;
  J[o + 13] = m * s.y * lf.y;
  J[o + 14] = m * s.z * lf.z;
  J[o + 15] = tmp.x * af.x;
  J[o + 16] = tmp.y * af.y;
  J[o + 17] = tmp.z * af.z;
  const locked = (1 - lf.x) * s.x * s.x + (1 - lf.y) * s.y * s.y + (1 - lf.z) * s.z * s.z;
  return m * (1 - locked) + J[o + 15] * q.x + J[o + 16] * q.y + J[o + 17] * q.z;
}

function rowVelocity(J, V, o, a, b) {
  return (
    J[o] * V[a] + J[o + 1] * V[a + 1] + J[o + 2] * V[a + 2] +
    J[o + 3] * V[a + 3] + J[o + 4] * V[a + 4] + J[o + 5] * V[a + 5] +
    J[o + 6] * V[b] + J[o + 7] * V[b + 1] + J[o + 8] * V[b + 2] +
    J[o + 9] * V[b + 3] + J[o + 10] * V[b + 4] + J[o + 11] * V[b + 5]
  );
}

function applyRow(J, V, o, a, b, d) {
  V[a] += J[o + 12] * d;
  V[a + 1] += J[o + 13] * d;
  V[a + 2] += J[o + 14] * d;
  V[a + 3] += J[o + 15] * d;
  V[a + 4] += J[o + 16] * d;
  V[a + 5] += J[o + 17] * d;
  V[b] += J[o + 18] * d;
  V[b + 1] += J[o + 19] * d;
  V[b + 2] += J[o + 20] * d;
  V[b + 3] += J[o + 21] * d;
  V[b + 4] += J[o + 22] * d;
  V[b + 5] += J[o + 23] * d;
}

/** Gives a cannon-es world Coulomb friction. Keeps the iteration count and tolerance already set on it. */
export function installCoulombFriction(world) {
  const solver = new CoulombSolver();
  solver.iterations = world.solver.iterations;
  solver.tolerance = world.solver.tolerance;
  world.solver = solver;

  // Averaged friction would tie one friction pair to a single contact's normal force.
  const np = world.narrowphase;
  np.enableFrictionReduction = false;
  const create = np.createFrictionEquationsFromContact.bind(np);
  np.createFrictionEquationsFromContact = (contact, out) => {
    const start = out.length;
    const made = create(contact, out);
    for (let i = start; i < out.length; i++) {
      out[i].frictionNormal = contact;
      out[i].frictionMu = np.currentContactMaterial.friction;
    }
    return made;
  };
  return solver;
}

const boxInv = new CANNON.Quaternion();
const local = new CANNON.Vec3();
const nearest = new CANNON.Vec3();
const normal = new CANNON.Vec3();
const AXES = ['x', 'y', 'z'];

/**
 * Sphere against box by the closest point of the box.
 * The stock test takes the first box corner it finds inside the sphere before it looks at the edges. For a big
 * plush sphere on a thin arm blade that is often a corner on the far side: the contact is then too shallow and
 * points the wrong way, and the blade sinks in.
 */
export function installSphereBoxContact(world) {
  const np = world.narrowphase;
  np.sphereBox = function sphereBox(si, sj, xi, xj, qi, qj, bi, bj, rsi, rsj, justTest) {
    const h = sj.halfExtents;
    const R = si.radius;
    qj.inverse(boxInv);
    xi.vsub(xj, local);
    boxInv.vmult(local, local);
    let inside = true;
    for (const k of AXES) {
      nearest[k] = Math.max(-h[k], Math.min(h[k], local[k]));
      if (nearest[k] !== local[k]) inside = false;
    }
    if (inside) {
      // The centre is in the box: leave through the closest face
      let axis = 'x';
      for (const k of AXES) if (h[k] - Math.abs(local[k]) < h[axis] - Math.abs(local[axis])) axis = k;
      const side = local[axis] < 0 ? -1 : 1;
      nearest[axis] = side * h[axis];
      normal.set(0, 0, 0);
      normal[axis] = -side;
    } else {
      nearest.vsub(local, normal);
      if (normal.lengthSquared() >= R * R) return false;
      normal.normalize();
    }
    if (justTest) return true;
    const r = this.createContactEquation(bi, bj, si, sj, rsi, rsj);
    qj.vmult(normal, r.ni); // from the sphere to the box
    r.ni.scale(R, r.ri);
    r.ri.vadd(xi, r.ri);
    r.ri.vsub(bi.position, r.ri);
    qj.vmult(nearest, r.rj);
    r.rj.vadd(xj, r.rj);
    r.rj.vsub(bj.position, r.rj);
    this.result.push(r);
    this.createFrictionEquationsFromContact(r, this.frictionResult);
    return true;
  };
}
