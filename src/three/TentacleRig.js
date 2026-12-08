import * as THREE from 'three';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const DEG2RAD = Math.PI / 180;

export class TentacleRig {
  constructor(partData, options = {}) {
    this.curlAxis = new THREE.Vector3(...(options.curlAxis || [0, 0, 1])).normalize();
    this.pitchAxis = new THREE.Vector3(this.curlAxis.z, 0, -this.curlAxis.x).normalize();
    this.lockStart = options.lockStart ?? 0.14;
    this.lockEnd = options.lockEnd ?? 0.34;
    this.isLampNeck = Boolean(options.isLampNeck);
    this.sideSign = options.sideSign ?? (this.curlAxis.z >= 0 ? 1 : -1); // +1 right, -1 left

    // Outward tilt axis (tilts tentacle outward/forward away from head when spiraling)
    // and upward helix axis so spirals climb cleanly upward instead of digging into the head.
    this.tiltOutAxis = new THREE.Vector3(0.32, 0, -this.sideSign * 0.95).normalize();
    this.helixUpAxis = new THREE.Vector3(this.sideSign * 0.12, 1.0, 0.14).normalize();

    this.restPositions = new Float32Array(partData.positions);
    this.restNormals = new Float32Array(partData.normals);
    this.indices = partData.indices;

    this.restSpine = partData.spine.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const N = this.restSpine.length;
    this.numSpine = N;

    this.s = new Float32Array(N);
    let totalLen = 0;
    for (let i = 1; i < N; i++) {
      totalLen += this.restSpine[i].distanceTo(this.restSpine[i - 1]);
      this.s[i] = totalLen;
    }
    if (totalLen > 0) {
      for (let i = 0; i < N; i++) this.s[i] /= totalLen;
    }

    this.restSegDirs = [];
    this.restSegLens = [];
    this.restTangents = [];
    for (let i = 0; i < N - 1; i++) {
      const d = new THREE.Vector3().subVectors(this.restSpine[i + 1], this.restSpine[i]);
      this.restSegDirs.push(d);
      this.restSegLens.push(d.length());
      this.restTangents.push(d.clone().normalize());
    }
    this.restTangents.push(this.restTangents[N - 2].clone());

    // Bind each vertex to its closest segment along the rest spine
    const vertCount = this.restPositions.length / 3;
    this.vertSegIdx = new Uint16Array(vertCount);
    this.vertSegFrac = new Float32Array(vertCount);
    this.vertRestOffset = new Float32Array(vertCount * 3);

    const vPos = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ap = new THREE.Vector3();
    const proj = new THREE.Vector3();

    for (let v = 0; v < vertCount; v++) {
      vPos.set(
        this.restPositions[v * 3],
        this.restPositions[v * 3 + 1],
        this.restPositions[v * 3 + 2]
      );

      let bestSeg = 0;
      let bestFrac = 0;
      let bestDistSq = Infinity;

      for (let i = 0; i < N - 1; i++) {
        const a = this.restSpine[i];
        const b = this.restSpine[i + 1];
        ab.subVectors(b, a);
        const abLenSq = ab.lengthSq();
        let t = 0;
        if (abLenSq > 1e-8) {
          ap.subVectors(vPos, a);
          t = Math.max(0, Math.min(1, ap.dot(ab) / abLenSq));
        }
        proj.copy(a).addScaledVector(ab, t);
        const dSq = vPos.distanceToSquared(proj);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestSeg = i;
          bestFrac = t;
        }
      }

      proj.lerpVectors(this.restSpine[bestSeg], this.restSpine[bestSeg + 1], bestFrac);
      this.vertSegIdx[v] = bestSeg;
      this.vertSegFrac[v] = bestFrac;
      this.vertRestOffset[v * 3] = vPos.x - proj.x;
      this.vertRestOffset[v * 3 + 1] = vPos.y - proj.y;
      this.vertRestOffset[v * 3 + 2] = vPos.z - proj.z;
    }

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(this.restPositions), 3);
    this.normAttr = new THREE.BufferAttribute(new Float32Array(this.restNormals), 3);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('normal', this.normAttr);
    this.geometry.setIndex(this.indices);

    this.currSpine = this.restSpine.map((p) => p.clone());
    this.currQuats = Array.from({ length: N }, () => new THREE.Quaternion());
    this.currentPose = { bendX: 0, bendZ: 0, curl: 0, twist: 0 };

    this._qStep = new THREE.Quaternion();
    this._qBendX = new THREE.Quaternion();
    this._qBendZ = new THREE.Quaternion();
    this._qTwist = new THREE.Quaternion();
    this._qCurl = new THREE.Quaternion();
    this._qTilt = new THREE.Quaternion();
    this._qAlign = new THREE.Quaternion();
    this._axisX = new THREE.Vector3(1, 0, 0);
    this._axisZ = new THREE.Vector3(0, 0, 1);
    this._segVec = new THREE.Vector3();
    this._dirA = new THREE.Vector3();
    this._dirB = new THREE.Vector3();
    this._headCenter = new THREE.Vector3(0, 19.8, 0);
    this._tmpP = new THREE.Vector3();
    this._tmpQ = new THREE.Quaternion();
    this._tmpOff = new THREE.Vector3();
    this._tmpNorm = new THREE.Vector3();
  }

  computeSpineOnly(pose) {
    const { bendX = 0, bendZ = 0, curl = 0, twist = 0 } = pose;
    const N = this.numSpine;
    this.currSpine[0].copy(this.restSpine[0]);
    this.currQuats[0].identity();

    const radBendX = bendX * DEG2RAD;
    const radBendZ = bendZ * DEG2RAD;
    const radCurl = curl * DEG2RAD;
    const radTwist = twist * DEG2RAD;

    // For side tentacles: positive curl opens outward & spirals UPWARD along helixUpAxis
    const posCurlFrac = !this.isLampNeck && curl > 0 ? Math.min(1, curl / 110) : 0;
    const tiltTotalRad = posCurlFrac * 54 * DEG2RAD;
    const negCurlRad = !this.isLampNeck && curl < 0 ? curl * DEG2RAD : 0;

    for (let i = 0; i < N - 1; i++) {
      const s0 = this.s[i];
      const s1 = this.s[i + 1];

      const dwRoot =
        smoothstep(this.lockStart, this.lockEnd + 0.42, s1) -
        smoothstep(this.lockStart, this.lockEnd + 0.42, s0);
      const dwTwist =
        smoothstep(this.lockStart + 0.02, 0.78, s1) -
        smoothstep(this.lockStart + 0.02, 0.78, s0);

      this._qBendX.setFromAxisAngle(this._axisX, radBendX * dwRoot);
      this._qBendZ.setFromAxisAngle(this._axisZ, radBendZ * dwRoot);
      this._qTwist.setFromAxisAngle(this.restTangents[i], radTwist * dwTwist);

      if (this.isLampNeck) {
        const dwCurl =
          smoothstep(0.24, 0.96, s1) -
          smoothstep(0.24, 0.96, s0);
        this._qCurl.setFromAxisAngle(this.curlAxis, radCurl * dwCurl);
        this._qTilt.identity();
      } else if (curl >= 0) {
        // 1) Smooth outward-tangential pitch-out above head shoulder (s: 0.20 -> 0.46)
        const dwTilt =
          smoothstep(0.20, 0.46, s1) -
          smoothstep(0.20, 0.46, s0);
        // 2) Smooth upward-rising corkscrew spiral around helixUpAxis (s: 0.34 -> 0.98)
        const dwHelix =
          smoothstep(0.34, 0.98, s1) -
          smoothstep(0.34, 0.98, s0);

        this._qTilt.setFromAxisAngle(this.tiltOutAxis, tiltTotalRad * dwTilt);
        this._qCurl.setFromAxisAngle(this.helixUpAxis, radCurl * this.sideSign * dwHelix);
      } else {
        // Negative curl: bends cleanly outward/backward without entering head
        const dwNeg =
          smoothstep(0.26, 0.95, s1) -
          smoothstep(0.26, 0.95, s0);
        this._qTilt.identity();
        this._qCurl.setFromAxisAngle(this.curlAxis, negCurlRad * 0.65 * dwNeg);
      }

      this._qStep
        .copy(this._qBendX)
        .multiply(this._qBendZ)
        .multiply(this._qTwist)
        .multiply(this._qTilt)
        .multiply(this._qCurl);

      this._segVec.copy(this.restSegDirs[i]).applyQuaternion(this.currQuats[i]);
      this.currSpine[i + 1].copy(this.currSpine[i]).add(this._segVec);
      this.currQuats[i + 1].copy(this.currQuats[i]).multiply(this._qStep).normalize();
    }

    this.enforceCollisionFreeSpine();
  }

  /**
   * Projects spine points cleanly outside the head dome, body hub, and desk floor
   * while preserving exact segment lengths and smooth parallel-transported orientations.
   */
  enforceCollisionFreeSpine() {
    const N = this.numSpine;
    const headSafeR = this.isLampNeck ? 16.8 : 16.4;
    const bodySafeR = 24.4;
    const floorSafeY = 4.5;

    let anyAdjusted = false;

    for (let iter = 0; iter < 3; iter++) {
      for (let i = 1; i < N; i++) {
        const sVal = this.s[i];
        if (sVal < 0.16) continue;

        const p = this.currSpine[i];

        // 1. Head Dome spherical clearance (center (0, 19.8, 0), R=12 + tentacle R=4.25)
        this._tmpP.subVectors(p, this._headCenter);
        const distHead = this._tmpP.length();
        if (distHead < headSafeR && distHead > 1e-5) {
          this._tmpP.multiplyScalar(headSafeR / distHead);
          p.copy(this._headCenter).add(this._tmpP);
          anyAdjusted = true;
        }

        // 2. Body Hub cylindrical clearance below head (y < 16.8, s >= 0.24)
        if (sVal >= 0.24 && p.y < 16.8) {
          const rXZ = Math.hypot(p.x, p.z);
          if (rXZ < bodySafeR && rXZ > 1e-5) {
            const scale = bodySafeR / rXZ;
            p.x *= scale;
            p.z *= scale;
            anyAdjusted = true;
          }
        }

        // 3. Floor clearance above baseplate (s >= 0.22)
        if (sVal >= 0.22 && p.y < floorSafeY) {
          p.y = floorSafeY;
          anyAdjusted = true;
        }
      }

      if (!anyAdjusted) break;

      // Re-enforce exact segment lengths sequentially so the silicone tube never stretches/squashes
      for (let i = 0; i < N - 1; i++) {
        this._segVec.subVectors(this.currSpine[i + 1], this.currSpine[i]);
        const len = this._segVec.length();
        if (len > 1e-6) {
          this._segVec.multiplyScalar(this.restSegLens[i] / len);
          this.currSpine[i + 1].copy(this.currSpine[i]).add(this._segVec);
        }
      }
    }

    if (anyAdjusted) {
      // Smoothly re-align frame quaternions to the collision-free spine tangents
      for (let i = 0; i < N - 1; i++) {
        this._dirA.copy(this.restTangents[i]).applyQuaternion(this.currQuats[i]).normalize();
        this._dirB.subVectors(this.currSpine[i + 1], this.currSpine[i]);
        if (this._dirB.lengthSq() > 1e-8) {
          this._dirB.normalize();
          this._qAlign.setFromUnitVectors(this._dirA, this._dirB);
          this.currQuats[i].premultiply(this._qAlign).normalize();
          if (i < N - 2) {
            this.currQuats[i + 1].premultiply(this._qAlign).normalize();
          }
        }
      }
      this.currQuats[N - 1].copy(this.currQuats[N - 2]);
    }
  }

  applyPose(pose) {
    this.currentPose = { ...pose };
    this.computeSpineOnly(pose);

    const posArr = this.posAttr.array;
    const normArr = this.normAttr.array;
    const vertCount = this.vertSegIdx.length;

    for (let v = 0; v < vertCount; v++) {
      const seg = this.vertSegIdx[v];
      const frac = this.vertSegFrac[v];

      this._tmpP.lerpVectors(this.currSpine[seg], this.currSpine[seg + 1], frac);
      this._tmpQ.slerpQuaternions(this.currQuats[seg], this.currQuats[seg + 1], frac);

      const i3 = v * 3;
      this._tmpOff
        .set(
          this.vertRestOffset[i3],
          this.vertRestOffset[i3 + 1],
          this.vertRestOffset[i3 + 2]
        )
        .applyQuaternion(this._tmpQ);

      posArr[i3] = this._tmpP.x + this._tmpOff.x;
      posArr[i3 + 1] = this._tmpP.y + this._tmpOff.y;
      posArr[i3 + 2] = this._tmpP.z + this._tmpOff.z;

      this._tmpNorm
        .set(this.restNormals[i3], this.restNormals[i3 + 1], this.restNormals[i3 + 2])
        .applyQuaternion(this._tmpQ);
      normArr[i3] = this._tmpNorm.x;
      normArr[i3 + 1] = this._tmpNorm.y;
      normArr[i3 + 2] = this._tmpNorm.z;
    }

    this.posAttr.needsUpdate = true;
    this.normAttr.needsUpdate = true;
  }

  getFrameAt(t) {
    const N = this.numSpine;
    const clamped = Math.max(0, Math.min(1, t));
    let seg = N - 2;
    let frac = 1;
    for (let i = 0; i < N - 1; i++) {
      if (clamped >= this.s[i] && clamped <= this.s[i + 1]) {
        seg = i;
        const denom = this.s[i + 1] - this.s[i];
        frac = denom > 1e-6 ? (clamped - this.s[i]) / denom : 0;
        break;
      }
    }
    const position = new THREE.Vector3().lerpVectors(
      this.currSpine[seg],
      this.currSpine[seg + 1],
      frac
    );
    const restPosition = new THREE.Vector3().lerpVectors(
      this.restSpine[seg],
      this.restSpine[seg + 1],
      frac
    );
    const quaternion = new THREE.Quaternion().slerpQuaternions(
      this.currQuats[seg],
      this.currQuats[seg + 1],
      frac
    );
    const tangent = this.restTangents[seg].clone().applyQuaternion(quaternion).normalize();
    return { position, restPosition, quaternion, tangent };
  }

  getClosestT(localPoint) {
    let bestIdx = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.numSpine; i++) {
      const dSq = this.currSpine[i].distanceToSquared(localPoint);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    return this.s[bestIdx];
  }

  /**
   * Smooth multi-joint 3D drag solver supporting any grabbed parameter tHandle along the tentacle.
   */
  solveToTarget(localTarget, currentPose, modeOrT = 'tip') {
    const tHandle =
      typeof modeOrT === 'number'
        ? Math.max(0.26, Math.min(0.95, modeOrT))
        : modeOrT === 'mid'
        ? 0.48
        : 0.88;

    let best = { ...currentPose };
    const keys =
      tHandle < 0.56
        ? ['bendX', 'bendZ']
        : ['bendX', 'bendZ', 'curl', 'twist'];

    const limits = this.isLampNeck
      ? {
          bendX: [-95, 95],
          bendZ: [-95, 95],
          curl: [-55, 115],
          twist: [-120, 120],
        }
      : {
          bendX: [-115, 115],
          bendZ: [-115, 115],
          curl: [-90, 360],
          twist: [-180, 180],
        };

    const evalErr = (p) => {
      this.computeSpineOnly(p);
      const pt = this.getFrameAt(tHandle).position;
      const dSq = pt.distanceToSquared(localTarget);
      // Slight damping toward current pose prevents erratic spin when dragging past reach
      const reg =
        ((p.bendX - currentPose.bendX) ** 2 +
          (p.bendZ - currentPose.bendZ) ** 2 +
          0.25 * (p.curl - currentPose.curl) ** 2 +
          0.2 * (p.twist - currentPose.twist) ** 2) *
        0.004;
      return dSq + reg;
    };

    let bestErr = evalErr(best);
    const steps = tHandle < 0.56 ? [14, 6, 2, 0.8] : [18, 8, 3.2, 1.0];
    for (const step of steps) {
      for (const k of keys) {
        const curStep = k === 'curl' || k === 'twist' ? step * 1.45 : step;
        for (const dir of [-1, 1]) {
          const cand = { ...best };
          cand[k] = Math.max(limits[k][0], Math.min(limits[k][1], cand[k] + dir * curStep));
          const err = evalErr(cand);
          if (err < bestErr) {
            bestErr = err;
            best = cand;
          }
        }
      }
    }
    return best;
  }
}
