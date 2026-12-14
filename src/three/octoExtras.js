import * as THREE from 'three';

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Applies smooth vertical vertex color gradient from bottomColor (legs) -> topColor (upper tentacles)
 */
export function applyVerticalGradient(geometry, bottomHex, topHex, yMin = 2.5, yMax = 14.5, restPositions = null) {
  const posAttr = geometry.getAttribute('position');
  const count = posAttr.count;
  let colorAttr = geometry.getAttribute('color');
  if (!colorAttr) {
    colorAttr = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    geometry.setAttribute('color', colorAttr);
  }
  const cBottom = new THREE.Color(bottomHex);
  const cTop = new THREE.Color(topHex);
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const y = restPositions ? restPositions[i * 3 + 1] : posAttr.getY(i);
    const t = smoothstep(yMin, yMax, y);
    tmp.copy(cBottom).lerp(cTop, t);
    colorAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  colorAttr.needsUpdate = true;
}

export function createSuctionPadGeometry(radius = 2.0, height = 0.85) {
  const pts = [
    new THREE.Vector2(0.0, 0.16),
    new THREE.Vector2(radius * 0.48, 0.22),
    new THREE.Vector2(radius * 0.78, height * 0.78),
    new THREE.Vector2(radius * 0.96, height),
    new THREE.Vector2(radius * 1.04, height * 0.65),
    new THREE.Vector2(radius * 0.92, 0.05),
    new THREE.Vector2(0.0, 0.0),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 5 suction pads along the inner/front surface of each uniform blunt tentacle
 */
export function buildTentacleAttachments(side, suctionMat) {
  const group = new THREE.Group();
  const isRight = side === 'right';
  const inwardDir = new THREE.Vector3(isRight ? -0.78 : 0.78, 0, 0.62).normalize();

  const padSpecs = [
    { t: 0.34, radius: 2.72, offset: 4.08 },
    { t: 0.48, radius: 2.64, offset: 4.04 },
    { t: 0.62, radius: 2.56, offset: 4.02 },
    { t: 0.76, radius: 2.48, offset: 3.98 },
    { t: 0.89, radius: 2.40, offset: 3.92 },
  ];

  const pads = padSpecs.map((spec, idx) => {
    const geo = createSuctionPadGeometry(spec.radius, 1.05);
    const mesh = new THREE.Mesh(geo, suctionMat.clone());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.suctionPad = { side, padIndex: idx };
    group.add(mesh);
    return {
      mesh,
      side,
      padIndex: idx,
      t: spec.t,
      offset: spec.offset,
      localDir: inwardDir.clone(),
    };
  });

  return { group, pads };
}

const _upVec = new THREE.Vector3(0, 1, 0);
const _rotQ = new THREE.Quaternion();
const _worldDir = new THREE.Vector3();

export function updateTentacleAttachments(rig, attachments) {
  for (const pad of attachments.pads) {
    const frame = rig.getFrameAt(pad.t);
    _worldDir.copy(pad.localDir).applyQuaternion(frame.quaternion).normalize();
    pad.mesh.position.copy(frame.position).addScaledVector(_worldDir, pad.offset);
    _rotQ.setFromUnitVectors(_upVec, _worldDir);
    pad.mesh.quaternion.copy(_rotQ);
  }
}

/**
 * Creates distinct, child-friendly tactile button face textures:
 * - Light button: warm amber-cream with sun icon & 'LIGHT' cue
 * - BT Power button: cool sky-lavender with power icon & 'BT' badge
 */
function createDistinctButtonTexture(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (kind === 'light') {
    ctx.fillStyle = '#fff6e4';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#e59224';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(128, 128, 96, 0, Math.PI * 2);
    ctx.stroke();

    // Sun rays + center circle
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * 44, 118 + Math.sin(a) * 44);
      ctx.lineTo(128 + Math.cos(a) * 62, 118 + Math.sin(a) * 62);
      ctx.stroke();
    }
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(128, 118, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#b45309';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LIGHT', 128, 200);
  } else {
    ctx.fillStyle = '#eef4ff';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#4f46e5';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(128, 128, 96, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp power icon
    ctx.strokeStyle = '#3730a3';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(128, 118, 36, -Math.PI * 0.28, Math.PI * 1.28, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(128, 76);
    ctx.lineTo(128, 114);
    ctx.stroke();

    // Distinct BT pill at bottom
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.roundRect(88, 174, 80, 32, 16);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BT', 128, 191);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Enlarged dual suction buttons mounted vertically along the front of the lamp tentacle (lampNeck):
 * - Top (t = 0.72): 3-stage Mood Light button (warm amber)
 * - Directly below (t = 0.54): Bluetooth Power button (cool sky-indigo, moved from main body)
 */
export function buildSuctionButtons(suctionMat) {
  const group = new THREE.Group();

  const lightTex = createDistinctButtonTexture('light');
  const powerTex = createDistinctButtonTexture('power');

  const lightCapMat = new THREE.MeshStandardMaterial({
    map: lightTex,
    roughness: 0.36,
    emissive: new THREE.Color('#ffd08a'),
    emissiveIntensity: 0.25,
  });

  const powerCapMat = new THREE.MeshStandardMaterial({
    map: powerTex,
    roughness: 0.36,
    emissive: new THREE.Color('#6ee7ff'),
    emissiveIntensity: 0.22,
  });

  const lightCupMat = suctionMat.clone();
  lightCupMat.color.set('#f7ecd8');

  const powerCupMat = suctionMat.clone();
  powerCupMat.color.set('#e1ecfc');

  const specs = [
    {
      action: 'light',
      t: 0.72,
      offset: 2.85,
      cupMat: lightCupMat,
      capMat: lightCapMat,
      ringColor: '#ffb703',
      collarColor: '#fcd34d',
    },
    {
      action: 'power',
      t: 0.54,
      offset: 3.45,
      cupMat: powerCupMat,
      capMat: powerCapMat,
      ringColor: '#38bdf8',
      collarColor: '#818cf8',
    },
  ];

  const buttons = specs.map((s) => {
    const btnGroup = new THREE.Group();

    // Slightly enlarged suction pad base (3.35 vs previous 2.75)
    const cup = new THREE.Mesh(createSuctionPadGeometry(3.35, 1.25), s.cupMat);
    cup.castShadow = true;
    cup.receiveShadow = true;
    cup.userData.buttonAction = s.action;
    btnGroup.add(cup);

    // Subtle colored collar to differentiate Light (amber) vs BT Power (indigo-cyan)
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(2.55, 0.24, 12, 32),
      new THREE.MeshStandardMaterial({ color: s.collarColor, roughness: 0.38 })
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.42;
    collar.userData.buttonAction = s.action;
    btnGroup.add(collar);

    // Enlarged interactive button face (2.28 vs previous 1.75)
    const face = new THREE.Mesh(new THREE.CylinderGeometry(2.28, 2.28, 0.34, 32), s.capMat);
    face.position.y = 0.56;
    face.userData.buttonAction = s.action;
    btnGroup.add(face);

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.68, 0.18, 12, 32),
      new THREE.MeshBasicMaterial({
        color: s.ringColor,
        transparent: true,
        opacity: 0.8,
      })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.72;
    glowRing.userData.buttonAction = s.action;
    btnGroup.add(glowRing);

    // Invisible slightly larger hit target for comfortable click/tap
    const hitCap = new THREE.Mesh(
      new THREE.CylinderGeometry(3.55, 3.55, 2.0, 20),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitCap.position.y = 0.65;
    hitCap.userData.buttonAction = s.action;
    btnGroup.add(hitCap);

    group.add(btnGroup);
    return {
      action: s.action,
      t: s.t,
      offset: s.offset,
      btnGroup,
      glowRing,
      capMat: s.capMat,
      cupMat: s.cupMat,
    };
  });

  return { group, buttons };
}

const _neckForward = new THREE.Vector3(0, 0, 1);
const _neckOut = new THREE.Vector3();
const _btnUp = new THREE.Vector3(0, 1, 0);
const _btnQ = new THREE.Quaternion();

/**
 * Keeps both enlarged buttons mounted flush on the front surface of lampNeck
 * even as the lamp tentacle bends.
 */
export function updateSuctionButtonsOnNeck(neckRig, suctionButtons) {
  if (!neckRig || !suctionButtons) return;
  for (const b of suctionButtons.buttons) {
    const frame = neckRig.getFrameAt(b.t);
    _neckOut.copy(_neckForward).applyQuaternion(frame.quaternion);
    // Orthogonalize against spine tangent so the suction cup sits flush on the shaft
    const proj = _neckOut.dot(frame.tangent);
    _neckOut.addScaledVector(frame.tangent, -proj).normalize();

    b.btnGroup.position.copy(frame.position).addScaledVector(_neckOut, b.offset);
    _btnQ.setFromUnitVectors(_btnUp, _neckOut);
    b.btnGroup.quaternion.copy(_btnQ);
  }
}

/**
 * Lego-style stud-and-socket couplings for the 3 rear tentacles
 * (tentacleLeft, tentacleRight, lampNeck) — zero magnets, clean mechanical snap-fit.
 */
export const REAR_TENTACLE_JOINT_SPECS = [
  {
    key: 'left',
    rootPos: [-13.15, 3.64, -10.38],
    socketPos: [-14.7, 8.2, -11.0],
    dir: [-0.46, 0.72, -0.52],
    collarPos: [-13.8, 5.2, -10.7],
    collarRot: [0.18, 0, 0.16],
    collarR: 5.55,
  },
  {
    key: 'right',
    rootPos: [13.92, 3.64, -10.30],
    socketPos: [15.4, 8.2, -11.1],
    dir: [0.46, 0.72, -0.52],
    collarPos: [14.5, 5.2, -10.7],
    collarRot: [0.18, 0, -0.16],
    collarR: 5.55,
  },
  {
    key: 'neck',
    rootPos: [0.06, 3.56, -17.29],
    socketPos: [-0.1, 7.6, -19.2],
    dir: [0.0, 0.56, -0.83],
    collarPos: [0.0, 5.0, -18.0],
    collarRot: [-0.35, 0, 0],
    collarR: 5.35,
  },
];

export function buildRearTentacleCollars(bodyMat) {
  const group = new THREE.Group();
  const collarMat = bodyMat.clone();
  collarMat.roughness = 0.62;

  REAR_TENTACLE_JOINT_SPECS.forEach((j) => {
    const seam = new THREE.Mesh(
      new THREE.TorusGeometry(j.collarR, 0.36, 12, 28),
      collarMat
    );
    seam.position.set(...j.collarPos);
    seam.rotation.set(Math.PI / 2 + j.collarRot[0], j.collarRot[1], j.collarRot[2]);
    seam.castShadow = true;
    seam.receiveShadow = true;
    group.add(seam);
  });

  return group;
}

/**
 * Builds the Lego-style recessed circular sockets on baseHub and matching
 * cylindrical tenon pegs on the bottom bases of the 3 rear tentacles.
 */
export function buildRearTentacleLegoJoints(bodyMat) {
  const bodySocketsGroup = new THREE.Group();
  const pegGroups = {};
  const _up = new THREE.Vector3(0, 1, 0);

  const cavityMat = new THREE.MeshStandardMaterial({
    color: '#9c89ca',
    roughness: 0.65,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const studMat = new THREE.MeshStandardMaterial({
    color: '#d8cef5',
    roughness: 0.48,
    metalness: 0.04,
  });

  REAR_TENTACLE_JOINT_SPECS.forEach((spec) => {
    const dirVec = new THREE.Vector3(...spec.dir).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(_up, dirVec);

    // 1. Recessed circular Lego socket on baseHub
    const socket = new THREE.Group();
    socket.position.set(...spec.socketPos);
    socket.quaternion.copy(quat);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(4.45, 0.36, 14, 32), bodyMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.12;
    socket.add(rim);

    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(4.25, 4.25, 2.4, 32, 1, true),
      cavityMat
    );
    wall.position.y = -1.05;
    socket.add(wall);

    const floor = new THREE.Mesh(new THREE.CircleGeometry(4.25, 32), cavityMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.22;
    socket.add(floor);

    const innerRing = new THREE.Mesh(
      new THREE.CylinderGeometry(2.45, 2.45, 1.9, 28, 1, true),
      studMat
    );
    innerRing.position.y = -1.25;
    socket.add(innerRing);

    const centerStud = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.75, 1.95, 24),
      cavityMat
    );
    centerStud.position.y = -1.22;
    socket.add(centerStud);

    bodySocketsGroup.add(socket);

    // 2. Protruding cylindrical Lego peg on the bottom end of the tentacle
    const pegGroup = new THREE.Group();
    pegGroup.position.set(...spec.rootPos);
    pegGroup.quaternion.copy(quat);

    const endCap = new THREE.Mesh(new THREE.CylinderGeometry(4.15, 4.15, 0.75, 28), bodyMat);
    endCap.position.y = 0.25;
    endCap.castShadow = true;
    pegGroup.add(endCap);

    const stepRing = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.75, 0.55, 24), studMat);
    stepRing.position.y = -0.35;
    pegGroup.add(stepRing);

    const peg = new THREE.Mesh(new THREE.CylinderGeometry(1.92, 1.88, 3.1, 24), studMat);
    peg.position.y = -1.85;
    peg.castShadow = true;
    pegGroup.add(peg);

    pegGroups[spec.key] = { group: pegGroup, dir: dirVec };
  });

  return { bodySocketsGroup, pegGroups };
}

/**
 * Head detachment joint matching the 3-view reference model:
 * - Body keeps the deep spherical concave bowl with a recessed silver-ring + dark core at the bottom pole.
 * - Detached head sphere keeps a matching flush silver-ring + dark circular core on its bottom pole.
 */
export function buildHeadAssemblyModules(bodyMat) {
  const bodySocket = new THREE.Group();

  // Deep concave spherical bowl matching baseHub rim (r ≈ 11.29 at y = 16.29)
  const pocketRadius = 11.88;
  const thetaStart = Math.acos(-3.71 / pocketRadius);
  const pocketGeo = new THREE.SphereGeometry(
    pocketRadius,
    48,
    22,
    0,
    Math.PI * 2,
    thetaStart,
    Math.PI - thetaStart
  );
  const pocketMesh = new THREE.Mesh(pocketGeo, bodyMat);
  pocketMesh.position.set(0, 20.0, 0);
  pocketMesh.receiveShadow = true;
  bodySocket.add(pocketMesh);

  // Subtle light rim ring at the lip of the spherical pocket
  const rimRing = new THREE.Mesh(
    new THREE.TorusGeometry(11.30, 0.18, 12, 48),
    new THREE.MeshStandardMaterial({ color: '#ece6fa', roughness: 0.45 })
  );
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.set(0, 16.29, 0);
  bodySocket.add(rimRing);

  // Recessed metallic silver dish + dark glossy core at the bottom of the concave bowl
  const bowlSilverDish = new THREE.Mesh(
    new THREE.SphereGeometry(11.72, 36, 12, 0, Math.PI * 2, Math.PI - 0.43, 0.43),
    new THREE.MeshStandardMaterial({
      color: '#c7cdd8',
      roughness: 0.28,
      metalness: 0.42,
      side: THREE.DoubleSide,
    })
  );
  bowlSilverDish.position.set(0, 20.0, 0);
  bodySocket.add(bowlSilverDish);

  const bowlDarkCore = new THREE.Mesh(
    new THREE.SphereGeometry(11.60, 32, 10, 0, Math.PI * 2, Math.PI - 0.26, 0.26),
    new THREE.MeshStandardMaterial({
      color: '#252834',
      roughness: 0.22,
      metalness: 0.35,
      side: THREE.DoubleSide,
    })
  );
  bowlDarkCore.position.set(0, 20.0, 0);
  bodySocket.add(bowlDarkCore);

  // Flush circular silver collar + dark core on the bottom pole of headDome (R ≈ 11.43)
  const headConnector = new THREE.Group();
  const headSilverCap = new THREE.Mesh(
    new THREE.SphereGeometry(11.47, 36, 12, 0, Math.PI * 2, Math.PI - 0.39, 0.39),
    new THREE.MeshStandardMaterial({
      color: '#8e94a4',
      roughness: 0.36,
      metalness: 0.32,
    })
  );
  headSilverCap.position.set(0, 20.0, 0);
  headConnector.add(headSilverCap);

  const headDarkCore = new THREE.Mesh(
    new THREE.SphereGeometry(11.50, 32, 10, 0, Math.PI * 2, Math.PI - 0.23, 0.23),
    new THREE.MeshStandardMaterial({
      color: '#1a1d26',
      roughness: 0.30,
      metalness: 0.25,
    })
  );
  headDarkCore.position.set(0, 20.0, 0);
  headConnector.add(headDarkCore);

  return { bodySocket, headConnector };
}

/**
 * Subtle AI Voice indicator aura & speaking wave rings anchored to the head module
 * without altering the head dome silhouette.
 */
export function buildHeadAIVoiceIndicator() {
  const group = new THREE.Group();

  // Subtle translucent neck-seam AI status halo under head
  const haloMat = new THREE.MeshBasicMaterial({
    color: '#8b68e8',
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(11.3, 0.24, 12, 48), haloMat);
  halo.rotation.x = Math.PI / 2;
  halo.position.set(0, 13.6, 0);
  group.add(halo);

  // Expanding AI voice ripples around the head when KKO·OCTO is thinking or speaking
  const voiceRings = [];
  for (let i = 0; i < 2; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#a78bfa',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(12.2, 13.0, 48), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 23.5, 0);
    ring.visible = false;
    group.add(ring);
    voiceRings.push({ mesh: ring, mat, phase: i * 0.5 });
  }

  return { group, halo, haloMat, voiceRings };
}

/**
 * Builds the main black circular underside magnet recess attached to the octopus body (Y ~ 0.12)
 */
export function buildOctoBodyUndersideMagnet(rimMat, coreMat) {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(10.8, 10.8, 0.24, 48), rimMat);
  ring.position.set(0, 0.20, 0);
  group.add(ring);

  const core = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.2, 0.26, 48), coreMat);
  core.position.set(0, 0.14, 0);
  group.add(core);

  // 4 recessed MagSafe-style magnet pads in a 2x2 grid
  const padMat = new THREE.MeshStandardMaterial({
    color: '#3c3c4c',
    roughness: 0.32,
    metalness: 0.65,
  });
  const coords = [
    [-4.2, -4.2],
    [4.2, -4.2],
    [-4.2, 4.2],
    [4.2, 4.2],
  ];
  coords.forEach(([px, pz]) => {
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.3, 24), padMat);
    dot.position.set(px, 0.11, pz);
    group.add(dot);
  });

  return group;
}

/**
 * Builds the signature BLACK circular main magnet plate (`검은색 원형 후면 자석 플레이트`)
 * for attaching KKO·OCTO firmly to steel desks and pegboards.
 */
export function buildDetachableMagneticDock(rimMat, coreMat) {
  const group = new THREE.Group();

  // Matte-black circular magnetic base plate
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(16.0, 16.6, 1.25, 56),
    new THREE.MeshStandardMaterial({
      color: '#1b1b24',
      roughness: 0.52,
      metalness: 0.18,
    })
  );
  pad.position.set(0, -0.60, 0);
  pad.receiveShadow = true;
  pad.castShadow = true;
  group.add(pad);

  const magRing = new THREE.Mesh(new THREE.CylinderGeometry(11.6, 11.6, 0.28, 48), rimMat);
  magRing.position.set(0, 0.05, 0);
  magRing.receiveShadow = true;
  group.add(magRing);

  const magCore = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 8.8, 0.32, 48), coreMat);
  magCore.position.set(0, 0.07, 0);
  group.add(magCore);

  // Subtle magnet alignment ring
  const guide = new THREE.Mesh(
    new THREE.TorusGeometry(9.8, 0.2, 12, 48),
    new THREE.MeshBasicMaterial({ color: '#7c6aa8', transparent: true, opacity: 0.55 })
  );
  guide.rotation.x = Math.PI / 2;
  guide.position.set(0, 0.20, 0);
  group.add(guide);

  // Glowing magnetic snap ring around the black circular magnet plate
  const snapRingMat = new THREE.MeshBasicMaterial({
    color: '#7c6aa8',
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
  });
  const snapRing = new THREE.Mesh(new THREE.RingGeometry(17.4, 19.2, 56), snapRingMat);
  snapRing.rotation.x = -Math.PI / 2;
  snapRing.position.set(0, -1.05, 0);
  group.add(snapRing);
  group.userData.snapRing = snapRing;
  group.userData.snapRingMat = snapRingMat;

  return group;
}

function createSteelDeskTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Powder-coated white-steel kids desk surface
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#f9fafd');
  grad.addColorStop(1, '#eef1f7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle steel desk border & micro-grid reference lines
  ctx.strokeStyle = 'rgba(195, 202, 220, 0.45)';
  ctx.lineWidth = 2;
  for (let i = 64; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  ctx.strokeStyle = '#d5dbe8';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 506);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildDeskProps() {
  const root = new THREE.Group();

  // 1. Crayons & Colored Pencils bundle
  const crayonsGroup = new THREE.Group();
  const crayonSpecs = [
    { pos: [-16.0, 38, -5.5], rot: [0.22, 0.1, -0.32], color: '#ff8da1', len: 28, r: 1.45 },
    { pos: [-13.6, 37, -3.8], rot: [0.15, -0.2, -0.20], color: '#ffd166', len: 26, r: 1.35 },
    { pos: [16.0, 38, -5.5], rot: [0.22, -0.1, 0.32], color: '#7bdff2', len: 28, r: 1.45 },
    { pos: [13.6, 37, -3.8], rot: [0.15, 0.2, 0.20], color: '#a8e6cf', len: 26, r: 1.35 },
  ];

  crayonSpecs.forEach((c) => {
    const item = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.45, metalness: 0.05 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#f7d9b5', roughness: 0.65 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(c.r, c.r, c.len, 18), bodyMat);
    shaft.castShadow = true;
    item.add(shaft);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(c.r, 3.6, 18), woodMat);
    cone.position.y = c.len / 2 + 1.8;
    cone.castShadow = true;
    item.add(cone);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(c.r * 0.42, 1.5, 16), bodyMat);
    tip.position.y = c.len / 2 + 3.0;
    item.add(tip);
    item.position.set(...c.pos);
    item.rotation.set(...c.rot);
    crayonsGroup.add(item);
  });
  root.add(crayonsGroup);

  // 2. Cute Drawing / Memo Card
  const noteGroup = new THREE.Group();
  const cardCanvas = document.createElement('canvas');
  cardCanvas.width = 512;
  cardCanvas.height = 384;
  const ctx = cardCanvas.getContext('2d');
  ctx.fillStyle = '#fffdf5';
  ctx.fillRect(0, 0, 512, 384);
  ctx.strokeStyle = '#d8c7f7';
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 484, 356);
  ctx.fillStyle = '#5a4684';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★ 오늘의 책상 약속 ★', 256, 108);
  ctx.fillStyle = '#7e6ca6';
  ctx.font = '32px sans-serif';
  ctx.fillText('1. 색연필 꼬아서 정리하기', 256, 192);
  ctx.fillText('2. 꼬옥토와 책 읽고 굿나잇!', 256, 255);
  ctx.fillStyle = '#f39bb4';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('참 잘했어요 ♥', 256, 326);

  const cardTex = new THREE.CanvasTexture(cardCanvas);
  cardTex.colorSpace = THREE.SRGBColorSpace;
  const cardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(24, 18, 0.7),
    [
      new THREE.MeshStandardMaterial({ color: '#f3ebd8' }),
      new THREE.MeshStandardMaterial({ color: '#f3ebd8' }),
      new THREE.MeshStandardMaterial({ color: '#f3ebd8' }),
      new THREE.MeshStandardMaterial({ color: '#f3ebd8' }),
      new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.55 }),
      new THREE.MeshStandardMaterial({ color: '#f3ebd8' }),
    ]
  );
  cardMesh.position.set(0, 44, 14);
  cardMesh.rotation.x = -0.18;
  cardMesh.castShadow = true;
  noteGroup.add(cardMesh);
  root.add(noteGroup);

  // 3. White Steel Desk (`화이트 철제 책상`) replacing the vertical pegboard wall
  const deskGroup = new THREE.Group();
  const steelTex = createSteelDeskTexture();
  const desktopMesh = new THREE.Mesh(
    new THREE.BoxGeometry(196, 3.2, 134),
    new THREE.MeshStandardMaterial({ map: steelTex, roughness: 0.36, metalness: 0.24 })
  );
  desktopMesh.position.set(0, -2.85, -4);
  desktopMesh.receiveShadow = true;
  deskGroup.add(desktopMesh);

  // Brushed steel desk edge frame
  const deskFrame = new THREE.Mesh(
    new THREE.BoxGeometry(200, 2.6, 138),
    new THREE.MeshStandardMaterial({ color: '#dde2ee', roughness: 0.38, metalness: 0.34 })
  );
  deskFrame.position.set(0, -3.5, -4);
  deskGroup.add(deskFrame);

  // Subtle steel desk back rail at rear edge (never flips product sideways)
  const backRail = new THREE.Mesh(
    new THREE.BoxGeometry(196, 12, 2.2),
    new THREE.MeshStandardMaterial({ color: '#e9edf5', roughness: 0.42, metalness: 0.26 })
  );
  backRail.position.set(0, 3.2, -69);
  backRail.receiveShadow = true;
  deskGroup.add(backRail);

  root.add(deskGroup);

  return {
    root,
    crayonsGroup,
    noteGroup,
    deskGroup,
  };
}
