import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TentacleRig } from '../three/TentacleRig.js';
import { GumballGizmo } from '../three/GumballGizmo.js';
import { buildExampleItemMesh } from '../three/attachedItems.js';
import {
  applyVerticalGradient,
  buildTentacleAttachments,
  updateTentacleAttachments,
  buildSuctionButtons,
  buildHeadAssemblyModules,
  buildOctoBodyUndersideMagnet,
  buildDetachableMagneticDock,
  buildDeskProps,
} from '../three/octoExtras.js';
import { COLOR_THEMES, LAMP_LEVELS } from '../data/presets.js';

function createBufferGeo(partData) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(partData.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(partData.normals, 3));
  geo.setIndex(partData.indices);
  return geo;
}

export default function OctoViewport({
  themeId,
  pose,
  onPoseChange,
  lampLevel,
  autoRotate,
  gumballEnabled,
  selection,
  onSelectPart,
  attachedItems,
  onUpdateAttachedItem,
  onAttachToPad,
  armedItemType,
  activeProp,
  cameraCommand,
  btConnected,
  btPlaying,
  headAssembled,
  onSetHeadAssembled,
  magnetDetached,
  onSetMagnetDetached,
  baseOffset,
  onBaseOffsetChange,
  onPressPowerButton,
  onPressLightButton,
}) {
  const mountRef = useRef(null);
  const stateRef = useRef({});
  stateRef.current = {
    themeId,
    pose,
    lampLevel,
    autoRotate,
    gumballEnabled,
    selection,
    attachedItems,
    armedItemType,
    activeProp,
    btConnected,
    btPlaying,
    headAssembled,
    magnetDetached,
    baseOffset,
    onPoseChange,
    onSelectPart,
    onUpdateAttachedItem,
    onAttachToPad,
    onSetHeadAssembled,
    onSetMagnetDetached,
    onBaseOffsetChange,
    onPressPowerButton,
    onPressLightButton,
  };

  const sceneRefs = useRef(null);
  const [loading, setLoading] = useState(true);
  const [statusPill, setStatusPill] = useState(null);

  // Camera transitions
  useEffect(() => {
    if (!cameraCommand || !sceneRefs.current) return;
    const { camera, controls } = sceneRefs.current;
    const views = {
      front: { pos: [0, 48, 142], target: [0, 38, 0] },
      side: { pos: [125, 48, 36], target: [0, 38, 0] },
      under_magnet: { pos: [20, -34, 82], target: [0, 8, 0] },
      closeup_tentacle: { pos: [50, 52, 70], target: [8, 38, -6] },
      head_assembly: { pos: [0, 54, 118], target: [0, 34, 0] },
    };
    const v = views[cameraCommand.view] || views.front;
    sceneRefs.current.cameraAnim = {
      startPos: camera.position.clone(),
      endPos: new THREE.Vector3(...v.pos),
      startTarget: controls.target.clone(),
      endTarget: new THREE.Vector3(...v.target),
      progress: 0,
    };
  }, [cameraCommand]);

  // Dynamic theme update
  useEffect(() => {
    if (!sceneRefs.current) return;
    const theme = COLOR_THEMES[themeId] || COLOR_THEMES.lavender;
    const { mats, scene, gradientTargets, padMeshes } = sceneRefs.current;
    mats.body.color.set(theme.body);
    mats.legs.color.set(theme.legs);
    mats.tips.color.set(theme.tips);
    mats.suction.color.set(theme.suction);
    mats.lampHousing.color.set(theme.lampHousing);
    mats.eye.color.set(theme.eye);
    mats.magnetRim.color.set(theme.magnetRim);
    mats.magnetCore.color.set(theme.magnetCore);
    scene.background = new THREE.Color(theme.bgTop);

    padMeshes.forEach((m) => m.material.color.set(theme.suction));
    gradientTargets.forEach((gt) => {
      applyVerticalGradient(gt.geometry, theme.legs, theme.body, 3.0, 14.2, gt.restPositions);
    });
  }, [themeId]);

  // Sync attachedItems meshes into the 3D scene
  useEffect(() => {
    if (!sceneRefs.current) return;
    const { attachedItemMap, octoRoot } = sceneRefs.current;
    const currentUids = new Set(attachedItems.map((it) => it.uid));

    // Remove deleted items
    for (const [uid, entry] of attachedItemMap.entries()) {
      if (!currentUids.has(uid)) {
        octoRoot.remove(entry.holder);
        attachedItemMap.delete(uid);
      }
    }

    // Add or update items
    attachedItems.forEach((it, idx) => {
      let entry = attachedItemMap.get(it.uid);
      if (!entry) {
        const holder = new THREE.Group();
        const mesh = buildExampleItemMesh(it.type, it.uid, it.variant ?? idx);
        holder.add(mesh);
        holder.scale.setScalar(0.01);
        octoRoot.add(holder);
        entry = { holder, mesh, pop: 0.01 };
        attachedItemMap.set(it.uid, entry);
      }
      entry.data = it;
    });
  }, [attachedItems]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;
    const initTheme = COLOR_THEMES[stateRef.current.themeId] || COLOR_THEMES.lavender;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initTheme.bgTop);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.5, 800);
    camera.position.set(0, 48, 142);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.target.set(0, 38, 0);
    controls.minDistance = 55;
    controls.maxDistance = 245;
    controls.minPolarAngle = 0.06;
    controls.maxPolarAngle = Math.PI - 0.08;

    const hemiLight = new THREE.HemisphereLight('#ffffff', '#ecdcf8', 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fffbf5', 1.35);
    keyLight.position.set(65, 135, 95);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 20;
    keyLight.shadow.camera.far = 320;
    keyLight.shadow.camera.left = -85;
    keyLight.shadow.camera.right = 85;
    keyLight.shadow.camera.top = 115;
    keyLight.shadow.camera.bottom = -35;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#e6f2ff', 0.65);
    fillLight.position.set(-85, 65, 45);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#ffe8f2', 0.55);
    rimLight.position.set(0, 75, -110);
    scene.add(rimLight);

    const deskDisc = new THREE.Mesh(
      new THREE.CircleGeometry(82, 64),
      new THREE.MeshStandardMaterial({
        color: '#f5ece4',
        roughness: 0.85,
        metalness: 0.02,
        transparent: true,
        opacity: 0.72,
        side: THREE.FrontSide,
      })
    );
    deskDisc.rotation.x = -Math.PI / 2;
    deskDisc.position.y = -1.15;
    deskDisc.receiveShadow = true;
    scene.add(deskDisc);

    const deskBorder = new THREE.Mesh(
      new THREE.RingGeometry(81.4, 82.2, 64),
      new THREE.MeshBasicMaterial({ color: '#e4d5e8', side: THREE.DoubleSide })
    );
    deskBorder.rotation.x = -Math.PI / 2;
    deskBorder.position.y = -1.12;
    scene.add(deskBorder);

    const mats = {
      body: new THREE.MeshPhysicalMaterial({
        color: initTheme.body,
        roughness: 0.56,
        metalness: 0.02,
        clearcoat: 0.08,
        clearcoatRoughness: 0.65,
        sheen: 0.3,
        sheenColor: new THREE.Color('#ffffff'),
        side: THREE.DoubleSide,
      }),
      gradientBody: new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.56,
        metalness: 0.02,
        clearcoat: 0.08,
        clearcoatRoughness: 0.65,
        sheen: 0.3,
        sheenColor: new THREE.Color('#ffffff'),
        side: THREE.DoubleSide,
      }),
      legs: new THREE.MeshPhysicalMaterial({
        color: initTheme.legs,
        roughness: 0.56,
        metalness: 0.02,
        clearcoat: 0.08,
        clearcoatRoughness: 0.65,
        sheen: 0.3,
        sheenColor: new THREE.Color('#ffffff'),
        side: THREE.DoubleSide,
      }),
      tips: new THREE.MeshPhysicalMaterial({
        color: initTheme.tips,
        roughness: 0.52,
        metalness: 0.02,
        clearcoat: 0.12,
        side: THREE.DoubleSide,
      }),
      suction: new THREE.MeshPhysicalMaterial({
        color: initTheme.suction,
        roughness: 0.45,
        metalness: 0.02,
        clearcoat: 0.15,
        side: THREE.DoubleSide,
      }),
      lampHousing: new THREE.MeshPhysicalMaterial({
        color: initTheme.lampHousing,
        roughness: 0.52,
        metalness: 0.04,
        clearcoat: 0.12,
        side: THREE.DoubleSide,
      }),
      lampDiffuser: new THREE.MeshStandardMaterial({
        color: '#fff9ef',
        emissive: new THREE.Color('#ffdca8'),
        emissiveIntensity: 1.15,
        roughness: 0.35,
        side: THREE.DoubleSide,
      }),
      eye: new THREE.MeshPhysicalMaterial({
        color: initTheme.eye,
        roughness: 0.25,
        clearcoat: 0.45,
        side: THREE.DoubleSide,
      }),
      magnetRim: new THREE.MeshStandardMaterial({
        color: initTheme.magnetRim,
        roughness: 0.38,
        metalness: 0.5,
      }),
      magnetCore: new THREE.MeshStandardMaterial({
        color: initTheme.magnetCore,
        roughness: 0.28,
        metalness: 0.78,
      }),
    };

    const wallMountContainer = new THREE.Group();
    scene.add(wallMountContainer);

    const magneticDock = buildDetachableMagneticDock(mats.magnetRim, mats.magnetCore);
    wallMountContainer.add(magneticDock);

    const octoRoot = new THREE.Group();
    wallMountContainer.add(octoRoot);

    const headAssemblyGroup = new THREE.Group();
    octoRoot.add(headAssemblyGroup);

    const propsGroup = buildDeskProps();
    octoRoot.add(propsGroup);
    propsGroup.wallGroup.parent?.remove(propsGroup.wallGroup);
    scene.add(propsGroup.wallGroup);

    const suctionButtons = buildSuctionButtons(mats.suction);
    octoRoot.add(suctionButtons.group);

    const headModules = buildHeadAssemblyModules(mats.magnetRim, mats.magnetCore);
    octoRoot.add(headModules.bodySocket);
    headAssemblyGroup.add(headModules.headConnector);

    const octoUndersideMagnet = buildOctoBodyUndersideMagnet(mats.magnetRim, mats.magnetCore);
    octoRoot.add(octoUndersideMagnet);

    const btLedMat = new THREE.MeshBasicMaterial({ color: '#6ee7ff' });
    const btLed = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 16), btLedMat);
    btLed.position.set(0, 12.6, 12.5);
    octoRoot.add(btLed);

    const soundRings = [];
    for (let i = 0; i < 3; i++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#8b68e8',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(13, 14.2, 48), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 28, 0);
      octoRoot.add(ring);
      soundRings.push({ mesh: ring, mat: ringMat, phase: i * 0.33 });
    }

    // Rhino-style Gumball Gizmo in world space
    const gumball = new GumballGizmo();
    scene.add(gumball.group);

    let disposed = false;
    const animPose = JSON.parse(JSON.stringify(stateRef.current.pose));
    let animWall = animPose.wallMount ? 1 : 0;
    let animHeadLift = stateRef.current.headAssembled ? 0 : 1;
    let animDetachLift = stateRef.current.magnetDetached ? 1 : 0;
    let animOffsetX = stateRef.current.baseOffset?.x || 0;
    let animOffsetZ = stateRef.current.baseOffset?.z || 0;
    let buttonBounce = { power: 0, light: 0 };

    let leftRig = null;
    let rightRig = null;
    let neckRig = null;
    let leftAttach = null;
    let rightAttach = null;
    let lampHeadPivot = null;
    let lampRestTip = new THREE.Vector3();
    let lampPointLight = null;
    let lampSpotLight = null;

    const gradientTargets = [];
    const padMeshes = [];
    const selectableMeshes = [];
    const attachedItemMap = new Map();

    fetch('./models/octo-stand.json')
      .then((res) => res.json())
      .then((data) => {
        if (disposed) return;
        const p = data.parts;

        const addPart = (partData, mat, targetGroup = octoRoot, selectTag = null) => {
          const geo = createBufferGeo(partData);
          const mesh = new THREE.Mesh(geo, mat);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          if (selectTag) {
            mesh.userData.selectPart = selectTag;
            selectableMeshes.push(mesh);
          }
          targetGroup.add(mesh);
          return mesh;
        };

        addPart(p.headDome, mats.body, headAssemblyGroup, { kind: 'head' });
        addPart(p.eyes, mats.eye, headAssemblyGroup, { kind: 'head' });

        const baseHubGeo = createBufferGeo(p.baseHub);
        applyVerticalGradient(baseHubGeo, initTheme.legs, initTheme.body, 3.0, 14.2);
        gradientTargets.push({ geometry: baseHubGeo, restPositions: null });
        const baseHubMesh = new THREE.Mesh(baseHubGeo, mats.gradientBody);
        baseHubMesh.castShadow = true;
        baseHubMesh.receiveShadow = true;
        baseHubMesh.userData.selectPart = { kind: 'body' };
        selectableMeshes.push(baseHubMesh);
        octoRoot.add(baseHubMesh);

        addPart(p.baseBottomPlate, mats.magnetCore, octoRoot, { kind: 'body' });
        addPart(p.legFrontBody, mats.legs, octoRoot, { kind: 'body' });
        addPart(p.legFrontTip, mats.tips, octoRoot, { kind: 'body' });
        addPart(p.legLeftBody, mats.legs, octoRoot, { kind: 'body' });
        addPart(p.legLeftTip, mats.tips, octoRoot, { kind: 'body' });
        addPart(p.legRightBody, mats.legs, octoRoot, { kind: 'body' });
        addPart(p.legRightTip, mats.tips, octoRoot, { kind: 'body' });

        // Left Tentacle
        leftRig = new TentacleRig(p.tentacleLeft, { curlAxis: [0.22, 0, -0.97] });
        applyVerticalGradient(leftRig.geometry, initTheme.legs, initTheme.body, 3.0, 14.2, leftRig.restPositions);
        gradientTargets.push({ geometry: leftRig.geometry, restPositions: leftRig.restPositions });
        const leftMesh = new THREE.Mesh(leftRig.geometry, mats.gradientBody);
        leftMesh.castShadow = true;
        leftMesh.receiveShadow = true;
        leftMesh.userData.selectPart = { kind: 'arm', arm: 'left' };
        selectableMeshes.push(leftMesh);
        octoRoot.add(leftMesh);

        leftAttach = buildTentacleAttachments('left', mats.suction);
        leftAttach.pads.forEach((pad) => padMeshes.push(pad.mesh));
        octoRoot.add(leftAttach.group);

        // Right Tentacle
        rightRig = new TentacleRig(p.tentacleRight, { curlAxis: [0.22, 0, 0.97] });
        applyVerticalGradient(rightRig.geometry, initTheme.legs, initTheme.body, 3.0, 14.2, rightRig.restPositions);
        gradientTargets.push({ geometry: rightRig.geometry, restPositions: rightRig.restPositions });
        const rightMesh = new THREE.Mesh(rightRig.geometry, mats.gradientBody);
        rightMesh.castShadow = true;
        rightMesh.receiveShadow = true;
        rightMesh.userData.selectPart = { kind: 'arm', arm: 'right' };
        selectableMeshes.push(rightMesh);
        octoRoot.add(rightMesh);

        rightAttach = buildTentacleAttachments('right', mats.suction);
        rightAttach.pads.forEach((pad) => padMeshes.push(pad.mesh));
        octoRoot.add(rightAttach.group);

        // Lamp Neck + Lamp Head
        neckRig = new TentacleRig(p.lampNeck, {
          curlAxis: [1, 0, 0],
          lockStart: 0.12,
          lockEnd: 0.34,
          isLampNeck: true,
        });
        applyVerticalGradient(neckRig.geometry, initTheme.legs, initTheme.body, 3.0, 14.2, neckRig.restPositions);
        gradientTargets.push({ geometry: neckRig.geometry, restPositions: neckRig.restPositions });
        const neckMesh = new THREE.Mesh(neckRig.geometry, mats.gradientBody);
        neckMesh.castShadow = true;
        neckMesh.receiveShadow = true;
        neckMesh.userData.selectPart = { kind: 'arm', arm: 'neck' };
        selectableMeshes.push(neckMesh);
        octoRoot.add(neckMesh);

        lampRestTip.copy(neckRig.getFrameAt(1.0).restPosition);
        lampHeadPivot = new THREE.Group();
        const lampHeadLocal = new THREE.Group();
        lampHeadLocal.position.copy(lampRestTip).negate();

        const housingMesh = new THREE.Mesh(createBufferGeo(p.lampHousing), mats.lampHousing);
        housingMesh.castShadow = true;
        housingMesh.receiveShadow = true;
        housingMesh.userData.selectPart = { kind: 'arm', arm: 'neck' };
        selectableMeshes.push(housingMesh);
        lampHeadLocal.add(housingMesh);

        const diffuserMesh = new THREE.Mesh(createBufferGeo(p.lampDiffuser), mats.lampDiffuser);
        diffuserMesh.userData.selectPart = { kind: 'arm', arm: 'neck' };
        selectableMeshes.push(diffuserMesh);
        lampHeadLocal.add(diffuserMesh);

        lampPointLight = new THREE.PointLight('#ffe2b8', 1.4, 150, 1.4);
        lampPointLight.position.set(0, 79, 2);
        lampHeadLocal.add(lampPointLight);

        lampSpotLight = new THREE.SpotLight('#ffdfb0', 2.2, 165, Math.PI * 0.38, 0.65, 1.2);
        lampSpotLight.position.set(0, 80, 1);
        const spotTarget = new THREE.Object3D();
        spotTarget.position.set(0, 0, 8);
        lampHeadLocal.add(spotTarget);
        lampSpotLight.target = spotTarget;
        lampHeadLocal.add(lampSpotLight);

        lampHeadPivot.add(lampHeadLocal);
        octoRoot.add(lampHeadPivot);

        // Populate initial attached items if any
        stateRef.current.attachedItems.forEach((it, idx) => {
          const holder = new THREE.Group();
          const mesh = buildExampleItemMesh(it.type, it.uid, it.variant ?? idx);
          holder.add(mesh);
          octoRoot.add(holder);
          attachedItemMap.set(it.uid, { holder, mesh, pop: 1, data: it });
        });

        setLoading(false);
      });

    // Raycasting & Gumball Drag State
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const dragPlane = new THREE.Plane();
    const planeHit = new THREE.Vector3();

    let activeGumball = null;
    let dragStartHit = new THREE.Vector3();
    let dragStartAngle = 0;
    let dragStartClient = { x: 0, y: 0 };
    let dragStartPose = null;
    let dragStartOffset = null;
    let dragStartItem = null;
    let downPos = { x: 0, y: 0 };
    let hoveredPad = null;

    const getPointerNDC = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const buttonObjects = suctionButtons.buttons.flatMap((b) => b.btnGroup.children);

    const getSelectionWorldAnchor = () => {
      const sel = stateRef.current.selection;
      if (!sel) return null;
      if (sel.kind === 'arm') {
        const rig = sel.arm === 'left' ? leftRig : sel.arm === 'right' ? rightRig : neckRig;
        if (!rig) return null;
        const localPos = rig.getFrameAt(sel.t ?? 0.90).position.clone();
        return octoRoot.localToWorld(localPos);
      }
      if (sel.kind === 'head') {
        return headAssemblyGroup.localToWorld(new THREE.Vector3(0, 22, 0));
      }
      if (sel.kind === 'body') {
        return octoRoot.localToWorld(new THREE.Vector3(0, 8, 0));
      }
      if (sel.kind === 'item') {
        const entry = attachedItemMap.get(sel.uid);
        if (entry) {
          return entry.holder.getWorldPosition(new THREE.Vector3());
        }
      }
      return null;
    };

    const getAngleAroundAxis = (hitWorld, centerWorld, axisVec) => {
      const v = hitWorld.clone().sub(centerWorld);
      const u = new THREE.Vector3(1, 0, 0);
      if (Math.abs(v.dot(axisVec)) > 0.99 || Math.abs(u.dot(axisVec)) > 0.95) {
        u.set(0, 1, 0);
      }
      const e1 = new THREE.Vector3().crossVectors(axisVec, u).normalize();
      const e2 = new THREE.Vector3().crossVectors(axisVec, e1).normalize();
      return Math.atan2(v.dot(e2), v.dot(e1));
    };

    const onPointerDown = (e) => {
      downPos = { x: e.clientX, y: e.clientY };
      getPointerNDC(e);
      raycaster.setFromCamera(pointer, camera);

      // 1. Check Gumball handles first
      if (stateRef.current.gumballEnabled && gumball.group.visible) {
        const gbHits = raycaster.intersectObjects(gumball.hitMeshes, false);
        if (gbHits.length > 0) {
          const gb = gbHits[0].object.userData.gumball;
          activeGumball = gb;
          gumball.setHighlight(gb);
          controls.enabled = false;

          const anchor = gumball.group.position.clone();
          if (gb.type === 'rotate') {
            const axisVec = new THREE.Vector3(
              gb.axis === 'x' ? 1 : 0,
              gb.axis === 'y' ? 1 : 0,
              gb.axis === 'z' ? 1 : 0
            );
            dragPlane.setFromNormalAndCoplanarPoint(axisVec, anchor);
            if (!raycaster.ray.intersectPlane(dragPlane, planeHit)) {
              const camDir = new THREE.Vector3();
              camera.getWorldDirection(camDir);
              dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), anchor);
              raycaster.ray.intersectPlane(dragPlane, planeHit);
            }
            dragStartAngle = getAngleAroundAxis(planeHit, anchor, axisVec);
          } else {
            const camDir = new THREE.Vector3();
            camera.getWorldDirection(camDir);
            dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), gbHits[0].point);
            raycaster.ray.intersectPlane(dragPlane, dragStartHit);
          }

          dragStartClient = { x: e.clientX, y: e.clientY };
          dragStartPose = JSON.parse(JSON.stringify(stateRef.current.pose));
          dragStartOffset = { ...(stateRef.current.baseOffset || { x: 0, z: 0 }) };
          if (stateRef.current.selection?.kind === 'item') {
            const it = stateRef.current.attachedItems.find(
              (x) => x.uid === stateRef.current.selection.uid
            );
            dragStartItem = it ? JSON.parse(JSON.stringify(it)) : null;
          }

          setStatusPill(
            gb.type === 'rotate'
              ? gb.axis === 'z'
                ? '파란 호 드래그: 나선형 감기 / 꺾기'
                : gb.axis === 'x'
                ? '빨간 호 드래그: 앞·뒤 각도 꺾기'
                : '초록 호 드래그: 방향 비틀기/회전'
              : '검볼 화살표 드래그: 위치 이동 / 촉수 당기기'
          );
          e.stopPropagation();
          return;
        }
      }

      // 2. Check Suction-Pad Buttons (Power & Light)
      const btnHits = raycaster.intersectObjects(buttonObjects, false);
      if (btnHits.length > 0) {
        const action = btnHits[0].object.userData.buttonAction;
        if (action === 'power') {
          buttonBounce.power = 1;
          stateRef.current.onPressPowerButton?.();
        } else if (action === 'light') {
          buttonBounce.light = 1;
          stateRef.current.onPressLightButton?.();
        }
        e.stopPropagation();
        return;
      }
    };

    const onPointerMove = (e) => {
      getPointerNDC(e);
      raycaster.setFromCamera(pointer, camera);

      if (activeGumball) {
        const sel = stateRef.current.selection;
        const anchor = gumball.group.position.clone();

        if (activeGumball.type === 'rotate') {
          const axisVec = new THREE.Vector3(
            activeGumball.axis === 'x' ? 1 : 0,
            activeGumball.axis === 'y' ? 1 : 0,
            activeGumball.axis === 'z' ? 1 : 0
          );
          let deltaDeg = 0;
          if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
            let dAng = getAngleAroundAxis(planeHit, anchor, axisVec) - dragStartAngle;
            if (dAng > Math.PI) dAng -= Math.PI * 2;
            if (dAng < -Math.PI) dAng += Math.PI * 2;
            deltaDeg = (dAng * 180) / Math.PI;
          } else {
            deltaDeg = (e.clientX - dragStartClient.x) * 0.7;
          }

          if (sel?.kind === 'arm' && dragStartPose) {
            const arm = sel.arm;
            const startArm = dragStartPose[arm];
            const nextArm = { ...startArm };
            if (activeGumball.axis === 'x') {
              nextArm.bendX = Math.max(-120, Math.min(120, startArm.bendX + deltaDeg));
            } else if (activeGumball.axis === 'y') {
              nextArm.twist = Math.max(-180, Math.min(180, startArm.twist + deltaDeg));
            } else if (activeGumball.axis === 'z') {
              const sign = arm === 'left' ? -1 : 1;
              const maxCurl = arm === 'neck' ? 120 : 360;
              const minCurl = arm === 'neck' ? -60 : -120;
              nextArm.curl = Math.max(minCurl, Math.min(maxCurl, startArm.curl + deltaDeg * sign * 1.45));
            }
            stateRef.current.onPoseChange?.({ ...dragStartPose, [arm]: nextArm });
          } else if (sel?.kind === 'item' && dragStartItem) {
            const nextRot = [...(dragStartItem.rot || [0, 0, 0])];
            const idx = activeGumball.axis === 'x' ? 0 : activeGumball.axis === 'y' ? 1 : 2;
            nextRot[idx] = dragStartItem.rot[idx] + (deltaDeg * Math.PI) / 180;
            stateRef.current.onUpdateAttachedItem?.(sel.uid, { rot: nextRot });
          }
        } else {
          // Translate X / Y / Z or Free XYZ
          if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
            const deltaWorld = planeHit.clone().sub(dragStartHit);
            if (activeGumball.type === 'translate') {
              const ax = activeGumball.axis;
              if (ax !== 'x') deltaWorld.x = 0;
              if (ax !== 'y') deltaWorld.y = 0;
              if (ax !== 'z') deltaWorld.z = 0;
            }

            if (sel?.kind === 'arm' && dragStartPose) {
              const arm = sel.arm;
              const rig = arm === 'left' ? leftRig : arm === 'right' ? rightRig : neckRig;
              if (rig) {
                rig.computeSpineOnly(dragStartPose[arm]);
                const startLocal = rig.getFrameAt(sel.t ?? 0.90).position;
                const startWorld = octoRoot.localToWorld(startLocal.clone());
                const targetWorld = startWorld.add(deltaWorld);
                const targetLocal = octoRoot.worldToLocal(targetWorld);
                const solved = rig.solveToTarget(
                  targetLocal,
                  dragStartPose[arm],
                  (sel.t ?? 0.9) < 0.65 ? 'mid' : 'tip'
                );
                stateRef.current.onPoseChange?.({ ...dragStartPose, [arm]: solved });
              }
            } else if (sel?.kind === 'body' && dragStartOffset) {
              if (activeGumball.axis === 'y') {
                if (deltaWorld.y > 6) stateRef.current.onSetMagnetDetached?.(true);
                else if (deltaWorld.y < -4) stateRef.current.onSetMagnetDetached?.(false);
              } else {
                const maxShift = 38;
                const nx = Math.max(-maxShift, Math.min(maxShift, dragStartOffset.x + deltaWorld.x));
                const nz = stateRef.current.pose.wallMount
                  ? Math.max(-28, Math.min(28, dragStartOffset.z + deltaWorld.y))
                  : Math.max(-maxShift, Math.min(maxShift, dragStartOffset.z + deltaWorld.z));
                stateRef.current.onBaseOffsetChange?.({ x: nx, z: nz });
              }
            } else if (sel?.kind === 'head') {
              if (deltaWorld.y > 5) stateRef.current.onSetHeadAssembled?.(false);
              else if (deltaWorld.y < -4) stateRef.current.onSetHeadAssembled?.(true);
            } else if (sel?.kind === 'item' && dragStartItem) {
              const off = [...(dragStartItem.offset || [0, 0, 0])];
              off[0] = Math.max(-8, Math.min(8, off[0] + deltaWorld.x * 0.4));
              off[1] = Math.max(-4, Math.min(8, off[1] + deltaWorld.y * 0.4));
              off[2] = Math.max(-8, Math.min(8, off[2] + deltaWorld.z * 0.4));
              stateRef.current.onUpdateAttachedItem?.(sel.uid, { offset: off });
            }
          }
        }
        return;
      }

      // Hover feedback
      if (stateRef.current.gumballEnabled && gumball.group.visible) {
        const gbHits = raycaster.intersectObjects(gumball.hitMeshes, false);
        if (gbHits.length > 0) {
          gumball.setHighlight(gbHits[0].object.userData.gumball);
          renderer.domElement.style.cursor = 'grab';
          return;
        }
        gumball.setHighlight(null);
      }

      const btnHits = raycaster.intersectObjects(buttonObjects, false);
      if (btnHits.length > 0) {
        const act = btnHits[0].object.userData.buttonAction;
        renderer.domElement.style.cursor = 'pointer';
        setStatusPill(act === 'power' ? '빨판 전원·블루투스 버튼 (클릭)' : '빨판 3단계 조명 버튼 (클릭)');
        return;
      }

      const padHits = raycaster.intersectObjects(padMeshes, false);
      if (hoveredPad && (!padHits.length || padHits[0].object !== hoveredPad)) {
        hoveredPad.material.emissive.set('#000000');
        hoveredPad.material.emissiveIntensity = 0;
        hoveredPad = null;
      }
      if (padHits.length > 0) {
        hoveredPad = padHits[0].object;
        hoveredPad.material.emissive.set('#8b68e8');
        hoveredPad.material.emissiveIntensity = 0.45;
        renderer.domElement.style.cursor = 'pointer';
        setStatusPill(
          stateRef.current.armedItemType
            ? '클릭해서 이 흡착패드에 소품 붙이기!'
            : '흡착패드 클릭 시 예시 소품 부착 · 검볼로 촉수 꺾기'
        );
        return;
      }

      renderer.domElement.style.cursor = 'default';
      setStatusPill(null);
    };

    const onPointerUp = (e) => {
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (activeGumball) {
        activeGumball = null;
        gumball.setHighlight(null);
        controls.enabled = true;
        setStatusPill(null);
        return;
      }

      // Short click in 3D selects part / attaches to suction pad / selects item
      if (dist < 5) {
        getPointerNDC(e);
        raycaster.setFromCamera(pointer, camera);

        const btnHits = raycaster.intersectObjects(buttonObjects, false);
        if (btnHits.length > 0) return;

        // 1. Check attached items in 3D
        const itemMeshes = Array.from(attachedItemMap.values()).map((v) => v.holder);
        const itemHits = raycaster.intersectObjects(itemMeshes, true);
        if (itemHits.length > 0) {
          const uid = itemHits[0].object.userData.attachedItemUid;
          if (uid) {
            stateRef.current.onSelectPart?.({ kind: 'item', uid });
            return;
          }
        }

        // 2. Check suction pads in 3D -> snap item right onto that suction pad!
        const padHits = raycaster.intersectObjects(padMeshes, false);
        if (padHits.length > 0) {
          const sp = padHits[0].object.userData.suctionPad;
          if (sp) {
            stateRef.current.onAttachToPad?.(sp.side, sp.padIndex);
            return;
          }
        }

        // 3. Check selectable 3D model parts -> move Gumball there!
        const partHits = raycaster.intersectObjects(selectableMeshes, false);
        if (partHits.length > 0) {
          const sp = partHits[0].object.userData.selectPart;
          if (sp) {
            if (sp.kind === 'arm' && sp.arm !== 'neck') {
              // Check if user clicked closer to mid or tip
              const localPt = octoRoot.worldToLocal(partHits[0].point.clone());
              const tGuess = localPt.y < 36 ? 0.48 : 0.90;
              stateRef.current.onSelectPart?.({ kind: 'arm', arm: sp.arm, t: tGuess });
            } else {
              stateRef.current.onSelectPart?.({ ...sp, t: 0.92 });
            }
          }
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    sceneRefs.current = {
      scene,
      camera,
      controls,
      mats,
      gradientTargets,
      padMeshes,
      attachedItemMap,
      octoRoot,
      cameraAnim: null,
    };

    let rafId = 0;
    const clock = new THREE.Clock();

    const lerpPosePart = (cur, target, alpha) => {
      cur.bendX += (target.bendX - cur.bendX) * alpha;
      cur.bendZ += (target.bendZ - cur.bendZ) * alpha;
      cur.curl += (target.curl - cur.curl) * alpha;
      cur.twist += (target.twist - cur.twist) * alpha;
    };

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const s = stateRef.current;

      const camAnim = sceneRefs.current?.cameraAnim;
      if (camAnim) {
        camAnim.progress = Math.min(1, camAnim.progress + 0.06);
        const ease = 1 - Math.pow(1 - camAnim.progress, 3);
        camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
        controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
        if (camAnim.progress >= 1) sceneRefs.current.cameraAnim = null;
      }

      controls.autoRotate = s.autoRotate && !activeGumball;
      controls.autoRotateSpeed = 1.65;
      controls.update();

      const alpha = activeGumball ? 0.45 : 0.16;
      lerpPosePart(animPose.left, s.pose.left, alpha);
      lerpPosePart(animPose.right, s.pose.right, alpha);
      lerpPosePart(animPose.neck, s.pose.neck, alpha);

      const targetWall = s.pose.wallMount ? 1 : 0;
      animWall += (targetWall - animWall) * 0.12;
      wallMountContainer.rotation.x = animWall * (Math.PI / 2);
      wallMountContainer.position.y = animWall * 48;
      wallMountContainer.position.z = animWall * 0.6;

      deskDisc.visible = animWall < 0.35;
      deskBorder.visible = animWall < 0.35;

      const targetDetach = s.magnetDetached ? 1 : 0;
      animDetachLift += (targetDetach - animDetachLift) * 0.14;
      animOffsetX += ((s.baseOffset?.x || 0) - animOffsetX) * 0.22;
      animOffsetZ += ((s.baseOffset?.z || 0) - animOffsetZ) * 0.22;
      octoRoot.position.set(animOffsetX, animDetachLift * 18, animOffsetZ);

      const targetHeadLift = s.headAssembled ? 0 : 1;
      animHeadLift += (targetHeadLift - animHeadLift) * 0.14;
      headAssemblyGroup.position.y = animHeadLift * 20;

      buttonBounce.power *= 0.82;
      buttonBounce.light *= 0.82;
      suctionButtons.buttons.forEach((b) => {
        const bounce = b.action === 'power' ? buttonBounce.power : buttonBounce.light;
        b.btnGroup.scale.setScalar(1 - bounce * 0.16);
        if (b.action === 'power') {
          b.glowRing.material.opacity = s.btConnected ? 0.85 : 0.25;
          b.capMat.emissiveIntensity = s.btPlaying ? 0.55 : s.btConnected ? 0.25 : 0.02;
        } else {
          b.glowRing.material.opacity = s.lampLevel > 0 ? 0.88 : 0.22;
          b.capMat.emissiveIntensity = s.lampLevel * 0.25;
        }
      });

      if (leftRig && rightRig && neckRig) {
        leftRig.applyPose(animPose.left);
        rightRig.applyPose(animPose.right);
        neckRig.applyPose(animPose.neck);

        updateTentacleAttachments(leftRig, leftAttach);
        updateTentacleAttachments(rightRig, rightAttach);

        // Update all items stuck onto suction pads!
        for (const entry of attachedItemMap.values()) {
          const it = entry.data;
          if (!it) continue;
          const attach = it.side === 'left' ? leftAttach : rightAttach;
          const pad = attach.pads[it.padIndex];
          if (pad) {
            entry.holder.position.copy(pad.mesh.position);
            entry.holder.quaternion.copy(pad.mesh.quaternion);
            if (it.offset) {
              entry.mesh.position.set(it.offset[0], it.offset[1], it.offset[2]);
            }
            if (it.rot) {
              entry.mesh.rotation.set(it.rot[0], it.rot[1], it.rot[2]);
            }
            entry.pop += (1 - entry.pop) * 0.22;
            entry.holder.scale.setScalar(entry.pop);
          }
        }

        const neckTip = neckRig.getFrameAt(1.0);
        lampHeadPivot.position.copy(neckTip.position);
        lampHeadPivot.quaternion.copy(neckTip.quaternion);
      }

      // Position Rhino-style Gumball Gizmo on selected part
      if (s.gumballEnabled && s.selection && !loading) {
        const anchor = getSelectionWorldAnchor();
        if (anchor) {
          gumball.group.visible = true;
          gumball.group.position.copy(anchor);
          const camDist = camera.position.distanceTo(anchor);
          gumball.group.scale.setScalar(Math.max(0.75, Math.min(1.45, camDist / 125)));
        } else {
          gumball.group.visible = false;
        }
      } else {
        gumball.group.visible = false;
      }

      const lampSpec = LAMP_LEVELS[s.lampLevel] || LAMP_LEVELS[2];
      mats.lampDiffuser.emissiveIntensity = lampSpec.emissive;
      if (lampPointLight && lampSpotLight) {
        lampPointLight.intensity = lampSpec.intensity * 0.72;
        lampSpotLight.intensity = lampSpec.intensity * 1.45;
      }

      propsGroup.crayonsGroup.visible = s.activeProp === 'crayons';
      propsGroup.glassesGroup.visible = s.activeProp === 'glasses';
      propsGroup.noteGroup.visible = s.activeProp === 'note';
      propsGroup.wallGroup.visible = animWall > 0.1;

      if (s.btConnected) {
        btLed.visible = true;
        btLedMat.color.set(s.btPlaying ? '#5eead4' : '#7dd3fc');
        btLed.scale.setScalar(s.btPlaying ? 1 + Math.sin(t * 6) * 0.28 : 1);
      } else {
        btLed.visible = false;
      }

      soundRings.forEach((sr) => {
        if (s.btConnected && s.btPlaying) {
          const cycle = (t * 0.48 + sr.phase) % 1;
          sr.mesh.position.y = 28 + cycle * 42;
          sr.mesh.scale.setScalar(0.85 + cycle * 1.6);
          sr.mat.opacity = Math.sin(cycle * Math.PI) * 0.38;
          sr.mesh.visible = true;
        } else {
          sr.mesh.visible = false;
        }
      });

      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="viewport-wrapper">
      <div ref={mountRef} className="viewport-canvas" />
      {loading && (
        <div className="viewport-loading">
          <div className="spinner" />
          <span>KKO·OCTO 3D 모델 불러오는 중...</span>
        </div>
      )}
      {statusPill && <div className="drag-status-pill">{statusPill}</div>}
    </div>
  );
}
