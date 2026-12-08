import * as THREE from 'three';

export const EXAMPLE_ITEMS = [
  {
    id: 'crayon',
    label: '크레파스',
    emoji: '🖍️',
    defaultPad: { side: 'right', padIndex: 1 },
    recommendedCurl: 265,
    clearanceRadius: 1.75,
  },
  {
    id: 'pencil',
    label: '색연필',
    emoji: '✏️',
    defaultPad: { side: 'left', padIndex: 1 },
    recommendedCurl: 265,
    clearanceRadius: 1.35,
  },
  {
    id: 'scissors',
    label: '안전가위',
    emoji: '✂️',
    defaultPad: { side: 'right', padIndex: 0 },
    recommendedCurl: 185,
    clearanceRadius: 1.15,
  },
  {
    id: 'glasses',
    label: '안경',
    emoji: '👓',
    defaultPad: { side: 'left', padIndex: 2 },
    recommendedCurl: 95,
    clearanceRadius: 1.2,
  },
  {
    id: 'scrunchie',
    label: '머리끈',
    emoji: '🎀',
    defaultPad: { side: 'right', padIndex: 2 },
    recommendedCurl: 115,
    clearanceRadius: 1.25,
  },
  {
    id: 'card',
    label: '그림카드',
    emoji: '⭐',
    defaultPad: { side: 'left', padIndex: 2 },
    recommendedCurl: 65,
    clearanceRadius: 0.75,
  },
];

export function getPropSpec(type) {
  return EXAMPLE_ITEMS.find((it) => it.id === type) || EXAMPLE_ITEMS[0];
}

function tagAllChildren(group, itemUid) {
  group.traverse((obj) => {
    obj.userData.attachedItemUid = itemUid;
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

/**
 * Builds a 3D prop anchored at (0, 0, 0) in suction-pad local coordinates
 * (+Y points outward from the suction cup face; cup rim sits at y = 0.72..0.85).
 */
export function buildExampleItemMesh(type, itemUid, variantIndex = 0) {
  const g = new THREE.Group();
  const crayonPalette = ['#ff8da1', '#ffd166', '#7bdff2', '#a8e6cf', '#c4a7f5'];
  const colorHex = crayonPalette[variantIndex % crayonPalette.length];

  if (type === 'crayon') {
    const waxMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 });
    const paperMat = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.65 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 19, 20), waxMat);
    body.rotation.z = Math.PI / 2;
    body.position.y = 1.92;
    g.add(body);

    const wrapper = new THREE.Mesh(new THREE.CylinderGeometry(1.76, 1.76, 12.5, 20), paperMat);
    wrapper.rotation.z = Math.PI / 2;
    wrapper.position.y = 1.92;
    g.add(wrapper);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(1.7, 3.8, 20), waxMat);
    tip.rotation.z = -Math.PI / 2;
    tip.position.set(11.4, 1.92, 0);
    g.add(tip);
  } else if (type === 'pencil') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#f6d6b0', roughness: 0.65 });
    const eraserMat = new THREE.MeshStandardMaterial({ color: '#ff9ebb', roughness: 0.6 });

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 24, 6), bodyMat);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.y = 1.55;
    g.add(shaft);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.3, 3.6, 16), woodMat);
    cone.rotation.z = -Math.PI / 2;
    cone.position.set(13.8, 1.55, 0);
    g.add(cone);

    const lead = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.5, 16), bodyMat);
    lead.rotation.z = -Math.PI / 2;
    lead.position.set(15.0, 1.55, 0);
    g.add(lead);

    const eraser = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 2.4, 16), eraserMat);
    eraser.rotation.z = Math.PI / 2;
    eraser.position.set(-13.2, 1.55, 0);
    g.add(eraser);
  } else if (type === 'scissors') {
    const handleMat = new THREE.MeshStandardMaterial({ color: '#8ad8c7', roughness: 0.45 });
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#dce4ef', roughness: 0.3, metalness: 0.5 });

    const loop1 = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.55, 12, 24), handleMat);
    loop1.rotation.x = Math.PI / 2;
    loop1.position.set(-5.8, 0.92, -2.5);
    g.add(loop1);

    const loop2 = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.55, 12, 24), handleMat);
    loop2.rotation.x = Math.PI / 2;
    loop2.position.set(-5.8, 0.92, 2.5);
    g.add(loop2);

    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.45, 1.5), bladeMat);
    blade1.position.set(2.5, 0.85, -0.5);
    blade1.rotation.y = 0.08;
    g.add(blade1);

    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.45, 1.5), bladeMat);
    blade2.position.set(2.5, 1.15, 0.5);
    blade2.rotation.y = -0.08;
    g.add(blade2);
  } else if (type === 'glasses') {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#ff9ebb', roughness: 0.35 });
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: '#e6f5ff',
      transparent: true,
      opacity: 0.42,
      roughness: 0.1,
    });
    const rL = new THREE.Mesh(new THREE.TorusGeometry(3.5, 0.5, 14, 30), frameMat);
    rL.position.set(-4.3, 4.35, 0);
    g.add(rL);
    const rR = new THREE.Mesh(new THREE.TorusGeometry(3.5, 0.5, 14, 30), frameMat);
    rR.position.set(4.3, 4.35, 0);
    g.add(rR);
    const lL = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24), lensMat);
    lL.position.set(-4.3, 4.35, 0);
    g.add(lL);
    const lR = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24), lensMat);
    lR.position.set(4.3, 4.35, 0);
    g.add(lR);
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 2.6, 12), frameMat);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 4.85, 0);
    g.add(bridge);
  } else if (type === 'scrunchie') {
    const mat = new THREE.MeshStandardMaterial({ color: '#ffd670', roughness: 0.72 });
    const torus = new THREE.Mesh(new THREE.TorusGeometry(3.2, 1.05, 16, 28), mat);
    torus.position.set(0, 4.5, 0);
    g.add(torus);
  } else if (type === 'card') {
    const cardCanvas = document.createElement('canvas');
    cardCanvas.width = 256;
    cardCanvas.height = 192;
    const ctx = cardCanvas.getContext('2d');
    ctx.fillStyle = '#fffdf2';
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = '#d3bff5';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 176);
    ctx.fillStyle = '#ff9ebb';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★ GOOD! ★', 128, 92);
    ctx.fillStyle = '#6c5899';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('스스로 정리왕', 128, 140);

    const tex = new THREE.CanvasTexture(cardCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(12.5, 9.5, 0.45),
      [
        new THREE.MeshStandardMaterial({ color: '#f3ebd8' }),
        new THREE.MeshStandardMaterial({ color: '#f3ebd8' }),
        new THREE.MeshStandardMaterial({ color: '#f3ebd8' }),
        new THREE.MeshStandardMaterial({ color: '#f3ebd8' }),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }),
        new THREE.MeshStandardMaterial({ color: '#f3ebd8' }),
      ]
    );
    card.position.set(0, 5.05, 0);
    g.add(card);
  }

  tagAllChildren(g, itemUid);
  return g;
}
