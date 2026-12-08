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
 * (No separate tip sphere — blunt tip is integrated cleanly in the tentacle mesh!)
 */
export function buildTentacleAttachments(side, suctionMat) {
  const group = new THREE.Group();
  const isRight = side === 'right';
  const inwardDir = new THREE.Vector3(isRight ? -0.78 : 0.78, 0, 0.62).normalize();

  const padSpecs = [
    { t: 0.34, radius: 2.05, offset: 4.15 },
    { t: 0.48, radius: 1.98, offset: 4.10 },
    { t: 0.62, radius: 1.92, offset: 4.08 },
    { t: 0.76, radius: 1.85, offset: 4.05 },
    { t: 0.89, radius: 1.75, offset: 3.98 },
  ];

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

/**
 * Builds two suction-pad-shaped interactive buttons on front-left & front-right of baseHub:
 * - Power/Bluetooth button (-10.6, 8.2, 18.2)
 * - Light button (+10.6, 8.2, 18.2)
 */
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

export function buildSuctionButtons(suctionMat) {
  const group = new THREE.Group();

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

  const specs = [
    {
      action: 'power',
      pos: new THREE.Vector3(-10.5, 8.3, 18.3),
      normal: new THREE.Vector3(-0.48, 0.28, 0.83).normalize(),
      capMat: powerCapMat,
    },
    {
      action: 'light',
      pos: new THREE.Vector3(10.5, 8.3, 18.3),
      normal: new THREE.Vector3(0.48, 0.28, 0.83).normalize(),
      capMat: lightCapMat,
    },
  ];

  const buttons = specs.map((s) => {
    const btnGroup = new THREE.Group();
    btnGroup.position.copy(s.pos);
    btnGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), s.normal);

    const cup = new THREE.Mesh(createSuctionPadGeometry(2.75, 1.1), suctionMat);
    cup.castShadow = true;
    cup.userData.buttonAction = s.action;
    btnGroup.add(cup);

    const face = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.28, 28), s.capMat);
    face.position.y = 0.42;
    face.userData.buttonAction = s.action;
    btnGroup.add(face);

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.16, 12, 32),
      new THREE.MeshBasicMaterial({
        color: s.action === 'power' ? '#5eead4' : '#ffcf7d',
        transparent: true,
        opacity: 0.75,
      })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.56;
    glowRing.userData.buttonAction = s.action;
    btnGroup.add(glowRing);

    group.add(btnGroup);
    return { action: s.action, btnGroup, glowRing, capMat: s.capMat };
  });

  return { group, buttons };
}

/**
 * Builds the modular head assembly socket on baseHub & matching plug under headDome
 */
export function buildHeadAssemblyModules(rimMat, coreMat) {
  // Socket inside baseHub top (Y ~ 15.8)
  const bodySocket = new THREE.Group();
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.6, 0.9, 40), rimMat);
  collar.position.set(0, 16.05, 0);
  bodySocket.add(collar);

  // Speaker grille inner disc
  const grille = new THREE.Mesh(
    new THREE.CylinderGeometry(6.8, 6.8, 1.05, 36),
    new THREE.MeshStandardMaterial({ color: '#47425c', roughness: 0.55, metalness: 0.25 })
  );
  grille.position.set(0, 16.12, 0);
  bodySocket.add(grille);

  // Center magnetic snap post
  const snapPost = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 1.8, 24), coreMat);
  snapPost.position.set(0, 16.7, 0);
  bodySocket.add(snapPost);

  // Plug under headDome (Y ~ 8.6..10.2)
  const headConnector = new THREE.Group();
  const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 8.2, 0.7, 36), rimMat);
  baseRing.position.set(0, 9.2, 0);
  headConnector.add(baseRing);

  const innerMagnet = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 0.85, 24), coreMat);
  innerMagnet.position.set(0, 9.0, 0);
  headConnector.add(innerMagnet);

  return { bodySocket, headConnector };
}

/**
 * Builds the underside magnet ring attached directly to the octopus body (Y ~ 0.12)
 */
export function buildOctoBodyUndersideMagnet(rimMat, coreMat) {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.5, 0.22, 48), rimMat);
  ring.position.set(0, 0.20, 0);
  group.add(ring);

  const core = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 0.26, 48), coreMat);
  core.position.set(0, 0.14, 0);
  group.add(core);
  return group;
}

/**
 * Builds the separate, detachable Magnetic Base Plate Dock (`자석 바닥판`)
 */
export function buildDetachableMagneticDock(rimMat, coreMat) {
  const group = new THREE.Group();

  // Outer soft silicone base dock pad
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(16.0, 16.8, 1.15, 56),
    new THREE.MeshPhysicalMaterial({
      color: '#ede8f5',
      roughness: 0.55,
      clearcoat: 0.08,
    })
  );
  pad.position.set(0, -0.58, 0);
  pad.receiveShadow = true;
  pad.castShadow = true;
  group.add(pad);

  // Brushed neodymium magnetic ring on top of dock
  const magRing = new THREE.Mesh(new THREE.CylinderGeometry(11.4, 11.4, 0.28, 48), rimMat);
  magRing.position.set(0, 0.04, 0);
  magRing.receiveShadow = true;
  group.add(magRing);

  const magCore = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7.6, 0.32, 48), coreMat);
  magCore.position.set(0, 0.06, 0);
  group.add(magCore);

  // Subtle magnet guide torus
  const guide = new THREE.Mesh(
    new THREE.TorusGeometry(9.6, 0.22, 12, 48),
    new THREE.MeshBasicMaterial({ color: '#8b68e8', transparent: true, opacity: 0.5 })
  );
  guide.rotation.x = Math.PI / 2;
  guide.position.set(0, 0.18, 0);
  group.add(guide);

  return group;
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

  // 4. Magnetic Steel Wall Plate
  const wallGroup = new THREE.Group();
  const boardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(124, 104, 2.4),
    new THREE.MeshStandardMaterial({ color: '#f2f4f8', roughness: 0.45, metalness: 0.25 })
  );
  boardMesh.position.set(0, 50, -2.0);
  boardMesh.receiveShadow = true;
  wallGroup.add(boardMesh);

  const boardFrame = new THREE.Mesh(
    new THREE.BoxGeometry(128, 108, 1.6),
    new THREE.MeshStandardMaterial({ color: '#e5d4c0', roughness: 0.6 })
  );
  boardFrame.position.set(0, 50, -2.9);
  wallGroup.add(boardFrame);
  root.add(wallGroup);

  return {
    root,
    crayonsGroup,
    glassesGroup,
    noteGroup,
    wallGroup,
  };
}
