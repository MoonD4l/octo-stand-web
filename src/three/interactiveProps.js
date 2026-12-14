import * as THREE from 'three';

/**
 * Creates a pleated scrunchie hair tie mesh whose inner radius (~3.65)
 * hugs the r=4.25 silicone tentacle snugly like a bracelet when snapped.
 */
export function buildInteractiveHairTieMesh() {
  const group = new THREE.Group();

  const geo = new THREE.TorusGeometry(4.68, 1.05, 22, 48);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  // Gentle fabric gathers/ruffles around the torus circumference
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const angle = Math.atan2(v.y, v.x);
    const ruffle = 1 + 0.14 * Math.sin(angle * 16);
    const radialDist = Math.hypot(v.x, v.y);
    if (radialDist > 4.68) {
      v.x *= 1 + 0.08 * Math.sin(angle * 16);
      v.y *= 1 + 0.08 * Math.sin(angle * 16);
    }
    v.z *= ruffle;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();

  const fabricMat = new THREE.MeshPhysicalMaterial({
    color: '#ff9ebb',
    roughness: 0.72,
    metalness: 0.02,
    sheen: 0.55,
    sheenColor: new THREE.Color('#fff5f8'),
  });

  const torus = new THREE.Mesh(geo, fabricMat);
  torus.castShadow = true;
  torus.receiveShadow = true;
  torus.userData.interactiveProp = 'hairTie';
  group.add(torus);

  // Cute accent ribbon knot on one side of the scrunchie
  const knotMat = new THREE.MeshStandardMaterial({ color: '#c4b5fd', roughness: 0.55 });
  const knot = new THREE.Mesh(new THREE.SphereGeometry(1.18, 16, 16), knotMat);
  knot.position.set(5.4, 0, 0);
  knot.scale.set(0.85, 1.15, 0.95);
  knot.castShadow = true;
  knot.userData.interactiveProp = 'hairTie';
  group.add(knot);

  // Invisible larger grab target for smooth mouse & touch dragging
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(6.8, 16, 16),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.userData.interactiveProp = 'hairTie';
  group.add(hitMesh);

  return { group, torus, hitMesh, fabricMat };
}

export const HAIR_TIE_SNAP_T_VALUES = [0.38, 0.54, 0.70, 0.84];

/**
 * Visual snap-zone rings displayed along both purple tentacles while dragging the hair tie.
 */
export function buildHairTieSnapIndicators() {
  const group = new THREE.Group();
  group.visible = false;
  const slots = [];

  for (const side of ['left', 'right']) {
    for (const t of HAIR_TIE_SNAP_T_VALUES) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#8b68e8',
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthTest: false,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(5.15, 0.28, 10, 32), mat);
      ring.renderOrder = 25;
      group.add(ring);
      slots.push({ side, t, ring, mat });
    }
  }

  return { group, slots };
}

function createBookPageTexture(side) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 680;
  const ctx = canvas.getContext('2d');

  // Warm cream paper background
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, 512, 680);

  // Subtle pastel border
  ctx.strokeStyle = side === 'left' ? '#e5dbfa' : '#d6ecf9';
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, 472, 640);

  if (side === 'left') {
    // Ocean scene sky/water gradient box
    const grad = ctx.createLinearGradient(52, 60, 52, 410);
    grad.addColorStop(0, '#eef7ff');
    grad.addColorStop(1, '#d8edff');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(52, 60, 408, 340, 28);
    ctx.fill();

    // Cute sun / bubbles
    ctx.fillStyle = '#ffe599';
    ctx.beginPath();
    ctx.arc(385, 128, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    for (const [bx, by, br] of [
      [120, 140, 14],
      [152, 112, 9],
      [340, 210, 11],
    ]) {
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }

    // Little lavender octopus illustration
    ctx.fillStyle = '#bca7eb';
    ctx.beginPath();
    ctx.arc(256, 240, 62, 0, Math.PI * 2);
    ctx.fill();

    // Tentacles
    ctx.fillStyle = '#f29ab4';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.roundRect(244 + i * 24, 282, 20, 52, 10);
      ctx.fill();
    }

    // Eyes & smile
    ctx.fillStyle = '#2d2640';
    ctx.beginPath();
    ctx.arc(234, 236, 7, 0, Math.PI * 2);
    ctx.arc(278, 236, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#2d2640';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(256, 250, 13, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    // Korean storybook text
    ctx.fillStyle = '#362e4d';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('바닷속 작은 친구', 256, 472);

    ctx.fillStyle = '#6b6282';
    ctx.font = '24px sans-serif';
    ctx.fillText('꼬옥토가 반갑게 인사해요!', 256, 524);
    ctx.fillText('보라색 촉수로 책을 꼭 안아줄게.', 256, 566);
  } else {
    // Right page illustration
    const grad = ctx.createLinearGradient(52, 60, 52, 360);
    grad.addColorStop(0, '#fff5f8');
    grad.addColorStop(1, '#f4ecff');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(52, 60, 408, 300, 28);
    ctx.fill();

    // Coral & stars
    ctx.fillStyle = '#f29ab4';
    ctx.beginPath();
    ctx.roundRect(120, 230, 32, 100, 16);
    ctx.roundRect(156, 255, 26, 75, 13);
    ctx.fill();

    ctx.fillStyle = '#9fc5eb';
    ctx.beginPath();
    ctx.arc(296, 210, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(334, 210);
    ctx.lineTo(372, 182);
    ctx.lineTo(372, 238);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(280, 202, 7, 0, Math.PI * 2);
    ctx.fill();

    // Text
    ctx.fillStyle = '#362e4d';
    ctx.font = 'bold 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('오늘의 그림책 읽기', 256, 434);

    ctx.fillStyle = '#6b6282';
    ctx.font = '24px sans-serif';
    ctx.fillText('“꼬옥토야, 동화 들려줘!”', 256, 492);
    ctx.fillText('바닷속 모험 이야기가 시작돼요.', 256, 534);

    ctx.fillStyle = '#8b68e8';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('★ 2 / 12 ★', 256, 610);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds an illustrated open children's picture book (`width ~ 28`, `height ~ 21`).
 * Local origin `(0, 0, 0)` is the center of the open book.
 */
export function buildPictureBookMesh() {
  const group = new THREE.Group();

  const pageW = 13.8;
  const pageH = 20.6;
  const coverW = 14.4;
  const coverH = 21.4;
  const spreadAngle = 0.16; // gentle open V-spread

  const coverMat = new THREE.MeshStandardMaterial({
    color: '#8ec5eb',
    roughness: 0.55,
    metalness: 0.04,
  });
  const spineMat = new THREE.MeshStandardMaterial({
    color: '#76b3df',
    roughness: 0.52,
  });
  const paperEdgeMat = new THREE.MeshStandardMaterial({ color: '#f5eedc', roughness: 0.72 });

  const leftTex = createBookPageTexture('left');
  const rightTex = createBookPageTexture('right');

  const leftPageMat = new THREE.MeshStandardMaterial({ map: leftTex, roughness: 0.58 });
  const rightPageMat = new THREE.MeshStandardMaterial({ map: rightTex, roughness: 0.58 });

  // Spine cylinder
  const spine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, coverH, 16),
    spineMat
  );
  spine.position.set(0, 0, -0.45);
  spine.castShadow = true;
  spine.userData.interactiveProp = 'pictureBook';
  group.add(spine);

  // Left half (cover + page block)
  const leftWing = new THREE.Group();
  leftWing.rotation.y = spreadAngle;
  const leftCover = new THREE.Mesh(new THREE.BoxGeometry(coverW, coverH, 0.55), coverMat);
  leftCover.position.set(-coverW * 0.5, 0, -0.42);
  leftCover.castShadow = true;
  leftCover.receiveShadow = true;
  leftCover.userData.interactiveProp = 'pictureBook';
  leftWing.add(leftCover);

  const leftPages = new THREE.Mesh(
    new THREE.BoxGeometry(pageW, pageH, 0.95),
    [paperEdgeMat, paperEdgeMat, paperEdgeMat, paperEdgeMat, leftPageMat, paperEdgeMat]
  );
  leftPages.position.set(-pageW * 0.5 - 0.15, 0, 0.34);
  leftPages.castShadow = true;
  leftPages.receiveShadow = true;
  leftPages.userData.interactiveProp = 'pictureBook';
  leftWing.add(leftPages);
  group.add(leftWing);

  // Right half (cover + page block)
  const rightWing = new THREE.Group();
  rightWing.rotation.y = -spreadAngle;
  const rightCover = new THREE.Mesh(new THREE.BoxGeometry(coverW, coverH, 0.55), coverMat);
  rightCover.position.set(coverW * 0.5, 0, -0.42);
  rightCover.castShadow = true;
  rightCover.receiveShadow = true;
  rightCover.userData.interactiveProp = 'pictureBook';
  rightWing.add(rightCover);

  const rightPages = new THREE.Mesh(
    new THREE.BoxGeometry(pageW, pageH, 0.95),
    [paperEdgeMat, paperEdgeMat, paperEdgeMat, paperEdgeMat, rightPageMat, paperEdgeMat]
  );
  rightPages.position.set(pageW * 0.5 + 0.15, 0, 0.34);
  rightPages.castShadow = true;
  rightPages.receiveShadow = true;
  rightPages.userData.interactiveProp = 'pictureBook';
  rightWing.add(rightPages);
  group.add(rightWing);

  // Generous invisible grab collider
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(31, 23, 5.5),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.userData.interactiveProp = 'pictureBook';
  group.add(hitBox);

  return { group };
}

/**
 * Glowing translucent cradle zone shown between the two purple tentacles
 * when the user drags the open picture book.
 */
export function buildBookCradleZoneIndicator() {
  const group = new THREE.Group();
  group.position.set(0, 41.2, 13.8);
  group.rotation.x = -0.18;
  group.visible = false;

  const frameMat = new THREE.MeshBasicMaterial({
    color: '#8b68e8',
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthTest: false,
  });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(29.2, 21.8), frameMat);
  plate.renderOrder = 22;
  group.add(plate);

  const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(29.4, 22.0, 2.2));
  const lineMat = new THREE.LineBasicMaterial({
    color: '#6d4aff',
    transparent: true,
    opacity: 0.78,
  });
  const outline = new THREE.LineSegments(edgeGeo, lineMat);
  outline.renderOrder = 23;
  group.add(outline);

  return { group, frameMat, lineMat };
}
