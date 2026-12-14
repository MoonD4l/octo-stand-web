import fs from 'node:fs';
import path from 'node:path';
import rhino3dm from 'rhino3dm';

const INPUT_3DM =
  'C:/Users/sgjeo/.gemini/antigravity/brain/95f97c43-1394-4e11-8a60-b4c4332b429a/.user_uploaded/media_1796698651051_4fe1a495.3dm';
const OUTPUT_JSON = path.resolve('public/models/octo-stand.json');

const CENTER_X_OFFSET = 0.70;
const GROUND_Y_OFFSET = 0.0;

function rhinoToThree(p) {
  return [p[0] + CENTER_X_OFFSET, p[2] - GROUND_Y_OFFSET, -p[1]];
}

function rhinoDirToThree(n) {
  return [n[0], n[2], -n[1]];
}

function extractFacesMesh(brep, faceIndices, rhino) {
  const positions = [];
  const normals = [];
  const indices = [];
  let vertOffset = 0;

  const faces = brep.faces();
  for (const fi of faceIndices) {
    if (fi >= faces.count) continue;
    const face = faces.get(fi);
    const mesh = face.getMesh(rhino.MeshType.Render);
    if (!mesh) continue;

    mesh.normals().computeNormals();
    const verts = mesh.vertices();
    const norms = mesh.normals();
    const mFaces = mesh.faces();

    for (let i = 0; i < verts.count; i++) {
      const p = rhinoToThree(verts.get(i));
      const n = rhinoDirToThree(norms.get(i));
      positions.push(
        Number(p[0].toFixed(4)),
        Number(p[1].toFixed(4)),
        Number(p[2].toFixed(4))
      );
      normals.push(
        Number(n[0].toFixed(4)),
        Number(n[1].toFixed(4)),
        Number(n[2].toFixed(4))
      );
    }

    for (let i = 0; i < mFaces.count; i++) {
      const f = mFaces.get(i);
      indices.push(vertOffset + f[0], vertOffset + f[1], vertOffset + f[2]);
      if (f[2] !== f[3]) {
        indices.push(vertOffset + f[0], vertOffset + f[2], vertOffset + f[3]);
      }
    }
    vertOffset += verts.count;
  }

  return { positions, normals, indices };
}

function computeCenterline(positions, numBins = 28) {
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 1; i < positions.length; i += 3) {
    if (positions[i] < minY) minY = positions[i];
    if (positions[i] > maxY) maxY = positions[i];
  }

  const bins = Array.from({ length: numBins }, () => ({ sx: 0, sy: 0, sz: 0, count: 0 }));
  for (let i = 0; i < positions.length; i += 3) {
    const t = Math.max(0, Math.min(0.9999, (positions[i + 1] - minY) / (maxY - minY)));
    const idx = Math.floor(t * numBins);
    bins[idx].sx += positions[i];
    bins[idx].sy += positions[i + 1];
    bins[idx].sz += positions[i + 2];
    bins[idx].count++;
  }

  const rawPts = bins.map((b) =>
    b.count > 0 ? [b.sx / b.count, b.sy / b.count, b.sz / b.count] : null
  );
  for (let i = 0; i < rawPts.length; i++) {
    if (!rawPts[i]) {
      let prev = i - 1;
      while (prev >= 0 && !rawPts[prev]) prev--;
      let next = i + 1;
      while (next < rawPts.length && !rawPts[next]) next++;
      if (prev >= 0 && next < rawPts.length) {
        const f = (i - prev) / (next - prev);
        rawPts[i] = [
          rawPts[prev][0] * (1 - f) + rawPts[next][0] * f,
          rawPts[prev][1] * (1 - f) + rawPts[next][1] * f,
          rawPts[prev][2] * (1 - f) + rawPts[next][2] * f,
        ];
      } else if (prev >= 0) {
        rawPts[i] = [...rawPts[prev]];
      } else if (next < rawPts.length) {
        rawPts[i] = [...rawPts[next]];
      }
    }
  }

  let pts = rawPts.map((p) => [...p]);
  for (let iter = 0; iter < 4; iter++) {
    const next = pts.map((p) => [...p]);
    for (let i = 1; i < pts.length - 1; i++) {
      next[i][0] = 0.25 * pts[i - 1][0] + 0.5 * pts[i][0] + 0.25 * pts[i + 1][0];
      next[i][1] = 0.25 * pts[i - 1][1] + 0.5 * pts[i][1] + 0.25 * pts[i + 1][1];
      next[i][2] = 0.25 * pts[i - 1][2] + 0.5 * pts[i][2] + 0.25 * pts[i + 1][2];
    }
    pts = next;
  }

  return pts.map((p) => p.map((v) => Number(v.toFixed(4))));
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const out = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    out[k] =
      0.5 *
      (2 * p1[k] +
        (-p0[k] + p2[k]) * t +
        (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
        (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
  }
  return out;
}

function norm3(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Generates a uniform-thickness, seamlessly capped blunt silicone tentacle mesh
 * along the exact Rhino centerline spine so spiral/helical bending is butter-smooth
 * and the end is naturally blunt (not a stuck-on ball).
 */
function buildUniformBluntTentacle(spine, radialSegs = 28, shaftRings = 68, capRings = 10) {
  const totalRings = shaftRings + capRings;
  const M = spine.length;

  const sampleSpine = (u) => {
    const scaled = Math.max(0, Math.min(1, u)) * (M - 1);
    const i = Math.min(M - 2, Math.floor(scaled));
    const f = scaled - i;
    const p0 = spine[Math.max(0, i - 1)];
    const p1 = spine[i];
    const p2 = spine[i + 1];
    const p3 = spine[Math.min(M - 1, i + 2)];
    return catmullRom(p0, p1, p2, p3, f);
  };

  // Build centerline samples for shaft + dome cap extension along tip tangent
  const ringCenters = [];
  const ringRadii = [];
  const uniformR = 4.25;

  for (let i = 0; i < shaftRings; i++) {
    const u = i / (shaftRings - 1);
    const pt = sampleSpine(u);
    ringCenters.push(pt);
    // Smooth base collar transition (r=5.6 inside hub -> uniform 4.25 above u=0.28)
    const rBase = 5.6;
    const r = rBase + (uniformR - rBase) * smoothstep(0.08, 0.30, u);
    ringRadii.push(r);
  }

  // Tip tangent for smooth hemispherical blunt end cap
  const pLast = ringCenters[shaftRings - 1];
  const pPrev = ringCenters[shaftRings - 3];
  const tipTan = norm3([pLast[0] - pPrev[0], pLast[1] - pPrev[1], pLast[2] - pPrev[2]]);

  for (let c = 1; c <= capRings; c++) {
    const theta = (c / capRings) * (Math.PI / 2);
    const advance = Math.sin(theta) * uniformR * 0.92;
    const r = Math.max(0.001, Math.cos(theta) * uniformR);
    ringCenters.push([
      pLast[0] + tipTan[0] * advance,
      pLast[1] + tipTan[1] * advance,
      pLast[2] + tipTan[2] * advance,
    ]);
    ringRadii.push(r);
  }

  // Compute parallel-transport frames along ringCenters
  const tangents = [];
  for (let i = 0; i < totalRings; i++) {
    const a = ringCenters[Math.max(0, i - 1)];
    const b = ringCenters[Math.min(totalRings - 1, i + 1)];
    tangents.push(norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]));
  }

  const normalsFrame = [];
  const binormalsFrame = [];
  let n0 = cross3(tangents[0], [0, 0, 1]);
  if (Math.hypot(...n0) < 0.1) n0 = cross3(tangents[0], [1, 0, 0]);
  n0 = norm3(n0);
  normalsFrame.push(n0);
  binormalsFrame.push(norm3(cross3(tangents[0], n0)));

  for (let i = 1; i < totalRings; i++) {
    const tPrev = tangents[i - 1];
    const tCurr = tangents[i];
    const axis = cross3(tPrev, tCurr);
    const axisLen = Math.hypot(...axis);
    let nNext = [...normalsFrame[i - 1]];
    if (axisLen > 1e-6) {
      const k = norm3(axis);
      const cosA = Math.max(-1, Math.min(1, dot3(tPrev, tCurr)));
      const angle = Math.acos(cosA);
      // Rodrigues rotation
      const sinA = Math.sin(angle);
      const kDotN = dot3(k, nNext);
      const kCrossN = cross3(k, nNext);
      nNext = norm3([
        nNext[0] * cosA + kCrossN[0] * sinA + k[0] * kDotN * (1 - cosA),
        nNext[1] * cosA + kCrossN[1] * sinA + k[1] * kDotN * (1 - cosA),
        nNext[2] * cosA + kCrossN[2] * sinA + k[2] * kDotN * (1 - cosA),
      ]);
    }
    normalsFrame.push(nNext);
    binormalsFrame.push(norm3(cross3(tCurr, nNext)));
  }

  const positions = [];
  const normals = [];
  const indices = [];

  for (let i = 0; i < totalRings; i++) {
    const c = ringCenters[i];
    const r = ringRadii[i];
    const N = normalsFrame[i];
    const B = binormalsFrame[i];
    const T = tangents[i];

    // Cap normal blend at very tip
    const isCap = i >= shaftRings;
    const capFrac = isCap ? (i - shaftRings + 1) / capRings : 0;
    const capAxial = isCap ? Math.sin(capFrac * (Math.PI / 2)) : 0;
    const capRadial = isCap ? Math.cos(capFrac * (Math.PI / 2)) : 1;

    for (let j = 0; j < radialSegs; j++) {
      const phi = (j / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      const radDir = [
        N[0] * cosP + B[0] * sinP,
        N[1] * cosP + B[1] * sinP,
        N[2] * cosP + B[2] * sinP,
      ];
      positions.push(
        Number((c[0] + radDir[0] * r).toFixed(4)),
        Number((c[1] + radDir[1] * r).toFixed(4)),
        Number((c[2] + radDir[2] * r).toFixed(4))
      );
      const vNorm = norm3([
        radDir[0] * capRadial + T[0] * capAxial,
        radDir[1] * capRadial + T[1] * capAxial,
        radDir[2] * capRadial + T[2] * capAxial,
      ]);
      normals.push(
        Number(vNorm[0].toFixed(4)),
        Number(vNorm[1].toFixed(4)),
        Number(vNorm[2].toFixed(4))
      );
    }
  }

  for (let i = 0; i < totalRings - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const nextJ = (j + 1) % radialSegs;
      const a = i * radialSegs + j;
      const b = i * radialSegs + nextJ;
      const c = (i + 1) * radialSegs + j;
      const d = (i + 1) * radialSegs + nextJ;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  return {
    positions,
    normals,
    indices,
    spine: ringCenters.map((p) => p.map((v) => Number(v.toFixed(4)))),
  };
}

async function main() {
  const rhino = await rhino3dm();
  const buffer = fs.readFileSync(INPUT_3DM);
  const doc = rhino.File3dm.fromByteArray(new Uint8Array(buffer));
  const objects = doc.objects();
  const getBrep = (idx) => objects.get(idx).geometry();

  const lampHousing = extractFacesMesh(getBrep(0), [0, 1, 2, 5], rhino);
  const lampDiffuser = extractFacesMesh(getBrep(0), [3, 4], rhino);

  // Extract Rhino tentacle centerlines, then generate uniform-thickness blunt silicone meshes
  const rawRight = extractFacesMesh(getBrep(1), [0, 1, 2, 3, 4, 5], rhino);
  const rawRightSpine = computeCenterline(rawRight.positions, 28);
  const tentacleRight = buildUniformBluntTentacle(rawRightSpine);

  const rawLeft = extractFacesMesh(getBrep(2), [0, 1, 2, 3, 4, 5], rhino);
  const rawLeftSpine = computeCenterline(rawLeft.positions, 28);
  const tentacleLeft = buildUniformBluntTentacle(rawLeftSpine);

  // Lamp neck outer faces only (avoids inner-shell clipping during deep bends)
  const lampNeck = extractFacesMesh(getBrep(3), [0, 1, 2, 3, 4], rhino);
  lampNeck.spine = computeCenterline(lampNeck.positions, 36);

  const legFrontBody = extractFacesMesh(getBrep(4), [0, 1], rhino);
  const legFrontTip = extractFacesMesh(getBrep(4), [2], rhino);

  const legLeftBody = extractFacesMesh(getBrep(5), [0, 1], rhino);
  const legLeftTip = extractFacesMesh(getBrep(5), [2], rhino);

  const legRightBody = extractFacesMesh(getBrep(6), [0, 1], rhino);
  const legRightTip = extractFacesMesh(getBrep(6), [2], rhino);

  const baseHub = extractFacesMesh(
    getBrep(7),
    [0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    rhino
  );
  const baseBottomPlate = extractFacesMesh(getBrep(7), [2], rhino);

  const headDome = extractFacesMesh(getBrep(8), [0], rhino);
  const eyes = extractFacesMesh(getBrep(8), [1, 2], rhino);

  const out = {
    meta: {
      source: '문어_스탠드_작업_공유.3dm',
      units: 'model-units (220mm W x 150mm D x 180mm H)',
      centerXOffset: CENTER_X_OFFSET,
    },
    parts: {
      headDome,
      eyes,
      baseHub,
      baseBottomPlate,
      legFrontBody,
      legFrontTip,
      legLeftBody,
      legLeftTip,
      legRightBody,
      legRightTip,
      lampNeck,
      lampHousing,
      lampDiffuser,
      tentacleRight,
      tentacleLeft,
    },
  };

  fs.mkdirSync(path.dirname(OUTPUT_JSON), { recursive: true });
  fs.writeFileSync(OUTPUT_JSON, JSON.stringify(out));
  const stats = fs.statSync(OUTPUT_JSON);
  console.log(`Exported ${OUTPUT_JSON} (${(stats.size / 1024).toFixed(1)} KB)`);
}

main().catch(console.error);
