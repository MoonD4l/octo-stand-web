import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TentacleRig } from '../three/TentacleRig.js';
import { GumballGizmo } from '../three/GumballGizmo.js';
import { buildExampleItemMesh, getPropSpec } from '../three/attachedItems.js';
import {
  applyVerticalGradient,
  buildTentacleAttachments,
  updateTentacleAttachments,
  buildSuctionButtons,
  updateLampLightButton,
  buildHeadAssemblyModules,
  buildRearModuleSockets,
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

const REAR_DETACH_OFFSETS = {
  left: new THREE.Vector3(-12, 15, -7),
  right: new THREE.Vector3(12, 15, -7),
  neck: new THREE.Vector3(0, 17, -15),
};

const OctoViewport = forwardRef(function OctoViewport(
  {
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
    rearDetached,
    onSetRearDetached,
    magnetDetached,
    onSetMagnetDetached,
    baseOffset,
    onBaseOffsetChange,
    onSetWallMount,
    onPressPowerButton,
    onPressLightButton,
    onRendersReady,
  },
  ref
) {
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
    rearDetached,
    magnetDetached,
    baseOffset,
    onPoseChange,
    onSelectPart,
    onUpdateAttachedItem,
    onAttachToPad,
    onSetHeadAssembled,
    onSetRearDetached,
    onSetMagnetDetached,
    onBaseOffsetChange,
    onSetWallMount,
    onPressPowerButton,
    onPressLightButton,
    onRendersReady,
  };

  const sceneRefs = useRef(null);
  const [loading, setLoading] = useState(true);
  const [statusPill, setStatusPill] = useState(null);

  // Imperative drop handler for dragging prop chips from UI tray onto 3D tentacles/pads
  useImperativeHandle(ref, () => ({
    dropItemAtClientPos(itemType, clientX, clientY) {
      const sr = sceneRefs.current;
      if (!sr || !sr.renderer || !sr.camera) return false;
      const rect = sr.renderer.domElement.getBoundingClientRect();
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return false;
      }
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const rc = new THREE.Raycaster();
      rc.setFromCamera(ndc, sr.camera);

      // 1. Direct pad hit
      const padHits = rc.intersectObjects(sr.padMeshes, false);
      if (padHits.length > 0) {
        const sp = padHits[0].object.userData.suctionPad;
        if (sp) {
          stateRef.current.onAttachToPad?.(sp.side, sp.padIndex, itemType, true);
          setStatusPill(`${sp.side === 'left' ? '왼쪽' : sp.side === 'right' ? '오른쪽' : '조명'} 촉수 흡착패드 부착 + 나선형 감기!`);
          setTimeout(() => setStatusPill(null), 1800);
          return true;
        }
      }

      // 2. Tentacle body hit -> pick nearest suction pad on that tentacle
      const tentHits = rc.intersectObjects(sr.tentacleMeshes, false);
      if (tentHits.length > 0) {
        const arm = tentHits[0].object.userData.selectPart?.arm;
        const attach = sr.attachByArm?.[arm];
        if (arm && attach) {
          let bestIdx = 0;
          let bestDist = Infinity;
          const hitWorld = tentHits[0].point;
          const tmp = new THREE.Vector3();
          attach.pads.forEach((pad, idx) => {
            pad.mesh.getWorldPosition(tmp);
            const d = tmp.distanceToSquared(hitWorld);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = idx;
            }
          });
          stateRef.current.onAttachToPad?.(arm, bestIdx, itemType, true);
          setStatusPill(`${arm === 'left' ? '왼쪽' : arm === 'right' ? '오른쪽' : '조명'} 촉수에 소품 부착 + 나선형 감기!`);
          setTimeout(() => setStatusPill(null), 1800);
          return true;
        }
      }
      return false;
    },
  }));

  // Camera transitions
  useEffect(() => {
    if (!cameraCommand || !sceneRefs.current) return;
    const { camera, controls } = sceneRefs.current;
    const views = {
      front: { pos: [0, 52, 166], target: [0, 38, 0] },
      side: { pos: [135, 50, 40], target: [0, 38, 0] },
      under_magnet: { pos: [20, -34, 88], target: [0, 8, 0] },
      closeup_tentacle: { pos: [52, 52, 74], target: [8, 38, -6] },
      head_assembly: { pos: [0, 54, 124], target: [0, 34, 0] },
      rear_modules: { pos: [0, 46, -148], target: [0, 34, -8] },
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
    sceneRefs.current.recapture?.();
  }, [themeId]);

  // Sync attachedItems meshes into the 3D scene
  useEffect(() => {
    if (!sceneRefs.current) return;
    const { attachedItemMap, octoRoot } = sceneRefs.current;
    const currentUids = new Set(attachedItems.map((it) => it.uid));

    for (const [uid, entry] of attachedItemMap.entries()) {
      if (!currentUids.has(uid)) {
        octoRoot.remove(entry.holder);
        attachedItemMap.delete(uid);
      }
    }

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
    camera.position.set(0, 52, 166);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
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
    deskDisc.position.y = -0.7;
    deskDisc.receiveShadow = true;
    scene.add(deskDisc);

    const deskBorder = new THREE.Mesh(
      new THREE.RingGeometry(81.4, 82.2, 64),
      new THREE.MeshBasicMaterial({ color: '#e4d5e8', side: THREE.DoubleSide })
    );
    deskBorder.rotation.x = -Math.PI / 2;
    deskBorder.position.y = -0.68;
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

    // Matte-black MagSafe desk baseplate fixed at desk origin (0, 0, 0)
    const magneticDock = buildDetachableMagneticDock();
    scene.add(magneticDock);

    // Entire movable octopus product root
    const octoRoot = new THREE.Group();
    scene.add(octoRoot);

    const headAssemblyGroup = new THREE.Group();
    octoRoot.add(headAssemblyGroup);

    const propsGroup = buildDeskProps();
    octoRoot.add(propsGroup.root);
    propsGroup.wallGroup.parent?.remove(propsGroup.wallGroup);
    scene.add(propsGroup.wallGroup);

    // Suction buttons: Power on body, Light moved onto Lamp Tentacle (rearModules.neck)
    const suctionButtons = buildSuctionButtons(mats.suction);
    octoRoot.add(suctionButtons.powerBtn.btnGroup);

    const headModules = buildHeadAssemblyModules(mats.magnetRim, mats.magnetCore);
    octoRoot.add(headModules.bodySocket);
    headAssemblyGroup.add(headModules.headConnector);

    const octoUndersideMagnet = buildOctoBodyUndersideMagnet();
    octoRoot.add(octoUndersideMagnet);

    // 3 Independent Rear Tentacle Modules (left, right, neck)
    const rearSockets = buildRearModuleSockets(mats.magnetRim, mats.magnetCore);
    const rearModules = {
      left: { group: new THREE.Group(), animOffset: new THREE.Vector3(), dragOffset: null },
      right: { group: new THREE.Group(), animOffset: new THREE.Vector3(), dragOffset: null },
      neck: { group: new THREE.Group(), animOffset: new THREE.Vector3(), dragOffset: null },
    };
    ['left', 'right', 'neck'].forEach((arm) => {
      octoRoot.add(rearSockets.sockets[arm].group);
      rearModules[arm].group.add(rearSockets.plugs[arm].group);
      octoRoot.add(rearModules[arm].group);
    });
    rearModules.neck.group.add(suctionButtons.lightBtn.btnGroup);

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
    let neckAttach = null;
    let lampHeadPivot = null;
    let lampRestTip = new THREE.Vector3();
    let lampPointLight = null;
    let lampSpotLight = null;

    const gradientTargets = [];
    const padMeshes = [];
    const tentacleMeshes = [];
    const bodyMeshes = [];
    const headMeshes = [];
    const selectableMeshes = [];
    const attachedItemMap = new Map();

    fetch('./models/octo-stand.json')
      .then((res) => res.json())
      .then((data) => {
        if (disposed) return;
        const p = data.parts;

        const addPart = (partData, mat, targetGroup = octoRoot, selectTag = null, bucket = null) => {
          const geo = createBufferGeo(partData);
          const mesh = new THREE.Mesh(geo, mat);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          if (selectTag) {
            mesh.userData.selectPart = selectTag;
            selectableMeshes.push(mesh);
          }
          if (bucket) bucket.push(mesh);
          targetGroup.add(mesh);
          return mesh;
        };

        addPart(p.headDome, mats.body, headAssemblyGroup, { kind: 'head' }, headMeshes);
        addPart(p.eyes, mats.eye, headAssemblyGroup, { kind: 'head' }, headMeshes);

        const baseHubGeo = createBufferGeo(p.baseHub);
        applyVerticalGradient(baseHubGeo, initTheme.legs, initTheme.body, 3.0, 14.2);
        gradientTargets.push({ geometry: baseHubGeo, restPositions: null });
        const baseHubMesh = new THREE.Mesh(baseHubGeo, mats.gradientBody);
        baseHubMesh.castShadow = true;
        baseHubMesh.receiveShadow = true;
        baseHubMesh.userData.selectPart = { kind: 'body' };
        selectableMeshes.push(baseHubMesh);
        bodyMeshes.push(baseHubMesh);
        octoRoot.add(baseHubMesh);

        addPart(p.baseBottomPlate, mats.magnetCore, octoRoot, { kind: 'body' }, bodyMeshes);
        addPart(p.legFrontBody, mats.legs, octoRoot, { kind: 'body' }, bodyMeshes);
        addPart(p.legFrontTip, mats.tips, octoRoot, { kind: 'body' }, bodyMeshes);
        addPart(p.legLeftBody, mats.legs, octoRoot, { kind: 'body' }, bodyMeshes);
        addPart(p.legLeftTip, mats.tips, octoRoot, { kind: 'body' }, bodyMeshes);
        addPart(p.legRightBody, mats.legs, octoRoot, { kind: 'body' }, bodyMeshes);
        addPart(p.legRightTip, mats.tips, octoRoot, { kind: 'body' }, bodyMeshes);

        // Rear Module 1: Left Tentacle + 3 suction pads
        leftRig = new TentacleRig(p.tentacleLeft, { curlAxis: [0.22, 0, -0.97], sideSign: -1 });
        applyVerticalGradient(leftRig.geometry, initTheme.legs, initTheme.body, 3.0, 14.2, leftRig.restPositions);
        gradientTargets.push({ geometry: leftRig.geometry, restPositions: leftRig.restPositions });
        const leftMesh = new THREE.Mesh(leftRig.geometry, mats.gradientBody);
        leftMesh.castShadow = true;
        leftMesh.receiveShadow = true;
        leftMesh.userData.selectPart = { kind: 'arm', arm: 'left' };
        selectableMeshes.push(leftMesh);
        tentacleMeshes.push(leftMesh);
        rearModules.left.group.add(leftMesh);

        leftAttach = buildTentacleAttachments('left', mats.suction);
        leftAttach.pads.forEach((pad) => padMeshes.push(pad.mesh));
        rearModules.left.group.add(leftAttach.group);

        // Rear Module 2: Right Tentacle + 3 suction pads
        rightRig = new TentacleRig(p.tentacleRight, { curlAxis: [0.22, 0, 0.97], sideSign: 1 });
        applyVerticalGradient(rightRig.geometry, initTheme.legs, initTheme.body, 3.0, 14.2, rightRig.restPositions);
        gradientTargets.push({ geometry: rightRig.geometry, restPositions: rightRig.restPositions });
        const rightMesh = new THREE.Mesh(rightRig.geometry, mats.gradientBody);
        rightMesh.castShadow = true;
        rightMesh.receiveShadow = true;
        rightMesh.userData.selectPart = { kind: 'arm', arm: 'right' };
        selectableMeshes.push(rightMesh);
        tentacleMeshes.push(rightMesh);
        rearModules.right.group.add(rightMesh);

        rightAttach = buildTentacleAttachments('right', mats.suction);
        rightAttach.pads.forEach((pad) => padMeshes.push(pad.mesh));
        rearModules.right.group.add(rightAttach.group);

        // Rear Module 3: Lamp Neck Tentacle + 3 suction pads + Lamp Head + Light Button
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
        tentacleMeshes.push(neckMesh);
        rearModules.neck.group.add(neckMesh);

        neckAttach = buildTentacleAttachments('neck', mats.suction);
        neckAttach.pads.forEach((pad) => padMeshes.push(pad.mesh));
        rearModules.neck.group.add(neckAttach.group);

        lampRestTip.copy(neckRig.getFrameAt(1.0).restPosition);
        lampHeadPivot = new THREE.Group();
        const lampHeadLocal = new THREE.Group();
        lampHeadLocal.position.copy(lampRestTip).negate();

        const housingMesh = new THREE.Mesh(createBufferGeo(p.lampHousing), mats.lampHousing);
        housingMesh.castShadow = true;
        housingMesh.receiveShadow = true;
        housingMesh.userData.selectPart = { kind: 'arm', arm: 'neck' };
        selectableMeshes.push(housingMesh);
        tentacleMeshes.push(housingMesh);
        lampHeadLocal.add(housingMesh);

        const diffuserMesh = new THREE.Mesh(createBufferGeo(p.lampDiffuser), mats.lampDiffuser);
        diffuserMesh.userData.selectPart = { kind: 'arm', arm: 'neck' };
        selectableMeshes.push(diffuserMesh);
        tentacleMeshes.push(diffuserMesh);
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
        rearModules.neck.group.add(lampHeadPivot);

        if (sceneRefs.current) {
          sceneRefs.current.attachByArm = { left: leftAttach, right: rightAttach, neck: neckAttach };
          sceneRefs.current.tentacleMeshes = tentacleMeshes;
        }

        // Populate initial attached items if any
        stateRef.current.attachedItems.forEach((it, idx) => {
          const holder = new THREE.Group();
          const mesh = buildExampleItemMesh(it.type, it.uid, it.variant ?? idx);
          holder.add(mesh);
          octoRoot.add(holder);
          attachedItemMap.set(it.uid, { holder, mesh, pop: 1, data: it });
        });

        // Capture real 3D showcase renders for Hero, Feature, Lifestyle & Light/Sound sections
        const captureShowcaseRenders = () => {
          const prevCamPos = camera.position.clone();
          const prevTarget = controls.target.clone();
          const prevBg = scene.background.clone();
          const prevWallVis = propsGroup.wallGroup.visible;
          const prevHeadY = headAssemblyGroup.position.y;
          const prevOctoPos = octoRoot.position.clone();
          const prevOctoRotX = octoRoot.rotation.x;
          const prevCrayonVis = propsGroup.crayonsGroup.visible;
          const prevGlassesVis = propsGroup.glassesGroup.visible;
          const prevNoteVis = propsGroup.noteGroup.visible;
          const prevItemVis = Array.from(attachedItemMap.values()).map((e) => [e.holder, e.holder.visible]);
          const prevDiffuser = mats.lampDiffuser.emissiveIntensity;
          const prevPt = lampPointLight.intensity;
          const prevSp = lampSpotLight.intensity;
          const prevHemi = hemiLight.intensity;

          const snap = (camPos, camTarget) => {
            camera.position.set(...camPos);
            camera.lookAt(...camTarget);
            renderer.render(scene, camera);
            return renderer.domElement.toDataURL('image/png');
          };

          const setArmPose = (l, r, n) => {
            leftRig.applyPose(l);
            rightRig.applyPose(r);
            neckRig.applyPose(n);
            updateTentacleAttachments(leftRig, leftAttach);
            updateTentacleAttachments(rightRig, rightAttach);
            updateTentacleAttachments(neckRig, neckAttach);
            updateLampLightButton(neckRig, suctionButtons.lightBtn, 0);
            const nt = neckRig.getFrameAt(1.0);
            lampHeadPivot.position.copy(nt.position);
            lampHeadPivot.quaternion.copy(nt.quaternion);
          };

          const shots = {};
          propsGroup.wallGroup.visible = false;
          propsGroup.crayonsGroup.visible = false;
          propsGroup.glassesGroup.visible = false;
          propsGroup.noteGroup.visible = false;
          prevItemVis.forEach(([h]) => {
            h.visible = false;
          });

          // 1. Hero shot (warm 3/4 view with slight spiral & lamp glow)
          setArmPose(
            { bendX: 16, bendZ: -8, curl: 165, twist: 14 },
            { bendX: 16, bendZ: 8, curl: 165, twist: -14 },
            { bendX: 14, bendZ: 0, curl: 18, twist: 0 }
          );
          propsGroup.crayonsGroup.visible = true;
          shots.hero = snap([28, 54, 146], [0, 40, 0]);
          propsGroup.crayonsGroup.visible = false;

          // 2. Feature: Upward Spiral Tentacles with crayons
          setArmPose(
            { bendX: 28, bendZ: -12, curl: 295, twist: 28 },
            { bendX: 28, bendZ: 12, curl: 295, twist: -28 },
            { bendX: 8, bendZ: 0, curl: 10, twist: 0 }
          );
          propsGroup.crayonsGroup.visible = true;
          shots.featSpiral = snap([38, 58, 120], [0, 42, -4]);
          propsGroup.crayonsGroup.visible = false;

          // 3. Feature: 3 Suction Pads Closeup
          setArmPose(
            { bendX: 0, bendZ: 0, curl: 0, twist: 0 },
            { bendX: 0, bendZ: 0, curl: 0, twist: 0 },
            { bendX: 0, bendZ: 0, curl: 0, twist: 0 }
          );
          prevItemVis.forEach(([h]) => {
            h.visible = true;
          });
          for (const entry of attachedItemMap.values()) {
            const it = entry.data;
            const attach = it.side === 'left' ? leftAttach : it.side === 'right' ? rightAttach : neckAttach;
            const pad = attach?.pads[it.padIndex];
            if (pad) {
              entry.holder.position.copy(pad.mesh.position);
              entry.holder.quaternion.copy(pad.mesh.quaternion);
              entry.holder.scale.setScalar(1);
            }
          }
          shots.featSuction = snap([48, 50, 74], [10, 38, -6]);
          prevItemVis.forEach(([h]) => {
            h.visible = false;
          });

          // 4. Feature: Rounded Head Magnetic Bowl & Cap
          headAssemblyGroup.position.y = 20;
          shots.featHead = snap([26, 54, 88], [0, 26, 0]);
          headAssemblyGroup.position.y = prevHeadY;

          // 5. Feature: Matte-Black MagSafe 4-Magnet Baseplate + Underside
          octoRoot.position.set(0, 15, 0);
          shots.featMagnet = snap([22, -16, 76], [0, 6, 0]);
          octoRoot.position.copy(prevOctoPos);

          // 6. Lifestyle: Glasses & Scrunchie
          setArmPose(
            { bendX: 35, bendZ: 22, curl: 95, twist: -15 },
            { bendX: 35, bendZ: -22, curl: 95, twist: 15 },
            { bendX: -8, bendZ: 0, curl: 0, twist: 0 }
          );
          propsGroup.glassesGroup.visible = true;
          shots.lifeGlasses = snap([-24, 54, 126], [0, 42, 0]);
          propsGroup.glassesGroup.visible = false;

          // 7. Lifestyle: Magnetic Wall Mount
          setArmPose(
            { bendX: 44, bendZ: 10, curl: 130, twist: 0 },
            { bendX: 44, bendZ: -10, curl: 130, twist: 0 },
            { bendX: 22, bendZ: 0, curl: 22, twist: 0 }
          );
          propsGroup.wallGroup.visible = true;
          octoRoot.position.set(0, 42, -43.4);
          octoRoot.rotation.x = Math.PI / 2;
          shots.lifeWall = snap([46, 56, 72], [0, 44, -28]);
          octoRoot.position.copy(prevOctoPos);
          octoRoot.rotation.x = prevOctoRotX;
          propsGroup.wallGroup.visible = false;

          // 8. Light & Sound: Deep Navy mood light highlight
          setArmPose(
            { bendX: 38, bendZ: -24, curl: 55, twist: 20 },
            { bendX: 38, bendZ: 24, curl: 55, twist: -20 },
            { bendX: 38, bendZ: 0, curl: 42, twist: 0 }
          );
          scene.background = new THREE.Color('#211b38');
          hemiLight.intensity = 0.55;
          mats.lampDiffuser.emissiveIntensity = 1.9;
          lampPointLight.intensity = 2.0;
          lampSpotLight.intensity = 3.5;
          shots.lampDark = snap([38, 62, 118], [0, 46, 0]);

          // Restore exact live state
          scene.background.copy(prevBg);
          hemiLight.intensity = prevHemi;
          mats.lampDiffuser.emissiveIntensity = prevDiffuser;
          lampPointLight.intensity = prevPt;
          lampSpotLight.intensity = prevSp;
          propsGroup.wallGroup.visible = prevWallVis;
          propsGroup.crayonsGroup.visible = prevCrayonVis;
          propsGroup.glassesGroup.visible = prevGlassesVis;
          propsGroup.noteGroup.visible = prevNoteVis;
          prevItemVis.forEach(([h, v]) => {
            h.visible = v;
          });
          setArmPose(animPose.left, animPose.right, animPose.neck);
          camera.position.copy(prevCamPos);
          controls.target.copy(prevTarget);
          controls.update();

          stateRef.current.onRendersReady?.(shots);
        };

        captureShowcaseRenders();
        if (sceneRefs.current) {
          sceneRefs.current.recapture = captureShowcaseRenders;
        }
        setLoading(false);
      });

    // Raycasting & Multi-Interaction State
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const dragPlane = new THREE.Plane();
    const planeHit = new THREE.Vector3();

    let activeGumball = null;
    let directDrag = null; // { kind: 'tentacle' | 'product' | 'rearModule' | 'head' | 'item', ... }
    let dragStartHit = new THREE.Vector3();
    let dragStartAngle = 0;
    let dragStartClient = { x: 0, y: 0 };
    let dragStartPose = null;
    let liveDragPose = null;
    let dragStartOffset = null;
    let dragStartItem = null;
    let downPos = { x: 0, y: 0 };
    let hoveredPad = null;
    let hoveredRearHandle = null;

    const getPointerNDC = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const buttonObjects = [
      ...suctionButtons.powerBtn.btnGroup.children,
      ...suctionButtons.lightBtn.btnGroup.children,
    ];

    const getRig = (arm) => (arm === 'left' ? leftRig : arm === 'right' ? rightRig : neckRig);
    const getAttach = (arm) => (arm === 'left' ? leftAttach : arm === 'right' ? rightAttach : neckAttach);

    const getSelectionWorldAnchor = () => {
      const sel = stateRef.current.selection;
      if (!sel) return null;
      if (sel.kind === 'arm') {
        const rig = getRig(sel.arm);
        if (!rig) return null;
        const localPos = rig.getFrameAt(sel.t ?? 0.90).position.clone();
        return rearModules[sel.arm].group.localToWorld(localPos);
      }
      if (sel.kind === 'head') {
        return headAssemblyGroup.localToWorld(new THREE.Vector3(0, 22, 0));
      }
      if (sel.kind === 'body') {
        return octoRoot.localToWorld(new THREE.Vector3(0, 8, 0));
      }
      if (sel.kind === 'item') {
        const entry = attachedItemMap.get(sel.uid);
        if (entry) return entry.holder.getWorldPosition(new THREE.Vector3());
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

    const clampItemOffset = (off) => [
      Math.max(-1.2, Math.min(1.2, off[0] || 0)),
      Math.max(0.0, Math.min(0.35, off[1] || 0)),
      Math.max(-1.2, Math.min(1.2, off[2] || 0)),
    ];

    const onPointerDown = (e) => {
      downPos = { x: e.clientX, y: e.clientY };
      getPointerNDC(e);
      raycaster.setFromCamera(pointer, camera);

      // 1. Gumball handles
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
          liveDragPose = JSON.parse(JSON.stringify(stateRef.current.pose));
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
                ? '파란 호 드래그: 위쪽 나선형 감기 / 꺾기'
                : gb.axis === 'x'
                ? '빨간 호 드래그: 앞·뒤 각도 꺾기'
                : '초록 호 드래그: 방향 비틀기/회전'
              : '검볼 화살표 드래그: 위치 이동 / 촉수 당기기'
          );
          e.stopPropagation();
          return;
        }
      }

      // 2. Suction-Pad Buttons (Power on body, Light on lamp tentacle)
      const btnHits = raycaster.intersectObjects(buttonObjects, false);
      if (btnHits.length > 0) {
        const action = btnHits[0].object.userData.buttonAction;
        if (action === 'power') {
          buttonBounce.power = 1;
          stateRef.current.onPressPowerButton?.();
          setStatusPill('전원·블루투스 버튼 클릭');
        } else if (action === 'light') {
          buttonBounce.light = 1;
          stateRef.current.onPressLightButton?.();
          const nextLvl = (stateRef.current.lampLevel + 1) % 4;
          setStatusPill(`조명 촉수 버튼: ${LAMP_LEVELS[nextLvl].label} (${LAMP_LEVELS[nextLvl].desc})`);
        }
        setTimeout(() => setStatusPill(null), 1300);
        e.stopPropagation();
        return;
      }

      // 3. Rear Module Joint Collar (Detach / Reattach Snap for 3 rear tentacles)
      const rearHits = raycaster.intersectObjects(rearSockets.handleMeshes, false);
      if (rearHits.length > 0) {
        const arm = rearHits[0].object.userData.rearModuleHandle?.arm;
        if (arm) {
          controls.enabled = false;
          const camDir = new THREE.Vector3();
          camera.getWorldDirection(camDir);
          dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), rearHits[0].point);
          raycaster.ray.intersectPlane(dragPlane, dragStartHit);
          directDrag = {
            kind: 'rearModule',
            arm,
            startModOffset: rearModules[arm].animOffset.clone(),
            wasDetached: Boolean(stateRef.current.rearDetached?.[arm]),
          };
          e.stopPropagation();
          return;
        }
      }

      // 4. Attached 3D Props -> drag onto another pad/tentacle or click to select
      const itemMeshes = Array.from(attachedItemMap.values()).map((v) => v.holder);
      const itemHits = raycaster.intersectObjects(itemMeshes, true);
      if (itemHits.length > 0) {
        const uid = itemHits[0].object.userData.attachedItemUid;
        if (uid) {
          controls.enabled = false;
          const camDir = new THREE.Vector3();
          camera.getWorldDirection(camDir);
          dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), itemHits[0].point);
          raycaster.ray.intersectPlane(dragPlane, dragStartHit);
          directDrag = { kind: 'item', uid };
          e.stopPropagation();
          return;
        }
      }

      // 5. Suction Pads (let pointerUp handle click-attach; don't start tentacle drag on pad click)
      const padHits = raycaster.intersectObjects(padMeshes, false);
      if (padHits.length > 0) {
        return;
      }

      // 6. Direct Tentacle Drag (Bend or drag entire detached rear module)
      const tentHits = raycaster.intersectObjects(tentacleMeshes, false);
      if (tentHits.length > 0) {
        const arm = tentHits[0].object.userData.selectPart?.arm;
        const rig = getRig(arm);
        if (arm && rig) {
          controls.enabled = false;
          const camDir = new THREE.Vector3();
          camera.getWorldDirection(camDir);
          dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), tentHits[0].point);
          raycaster.ray.intersectPlane(dragPlane, dragStartHit);

          const isDetached = Boolean(stateRef.current.rearDetached?.[arm]);
          if (isDetached) {
            directDrag = {
              kind: 'rearModule',
              arm,
              startModOffset: rearModules[arm].animOffset.clone(),
              wasDetached: true,
            };
          } else {
            const localPt = rearModules[arm].group.worldToLocal(tentHits[0].point.clone());
            const tHit = Math.max(0.28, Math.min(0.95, rig.getClosestT(localPt)));
            dragStartPose = JSON.parse(JSON.stringify(stateRef.current.pose));
            liveDragPose = JSON.parse(JSON.stringify(stateRef.current.pose));
            directDrag = { kind: 'tentacle', arm, tHit };
            stateRef.current.onSelectPart?.({ kind: 'arm', arm, t: tHit });
          }
          e.stopPropagation();
          return;
        }
      }

      // 7. Head Dome Drag (Detach / Assemble)
      const headHits = raycaster.intersectObjects(headMeshes, false);
      if (headHits.length > 0) {
        controls.enabled = false;
        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), headHits[0].point);
        raycaster.ray.intersectPlane(dragPlane, dragStartHit);
        directDrag = { kind: 'head' };
        e.stopPropagation();
        return;
      }

      // 8. Product Body Drag (Move whole product across desk or onto wall + magnetic snap)
      const bodyHits = raycaster.intersectObjects(bodyMeshes, false);
      if (bodyHits.length > 0) {
        controls.enabled = false;
        const wallMode = Boolean(stateRef.current.pose.wallMount);
        if (wallMode) {
          dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1), bodyHits[0].point);
        } else {
          dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), bodyHits[0].point);
        }
        if (!raycaster.ray.intersectPlane(dragPlane, dragStartHit)) {
          const camDir = new THREE.Vector3();
          camera.getWorldDirection(camDir);
          dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), bodyHits[0].point);
          raycaster.ray.intersectPlane(dragPlane, dragStartHit);
        }
        dragStartOffset = { ...(stateRef.current.baseOffset || { x: 0, z: 0 }) };
        directDrag = { kind: 'product', wallMode };
        e.stopPropagation();
        return;
      }
    };

    const onPointerMove = (e) => {
      getPointerNDC(e);
      raycaster.setFromCamera(pointer, camera);

      // Handle Gumball Drag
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
              nextArm.bendX = Math.max(-115, Math.min(115, startArm.bendX + deltaDeg));
            } else if (activeGumball.axis === 'y') {
              nextArm.twist = Math.max(-180, Math.min(180, startArm.twist + deltaDeg));
            } else if (activeGumball.axis === 'z') {
              const sign = arm === 'left' ? -1 : 1;
              const maxCurl = arm === 'neck' ? 115 : 360;
              const minCurl = arm === 'neck' ? -55 : -90;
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
              const rig = getRig(arm);
              if (rig) {
                rig.computeSpineOnly(dragStartPose[arm]);
                const startLocal = rig.getFrameAt(sel.t ?? 0.90).position;
                const startWorld = rearModules[arm].group.localToWorld(startLocal.clone());
                const targetWorld = startWorld.add(deltaWorld);
                const targetLocal = rearModules[arm].group.worldToLocal(targetWorld);
                const solved = rig.solveToTarget(targetLocal, liveDragPose[arm], sel.t ?? 0.90);
                liveDragPose = { ...liveDragPose, [arm]: solved };
                stateRef.current.onPoseChange?.({ ...dragStartPose, [arm]: solved });
              }
            } else if (sel?.kind === 'body' && dragStartOffset) {
              if (activeGumball.axis === 'y' && !stateRef.current.pose.wallMount) {
                if (deltaWorld.y > 6) stateRef.current.onSetMagnetDetached?.(true);
                else if (deltaWorld.y < -4) stateRef.current.onSetMagnetDetached?.(false);
              } else {
                const maxShift = 40;
                let nx = Math.max(-maxShift, Math.min(maxShift, dragStartOffset.x + deltaWorld.x));
                let nz = stateRef.current.pose.wallMount
                  ? Math.max(-24, Math.min(28, dragStartOffset.z + deltaWorld.y))
                  : Math.max(-maxShift, Math.min(maxShift, dragStartOffset.z + deltaWorld.z));

                // Magnetic snap near dock or wall center
                if (!stateRef.current.pose.wallMount && Math.hypot(nx, nz) < 8) {
                  nx = 0;
                  nz = 0;
                } else if (stateRef.current.pose.wallMount && Math.hypot(nx, nz) < 8) {
                  nx = 0;
                  nz = 0;
                }
                stateRef.current.onBaseOffsetChange?.({ x: nx, z: nz });
              }
            } else if (sel?.kind === 'head') {
              if (deltaWorld.y > 5) stateRef.current.onSetHeadAssembled?.(false);
              else if (deltaWorld.y < -4) stateRef.current.onSetHeadAssembled?.(true);
            } else if (sel?.kind === 'item' && dragStartItem) {
              const off = [...(dragStartItem.offset || [0, 0, 0])];
              off[0] += deltaWorld.x * 0.25;
              off[1] += deltaWorld.y * 0.15;
              off[2] += deltaWorld.z * 0.25;
              stateRef.current.onUpdateAttachedItem?.(sel.uid, { offset: clampItemOffset(off) });
            }
          }
        }
        return;
      }

      // Handle Direct 3D Drag (Tentacle / Product / Rear Module / Head / Item)
      if (directDrag) {
        const distPx = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
        if (distPx < 4) return;

        if (directDrag.kind === 'tentacle') {
          const { arm, tHit } = directDrag;
          const rig = getRig(arm);
          if (rig && raycaster.ray.intersectPlane(dragPlane, planeHit)) {
            const targetLocal = rearModules[arm].group.worldToLocal(planeHit.clone());
            const solved = rig.solveToTarget(targetLocal, liveDragPose[arm], tHit);
            liveDragPose = { ...liveDragPose, [arm]: solved };
            stateRef.current.onPoseChange?.({ ...stateRef.current.pose, [arm]: solved });
            setStatusPill('촉수 직접 드래그 중 · 머리/본체 관통 방지 적용');
          }
        } else if (directDrag.kind === 'rearModule') {
          const { arm, startModOffset } = directDrag;
          if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
            const deltaWorld = planeHit.clone().sub(dragStartHit);
            const invQ = octoRoot.getWorldQuaternion(new THREE.Quaternion()).invert();
            const deltaLocal = deltaWorld.applyQuaternion(invQ);
            const curOffset = startModOffset.clone().add(deltaLocal);
            // Smoothly pull depth toward 0 when XY alignment approaches socket so 2D screen drag snaps cleanly
            if (Math.hypot(curOffset.x, curOffset.y) < 11) {
              curOffset.multiplyScalar(0.35);
            }
            rearModules[arm].dragOffset = curOffset;

            const distFromSocket = curOffset.length();
            if (distFromSocket < 9.5) {
              rearSockets.sockets[arm].snapRingMat.opacity = 0.95;
              setStatusPill('뒤쪽 촉수 소켓 스냅 정렬 영역 (놓으면 결합!)');
            } else {
              rearSockets.sockets[arm].snapRingMat.opacity = 0.35;
              setStatusPill('뒤쪽 촉수 모듈 분리 드래그 중');
            }
          }
        } else if (directDrag.kind === 'product') {
          if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
            const deltaWorld = planeHit.clone().sub(dragStartHit);
            if (!directDrag.wallMode) {
              let nx = Math.max(-42, Math.min(42, dragStartOffset.x + deltaWorld.x));
              let nz = Math.max(-44, Math.min(40, dragStartOffset.z + deltaWorld.z));
              if (nz < -26) {
                // Transition smoothly onto the magnetic wall!
                directDrag.wallMode = true;
                dragStartOffset = { x: nx, z: 0 };
                dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1), planeHit);
                dragStartHit.copy(planeHit);
                stateRef.current.onSetWallMount?.(true);
                stateRef.current.onBaseOffsetChange?.({ x: nx, z: 0 });
                setStatusPill('자석 벽면 부착 모드 전환! 자석 패드 위에서 스냅됩니다');
                return;
              }
              if (Math.hypot(nx, nz) < 9.5) {
                nx = 0;
                nz = 0;
                stateRef.current.onSetMagnetDetached?.(false);
                if (magneticDock.userData.snapGuideMat) {
                  magneticDock.userData.snapGuideMat.opacity = 0.95;
                }
                setStatusPill('자석 바닥판 스냅 고정!');
              } else {
                stateRef.current.onSetMagnetDetached?.(false);
                if (magneticDock.userData.snapGuideMat) {
                  magneticDock.userData.snapGuideMat.opacity = 0.35;
                }
                setStatusPill('제품 이동 중 · 중앙 원형 자석 근처로 가져가면 스냅됩니다');
              }
              stateRef.current.onBaseOffsetChange?.({ x: nx, z: nz });
            } else {
              let nx = Math.max(-46, Math.min(46, dragStartOffset.x + deltaWorld.x));
              let ny = Math.max(-24, Math.min(28, dragStartOffset.z + deltaWorld.y));
              if (ny < -20) {
                // Transition back onto the desk!
                directDrag.wallMode = false;
                dragStartOffset = { x: nx, z: -18 };
                dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 4, -18));
                dragStartHit.set(nx, 4, -18);
                stateRef.current.onSetWallMount?.(false);
                stateRef.current.onBaseOffsetChange?.({ x: nx, z: -18 });
                setStatusPill('책상 바닥 모드로 복귀');
                return;
              }
              if (Math.hypot(nx, ny) < 9.5) {
                nx = 0;
                ny = 0;
                if (propsGroup.wallGroup.userData.wallSnapGuideMat) {
                  propsGroup.wallGroup.userData.wallSnapGuideMat.opacity = 0.95;
                }
                setStatusPill('벽면 자석 패드 스냅 고정!');
              } else {
                if (propsGroup.wallGroup.userData.wallSnapGuideMat) {
                  propsGroup.wallGroup.userData.wallSnapGuideMat.opacity = 0.35;
                }
                setStatusPill('벽면 위 위치 이동 중 · 중앙 원형 자석에서 스냅');
              }
              stateRef.current.onBaseOffsetChange?.({ x: nx, z: ny });
            }
          }
        } else if (directDrag.kind === 'head') {
          if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
            const dy = planeHit.y - dragStartHit.y;
            if (dy > 5) {
              stateRef.current.onSetHeadAssembled?.(false);
              setStatusPill('문어 머리 모듈 분리됨');
            } else if (dy < -4) {
              stateRef.current.onSetHeadAssembled?.(true);
              setStatusPill('문어 머리 모듈 스냅 결합!');
            }
          }
        } else if (directDrag.kind === 'item') {
          setStatusPill('소품을 원하는 촉수 또는 흡착패드 위로 드래그하세요!');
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
        setStatusPill(act === 'power' ? '빨판 전원·블루투스 버튼 (클릭)' : '조명 촉수 빨판 3단계 버튼 (클릭)');
        return;
      }

      const rearHits = raycaster.intersectObjects(rearSockets.handleMeshes, false);
      if (hoveredRearHandle && (!rearHits.length || rearHits[0].object.userData.rearModuleHandle?.arm !== hoveredRearHandle)) {
        rearSockets.plugs[hoveredRearHandle].collarMat.emissive?.set('#000000');
        hoveredRearHandle = null;
      }
      if (rearHits.length > 0) {
        const arm = rearHits[0].object.userData.rearModuleHandle?.arm;
        if (arm) {
          hoveredRearHandle = arm;
          rearSockets.plugs[arm].collarMat.emissive?.set('#5eead4');
          renderer.domElement.style.cursor = 'grab';
          setStatusPill('뒤쪽 촉수 모듈: 클릭/드래그로 탈착 및 스냅 조립');
          return;
        }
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
        setStatusPill('흡착패드 클릭/드롭: 소품 부착 + 촉수 나선형 감기');
        return;
      }

      const tentHits = raycaster.intersectObjects(tentacleMeshes, false);
      if (tentHits.length > 0) {
        renderer.domElement.style.cursor = 'grab';
        setStatusPill('촉수 드래그: 자유롭게 구부리기 · 클릭: 선택');
        return;
      }

      const bodyHits = raycaster.intersectObjects(bodyMeshes, false);
      if (bodyHits.length > 0) {
        renderer.domElement.style.cursor = 'move';
        setStatusPill('본체 드래그: 책상 이동 및 자석 바닥·벽면 스냅 부착');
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

      if (directDrag) {
        const drag = directDrag;
        directDrag = null;
        controls.enabled = true;

        if (drag.kind === 'rearModule') {
          const { arm, wasDetached } = drag;
          const mod = rearModules[arm];
          const curOffset = mod.dragOffset;
          mod.dragOffset = null;

          if (dist < 6) {
            // Short click toggles attach/detach cleanly
            const nextDet = !wasDetached;
            stateRef.current.onSetRearDetached?.(arm, nextDet);
            rearSockets.sockets[arm].snapRingMat.opacity = nextDet ? 0.35 : 0.9;
            setStatusPill(nextDet ? '뒤쪽 촉수 모듈 분리됨' : '뒤쪽 촉수 모듈 스냅 조립 완료!');
          } else if (curOffset) {
            if (curOffset.length() < 9.0) {
              stateRef.current.onSetRearDetached?.(arm, false);
              rearSockets.sockets[arm].snapRingMat.opacity = 0.9;
              setStatusPill('소켓 위치에 스냅 결합 완료!');
            } else {
              stateRef.current.onSetRearDetached?.(arm, true);
              rearSockets.sockets[arm].snapRingMat.opacity = 0.35;
              setStatusPill('뒤쪽 촉수 모듈 분리됨 (다시 끼우려면 소켓으로 드래그 또는 클릭)');
            }
          }
          setTimeout(() => {
            rearSockets.sockets[arm].snapRingMat.opacity = stateRef.current.rearDetached?.[arm] ? 0.25 : 0;
            setStatusPill(null);
          }, 1500);
          return;
        }

        if (drag.kind === 'item') {
          if (dist < 5) {
            stateRef.current.onSelectPart?.({ kind: 'item', uid: drag.uid });
            setStatusPill(null);
          } else {
            // Drop moved prop onto another pad or tentacle
            getPointerNDC(e);
            raycaster.setFromCamera(pointer, camera);
            const padHits = raycaster.intersectObjects(padMeshes, false);
            const tentHits = raycaster.intersectObjects(tentacleMeshes, false);
            let targetSide = null;
            let targetPad = null;
            if (padHits.length > 0 && padHits[0].object.userData.suctionPad) {
              targetSide = padHits[0].object.userData.suctionPad.side;
              targetPad = padHits[0].object.userData.suctionPad.padIndex;
            } else if (tentHits.length > 0 && tentHits[0].object.userData.selectPart?.arm) {
              targetSide = tentHits[0].object.userData.selectPart.arm;
              const att = getAttach(targetSide);
              if (att) {
                let bestIdx = 0;
                let bestD = Infinity;
                const tmp = new THREE.Vector3();
                att.pads.forEach((p, idx) => {
                  p.mesh.getWorldPosition(tmp);
                  const d = tmp.distanceToSquared(tentHits[0].point);
                  if (d < bestD) {
                    bestD = d;
                    bestIdx = idx;
                  }
                });
                targetPad = bestIdx;
              }
            }
            if (targetSide !== null && targetPad !== null) {
              stateRef.current.onUpdateAttachedItem?.(drag.uid, {
                side: targetSide,
                padIndex: targetPad,
                offset: [0, 0, 0],
              });
              // Coil target tentacle around moved prop
              const itemData = stateRef.current.attachedItems.find((x) => x.uid === drag.uid);
              const spec = getPropSpec(itemData?.type);
              const sign = targetSide === 'left' ? -1 : 1;
              if (targetSide === 'neck') {
                stateRef.current.onPoseChange?.({
                  ...stateRef.current.pose,
                  neck: { bendX: 28, bendZ: 0, curl: 48, twist: 0 },
                });
              } else {
                stateRef.current.onPoseChange?.({
                  ...stateRef.current.pose,
                  [targetSide]: {
                    bendX: 22,
                    bendZ: -10 * sign,
                    curl: spec.recommendedCurl || 260,
                    twist: -18 * sign,
                  },
                });
              }
              setStatusPill('소품 이동 및 촉수 나선형 감싸기 완료!');
              setTimeout(() => setStatusPill(null), 1500);
            } else {
              setStatusPill(null);
            }
          }
          return;
        }

        if (drag.kind === 'tentacle' && dist < 5) {
          stateRef.current.onSelectPart?.({ kind: 'arm', arm: drag.arm, t: drag.tHit });
        } else if (drag.kind === 'product' && dist < 5) {
          stateRef.current.onSelectPart?.({ kind: 'body' });
        } else if (drag.kind === 'head' && dist < 5) {
          stateRef.current.onSelectPart?.({ kind: 'head' });
        }
        setTimeout(() => {
          if (magneticDock.userData.snapGuideMat) magneticDock.userData.snapGuideMat.opacity = 0.22;
          if (propsGroup.wallGroup.userData.wallSnapGuideMat) {
            propsGroup.wallGroup.userData.wallSnapGuideMat.opacity = 0.22;
          }
          setStatusPill(null);
        }, 1200);
        return;
      }

      // Short click fallback (suction pads, empty selectable parts)
      if (dist < 5) {
        getPointerNDC(e);
        raycaster.setFromCamera(pointer, camera);

        const btnHits = raycaster.intersectObjects(buttonObjects, false);
        if (btnHits.length > 0) return;

        const padHits = raycaster.intersectObjects(padMeshes, false);
        if (padHits.length > 0) {
          const sp = padHits[0].object.userData.suctionPad;
          if (sp) {
            stateRef.current.onAttachToPad?.(sp.side, sp.padIndex, stateRef.current.armedItemType, true);
            return;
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
      renderer,
      controls,
      mats,
      gradientTargets,
      padMeshes,
      tentacleMeshes,
      attachByArm: null,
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

      controls.autoRotate = s.autoRotate && !activeGumball && !directDrag;
      controls.autoRotateSpeed = 1.65;
      controls.update();

      const alpha = activeGumball || directDrag ? 0.52 : 0.16;
      lerpPosePart(animPose.left, s.pose.left, alpha);
      lerpPosePart(animPose.right, s.pose.right, alpha);
      lerpPosePart(animPose.neck, s.pose.neck, alpha);

      const targetWall = s.pose.wallMount ? 1 : 0;
      animWall += (targetWall - animWall) * 0.14;

      const targetDetach = s.magnetDetached && !s.pose.wallMount ? 1 : 0;
      animDetachLift += (targetDetach - animDetachLift) * 0.14;
      animOffsetX += ((s.baseOffset?.x || 0) - animOffsetX) * 0.24;
      animOffsetZ += ((s.baseOffset?.z || 0) - animOffsetZ) * 0.24;

      // Smoothly position & orient entire octoRoot on Desk Floor vs Magnetic Wall
      const floorPos = new THREE.Vector3(animOffsetX, animDetachLift * 16, animOffsetZ);
      const wallPos = new THREE.Vector3(animOffsetX, 42 + animOffsetZ, -43.4);
      octoRoot.position.lerpVectors(floorPos, wallPos, animWall);
      octoRoot.rotation.x = animWall * (Math.PI / 2);

      // Hide rear magnetic wall automatically when orbiting behind it so rear 3 tentacles stay unobstructed
      propsGroup.wallGroup.visible = camera.position.z > -32;

      const targetHeadLift = s.headAssembled ? 0 : 1;
      animHeadLift += (targetHeadLift - animHeadLift) * 0.14;
      headAssemblyGroup.position.y = animHeadLift * 20;

      // Animate 3 independent rear tentacle modules (snap or live drag)
      ['left', 'right', 'neck'].forEach((arm) => {
        const mod = rearModules[arm];
        if (mod.dragOffset) {
          mod.animOffset.lerp(mod.dragOffset, 0.55);
        } else {
          const targetOff = s.rearDetached?.[arm] ? REAR_DETACH_OFFSETS[arm] : new THREE.Vector3(0, 0, 0);
          mod.animOffset.lerp(targetOff, 0.18);
        }
        mod.group.position.copy(mod.animOffset);
      });

      buttonBounce.power *= 0.82;
      buttonBounce.light *= 0.82;
      const pBtn = suctionButtons.powerBtn;
      pBtn.btnGroup.scale.setScalar(1 - buttonBounce.power * 0.16);
      pBtn.glowRing.material.opacity = s.btConnected ? 0.85 : 0.25;
      pBtn.capMat.emissiveIntensity = s.btPlaying ? 0.55 : s.btConnected ? 0.25 : 0.02;

      const lBtn = suctionButtons.lightBtn;
      lBtn.glowRing.material.opacity = s.lampLevel > 0 ? 0.92 : 0.25;
      lBtn.capMat.emissiveIntensity = 0.1 + s.lampLevel * 0.28;

      if (leftRig && rightRig && neckRig) {
        leftRig.applyPose(animPose.left);
        rightRig.applyPose(animPose.right);
        neckRig.applyPose(animPose.neck);

        updateTentacleAttachments(leftRig, leftAttach);
        updateTentacleAttachments(rightRig, rightAttach);
        updateTentacleAttachments(neckRig, neckAttach);
        updateLampLightButton(neckRig, lBtn, buttonBounce.light);

        // Update all items stuck onto suction pads (tracking rear module offsets too!)
        for (const entry of attachedItemMap.values()) {
          const it = entry.data;
          if (!it) continue;
          const attach = getAttach(it.side);
          const pad = attach?.pads[it.padIndex];
          const modOffset = rearModules[it.side]?.group.position || new THREE.Vector3();
          if (pad) {
            entry.holder.position.copy(pad.mesh.position).add(modOffset);
            entry.holder.quaternion.copy(pad.mesh.quaternion);
            if (it.offset) {
              const clamped = clampItemOffset(it.offset);
              entry.mesh.position.set(clamped[0], clamped[1], clamped[2]);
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
});

export default OctoViewport;
