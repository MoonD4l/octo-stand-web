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
 * Exactly 3 suction pads along the inner/front surface of EVERY tentacle ('left', 'right', 'neck').
 */
export function buildTentacleAttachments(side, suctionMat) {
  const group = new THREE.Group();

  let inwardDir;
  let padSpecs;

  if (side === 'neck') {
    inwardDir = new THREE.Vector3(0, 0, 1).normalize();
    padSpecs = [
      { t: 0.32, radius: 1.82, offset: 3.55 },
      { t: 0.50, radius: 1.70, offset: 3.12 },
      { t: 0.68, radius: 1.56, offset: 2.62 },
    ];
  } else {
    const isRight = side === 'right';
    inwardDir = new THREE.Vector3(isRight ? -0.78 : 0.78, 0, 0.62).normalize();
    padSpecs = [
      { t: 0.38, radius: 2.05, offset: 4.14 },
      { t: 0.60, radius: 1.95, offset: 4.10 },
      { t: 0.82, radius: 1.84, offset: 4.04 },
    ];
  }

  const pads = padSpecs.map((spec, idx) => {
    const geo = createSuctionPadGeometry(spec.radius, 0.85);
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

function createButtonIconTexture(symbol, bgHex, fgHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = fgHex;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(128, 128, 92, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = fgHex;
  ctx.font = 'bold 110px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 128, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSingleSuctionButton(action, suctionMat, capMat, ringColor, padRadius = 2.65) {
  const btnGroup = new THREE.Group();

  const cup = new THREE.Mesh(createSuctionPadGeometry(padRadius, 1.05), suctionMat);
  cup.castShadow = true;
  cup.userData.buttonAction = action;
  btnGroup.add(cup);

  const face = new THREE.Mesh(
    new THREE.CylinderGeometry(padRadius * 0.64, padRadius * 0.64, 0.28, 28),
    capMat
  );
  face.position.y = 0.42;
  face.userData.buttonAction = action;
  btnGroup.add(face);

  const glowRing = new THREE.Mesh(
    new THREE.TorusGeometry(padRadius * 0.76, 0.16, 12, 32),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.78,
    })
  );
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 0.56;
  glowRing.userData.buttonAction = action;
  btnGroup.add(glowRing);

  return { action, btnGroup, glowRing, capMat };
}

/**
 * Builds:
 * - Power/Bluetooth suction button on front-left of body (-10.5, 8.3, 18.3)
 * - Light suction button mounted directly onto the lamp tentacle (lampNeck)
 */
export function buildSuctionButtons(suctionMat) {
  const powerTex = createButtonIconTexture('⏻', '#f2effa', '#5f49a8');
  const lightTex = createButtonIconTexture('☀', '#fff6e8', '#d9822b');

  const powerCapMat = new THREE.MeshStandardMaterial({
    map: powerTex,
    roughness: 0.4,
    emissive: new THREE.Color('#6ee7ff'),
    emissiveIntensity: 0.2,
  });

  const lightCapMat = new THREE.MeshStandardMaterial({
    map: lightTex,
    roughness: 0.4,
    emissive: new THREE.Color('#ffd08a'),
    emissiveIntensity: 0.25,
  });

  const powerBtn = createSingleSuctionButton('power', suctionMat, powerCapMat, '#5eead4', 2.75);
  powerBtn.btnGroup.position.set(-10.5, 8.3, 18.3);
  powerBtn.btnGroup.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(-0.48, 0.28, 0.83).normalize()
  );

  const lightBtn = createSingleSuctionButton('light', suctionMat, lightCapMat, '#ffcf7d', 2.35);
  lightBtn.t = 0.78;
  lightBtn.offset = 2.65;
  lightBtn.localDir = new THREE.Vector3(0.86, 0.06, 0.50).normalize();

  return { powerBtn, lightBtn };
}

export function updateLampLightButton(neckRig, lightBtn, bounce = 0) {
  const frame = neckRig.getFrameAt(lightBtn.t);
  _worldDir.copy(lightBtn.localDir).applyQuaternion(frame.quaternion).normalize();
  lightBtn.btnGroup.position.copy(frame.position).addScaledVector(_worldDir, lightBtn.offset);
  _rotQ.setFromUnitVectors(_upVec, _worldDir);
  lightBtn.btnGroup.quaternion.copy(_rotQ);
  lightBtn.btnGroup.scale.setScalar(1 - bounce * 0.18);
}

/**
 * Builds the modular rounded spherical head assembly socket inside the Rhino bowl (Y ~ 8.57..16.29)
 * & matching curved magnetic cap under headDome (R ~ 12.0).
 */
function createCurvedMagnetDishGeometry(sphereR = 11.9, maxTheta = 0.44, thickness = 0.22) {
  const pts = [];
  const steps = 12;
  const centerY = 20.57;
  for (let i = 0; i <= steps; i++) {
    const th = (i / steps) * maxTheta;
    pts.push(new THREE.Vector2(Math.sin(th) * sphereR, centerY - Math.cos(th) * sphereR));
  }
  for (let i = steps; i >= 0; i--) {
    const th = (i / steps) * maxTheta;
    const r = sphereR - thickness;
    pts.push(new THREE.Vector2(Math.sin(th) * r, centerY - Math.cos(th) * r));
  }
  const geo = new THREE.LatheGeometry(pts, 40);
  geo.computeVertexNormals();
  return geo;
}

export function buildHeadAssemblyModules(rimMat, coreMat) {
  // Smooth rounded concave cradle magnet inside baseHub's spherical bowl (y = 8.57..16.29)
  const bodySocket = new THREE.Group();

  const bowlRim = new THREE.Mesh(
    new THREE.TorusGeometry(11.35, 0.22, 12, 48),
    new THREE.MeshStandardMaterial({ color: '#d7d1e8', roughness: 0.42, metalness: 0.2 })
  );
  bowlRim.rotation.x = Math.PI / 2;
  bowlRim.position.set(0, 16.28, 0);
  bodySocket.add(bowlRim);

  // Curved inner speaker/alignment ring hugging the bowl curve
  const cradleRing = new THREE.Mesh(
    createCurvedMagnetDishGeometry(11.92, 0.62, 0.16),
    rimMat
  );
  bodySocket.add(cradleRing);

  // Curved center magnet disc flush at the bottom of the rounded bowl
  const cradleMagnet = new THREE.Mesh(
    createCurvedMagnetDishGeometry(11.86, 0.36, 0.22),
    coreMat
  );
  bodySocket.add(cradleMagnet);

  // Smooth rounded spherical magnetic cap hugging the bottom of headDome
  const headConnector = new THREE.Group();

  const headCapRim = new THREE.Mesh(
    createCurvedMagnetDishGeometry(12.06, 0.56, 0.14),
    rimMat
  );
  headConnector.add(headCapRim);

  const headCenterMagnet = new THREE.Mesh(
    createCurvedMagnetDishGeometry(12.08, 0.34, 0.18),
    coreMat
  );
  headConnector.add(headCenterMagnet);

  return { bodySocket, headConnector };
}

/**
 * Builds modular snap sockets on the body + base plug handles for the 3 rear tentacles.
 */
export function buildRearModuleSockets(rimMat, coreMat) {
  const specs = {
    left: { pos: new THREE.Vector3(-13.6, 4.4, -10.5), dir: new THREE.Vector3(-0.22, 0.96, -0.14).normalize() },
    right: { pos: new THREE.Vector3(14.3, 4.4, -10.4), dir: new THREE.Vector3(0.22, 0.96, -0.14).normalize() },
    neck: { pos: new THREE.Vector3(0.0, 4.4, -18.0), dir: new THREE.Vector3(0.0, 0.90, -0.44).normalize() },
  };

  const sockets = {};
  const plugs = {};
  const handleMeshes = [];

  for (const [arm, spec] of Object.entries(specs)) {
    const q = new THREE.Quaternion().setFromUnitVectors(_upVec, spec.dir);

    // Body socket ring
    const sockGroup = new THREE.Group();
    sockGroup.position.copy(spec.pos);
    sockGroup.quaternion.copy(q);

    const sockCup = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 5.9, 1.0, 28),
      new THREE.MeshStandardMaterial({ color: '#333640', roughness: 0.7, metalness: 0.25 })
    );
    sockCup.userData.rearModuleHandle = { arm, isSocket: true };
    sockGroup.add(sockCup);

    const sockMag = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 1.12, 24), coreMat);
    sockMag.userData.rearModuleHandle = { arm, isSocket: true };
    sockGroup.add(sockMag);

    const snapRingMat = new THREE.MeshBasicMaterial({
      color: '#5eead4',
      transparent: true,
      opacity: 0.0,
    });
    const snapRing = new THREE.Mesh(new THREE.TorusGeometry(6.1, 0.35, 12, 32), snapRingMat);
    snapRing.rotation.x = Math.PI / 2;
    snapRing.position.y = 0.55;
    sockGroup.add(snapRing);

    handleMeshes.push(sockCup, sockMag);
    sockets[arm] = { group: sockGroup, snapRingMat, anchor: spec.pos.clone(), dir: spec.dir.clone() };

    // Module plug collar + clickable/draggable release collar
    const plugGroup = new THREE.Group();
    plugGroup.position.copy(spec.pos);
    plugGroup.quaternion.copy(q);

    const collarMat = new THREE.MeshStandardMaterial({
      color: '#cfd6e4',
      roughness: 0.38,
      metalness: 0.48,
    });
    const plugRing = new THREE.Mesh(new THREE.TorusGeometry(5.35, 0.46, 12, 28), collarMat);
    plugRing.rotation.x = Math.PI / 2;
    plugRing.position.y = 1.65;
    plugRing.userData.rearModuleHandle = { arm };
    plugGroup.add(plugRing);

    const plugPin = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.4, 1.8, 20), coreMat);
    plugPin.position.y = -0.35;
    plugPin.userData.rearModuleHandle = { arm };
    plugGroup.add(plugPin);

    // Wider invisible hit collar around the joint for effortless mouse/touch grabbing
    const hitCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(6.6, 6.6, 4.6, 18),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitCollar.position.y = 1.4;
    hitCollar.userData.rearModuleHandle = { arm };
    plugGroup.add(hitCollar);

    handleMeshes.push(plugRing, plugPin, hitCollar);
    plugs[arm] = { group: plugGroup, collarMat, plugRing };
  }

  return { sockets, plugs, handleMeshes };
}

function createMagSafeArray(group, ySurface, puckRadius = 2.4, ringRadius = 8.4, includeGuideBar = true) {
  const puckMat = new THREE.MeshStandardMaterial({
    color: '#2d313a',
    roughness: 0.36,
    metalness: 0.65,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#6e7787',
    roughness: 0.3,
    metalness: 0.78,
  });

  // Outer MagSafe ring
  const outerRing = new THREE.Mesh(new THREE.RingGeometry(11.0, 12.2, 48), rimMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = ySurface + 0.02;
  group.add(outerRing);

  // 4 MagSafe circular magnet pucks
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const cx = Math.cos(ang) * ringRadius;
    const cz = Math.sin(ang) * ringRadius;

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(puckRadius + 0.35, puckRadius + 0.35, 0.14, 28), rimMat);
    rim.position.set(cx, ySurface, cz);
    group.add(rim);

    const puck = new THREE.Mesh(new THREE.CylinderGeometry(puckRadius, puckRadius, 0.18, 28), puckMat);
    puck.position.set(cx, ySurface + 0.02, cz);
    group.add(puck);
  }

  if (includeGuideBar) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 3.2), rimMat);
    bar.position.set(0, ySurface + 0.02, 13.6);
    group.add(bar);
  }
}

/**
 * Builds the underside matte-black plate + 4 MagSafe circular magnets on the octopus body.
 */
export function buildOctoBodyUndersideMagnet() {
  const group = new THREE.Group();
  const basePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(12.8, 12.8, 0.24, 48),
    new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.88, metalness: 0.08 })
  );
  basePlate.position.set(0, 0.18, 0);
  group.add(basePlate);

  // Underside MagSafe array faces downward (-Y)
  const arrayGroup = new THREE.Group();
  arrayGroup.rotation.x = Math.PI;
  arrayGroup.position.y = 0.08;
  createMagSafeArray(arrayGroup, 0.04, 2.25, 7.6, false);
  group.add(arrayGroup);
  return group;
}

/**
 * Builds a Matte-Black Flat Magnetic Dock Plate with 4 MagSafe-style circular magnets.
 */
export function buildDetachableMagneticDock() {
  const group = new THREE.Group();

  const matteBlackMat = new THREE.MeshStandardMaterial({
    color: '#181a1f',
    roughness: 0.90,
    metalness: 0.06,
  });

  // Flat matte-black circular baseplate
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(17.8, 18.2, 0.68, 60), matteBlackMat);
  pad.position.set(0, -0.34, 0);
  pad.receiveShadow = true;
  pad.castShadow = true;
  group.add(pad);

  // Subtle chamfer ring
  const edgeRing = new THREE.Mesh(
    new THREE.TorusGeometry(17.8, 0.16, 10, 60),
    new THREE.MeshStandardMaterial({ color: '#2c303a', roughness: 0.75, metalness: 0.2 })
  );
  edgeRing.rotation.x = Math.PI / 2;
  edgeRing.position.y = -0.02;
  group.add(edgeRing);

  createMagSafeArray(group, 0.04, 2.4, 8.2, true);

  // Dynamic snap ring highlighted when approaching snap zone
  const snapGuideMat = new THREE.MeshBasicMaterial({
    color: '#5eead4',
    transparent: true,
    opacity: 0.22,
  });
  const snapGuide = new THREE.Mesh(new THREE.TorusGeometry(14.5, 0.24, 12, 56), snapGuideMat);
  snapGuide.rotation.x = Math.PI / 2;
  snapGuide.position.y = 0.08;
  group.add(snapGuide);
  group.userData.snapGuideMat = snapGuideMat;

  return group;
}

export function buildDeskProps() {
  const root = new THREE.Group();

  // 1. Crayons & Colored Pencils bundle (aligned for upward spiral coils)
  const crayonsGroup = new THREE.Group();
  const crayonSpecs = [
    { pos: [-19.5, 42, -5.0], rot: [0.16, 0.1, -0.18], color: '#ff8da1', len: 28, r: 1.45 },
    { pos: [-17.2, 41, -3.2], rot: [0.12, -0.15, -0.12], color: '#ffd166', len: 26, r: 1.35 },
    { pos: [19.5, 42, -5.0], rot: [0.16, -0.1, 0.18], color: '#7bdff2', len: 28, r: 1.45 },
    { pos: [17.2, 41, -3.2], rot: [0.12, 0.15, 0.12], color: '#a8e6cf', len: 26, r: 1.35 },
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

  // 2. Kids' Pastel Glasses + Scrunchie
  const glassesGroup = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#ff9ebb', roughness: 0.35, metalness: 0.08 });
  const lensMat = new THREE.MeshPhysicalMaterial({ color: '#e8f6ff', transparent: true, opacity: 0.42, roughness: 0.1 });

  const leftRim = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.65, 16, 36), frameMat);
  leftRim.position.set(-6.4, 48, 8.5);
  glassesGroup.add(leftRim);
  const rightRim = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.65, 16, 36), frameMat);
  rightRim.position.set(6.4, 48, 8.5);
  glassesGroup.add(rightRim);
  const leftLens = new THREE.Mesh(new THREE.CircleGeometry(4.4, 28), lensMat);
  leftLens.position.set(-6.4, 48, 8.5);
  glassesGroup.add(leftLens);
  const rightLens = new THREE.Mesh(new THREE.CircleGeometry(4.4, 28), lensMat);
  rightLens.position.set(6.4, 48, 8.5);
  glassesGroup.add(rightLens);
  const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 3.6, 12), frameMat);
  bridge.rotation.z = Math.PI / 2;
  bridge.position.set(0, 48.6, 8.5);
  glassesGroup.add(bridge);

  const templeGeo = new THREE.CylinderGeometry(0.42, 0.42, 18, 12);
  templeGeo.rotateX(Math.PI / 2);
  const templeL = new THREE.Mesh(templeGeo, frameMat);
  templeL.position.set(-11.2, 48.2, -0.5);
  glassesGroup.add(templeL);
  const templeR = new THREE.Mesh(templeGeo, frameMat);
  templeR.position.set(11.2, 48.2, -0.5);
  glassesGroup.add(templeR);

  const scrunchie = new THREE.Mesh(
    new THREE.TorusGeometry(3.4, 1.2, 16, 28),
    new THREE.MeshStandardMaterial({ color: '#ffd670', roughness: 0.7 })
  );
  scrunchie.position.set(17.5, 42, 4.5);
  scrunchie.rotation.set(0.7, 0.2, 0.4);
  glassesGroup.add(scrunchie);
  root.add(glassesGroup);

  // 3. Cute Drawing / Memo Card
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
  ctx.fillText('2. 자장가 들으며 굿나잇!', 256, 255);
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

  // 4. Magnetic Steel Wall Board + Wall MagSafe Target Plate at z = -44
  const wallGroup = new THREE.Group();
  wallGroup.position.set(0, 0, -44);

  const boardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(132, 98, 2.2),
    new THREE.MeshStandardMaterial({ color: '#eef1f6', roughness: 0.45, metalness: 0.22 })
  );
  boardMesh.position.set(0, 48, -1.2);
  boardMesh.receiveShadow = true;
  wallGroup.add(boardMesh);

  const boardFrame = new THREE.Mesh(
    new THREE.BoxGeometry(136, 102, 1.5),
    new THREE.MeshStandardMaterial({ color: '#e2d1be', roughness: 0.62 })
  );
  boardFrame.position.set(0, 48, -2.1);
  wallGroup.add(boardFrame);

  // Matte-black MagSafe target plate on wall (centered at y = 42)
  const wallMagnetPad = buildDetachableMagneticDock();
  wallMagnetPad.rotation.x = Math.PI / 2;
  wallMagnetPad.position.set(0, 42, 0.25);
  wallGroup.add(wallMagnetPad);
  wallGroup.userData.wallSnapGuideMat = wallMagnetPad.userData.snapGuideMat;

  root.add(wallGroup);

  return {
    root,
    crayonsGroup,
    glassesGroup,
    noteGroup,
    wallGroup,
  };
}
