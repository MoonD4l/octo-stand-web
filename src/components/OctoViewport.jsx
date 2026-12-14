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
  updateSuctionButtonsOnNeck,
  buildRearTentacleCollars,
  buildRearTentacleLegoJoints,
  buildHeadAssemblyModules,
  buildHeadAIVoiceIndicator,
  buildOctoBodyUndersideMagnet,
  buildDetachableMagneticDock,
  buildDeskProps,
} from '../three/octoExtras.js';
import {
  buildInteractiveHairTieMesh,
  buildHairTieSnapIndicators,
  buildPictureBookMesh,
  buildBookCradleZoneIndicator,
} from '../three/interactiveProps.js';
import { COLOR_THEMES, LAMP_LEVELS } from '../data/presets.js';

function createBufferGeo(partData) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(partData.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(partData.normals, 3));
  geo.setIndex(partData.indices);
  return geo;
}

const BOOK_CRADLE_LOCAL_POS = new THREE.Vector3(0, 41.2, 13.8);
const BOOK_CRADLE_EULER = new THREE.Euler(-0.18, 0, 0);
const BOOK_DESK_POS = new THREE.Vector3(-45, 8.2, 18);
const BOOK_DESK_EULER = new THREE.Euler(-0.35, 0.28, 0);
const HAIR_TIE_DESK_POS = new THREE.Vector3(34, -0.1, 24);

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
  rearTentaclesDetached = false,
  magnetDetached,
  onSetMagnetDetached,
  baseOffset,
  onBaseOffsetChange,
  onPressPowerButton,
  onPressLightButton,
  aiState = 'idle',
  hairTieState = { mode: 'desk', side: 'right', t: 0.70 },
  onHairTieStateChange,
  bookState = { mode: 'desk' },
  onBookStateChange,
  onBookSupportChange,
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
    rearTentaclesDetached,
    magnetDetached,
    baseOffset,
    aiState,
    hairTieState,
    bookState,
    onPoseChange,
    onSelectPart,
    onUpdateAttachedItem,
    onAttachToPad,
    onSetHeadAssembled,
    onSetMagnetDetached,
    onBaseOffsetChange,
    onPressPowerButton,
    onPressLightButton,
    onHairTieStateChange,
    onBookStateChange,
    onBookSupportChange,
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
      book_view: { pos: [0, 46, 134], target: [0, 36, 8] },
      back_module: { pos: [-26, 46, -124], target: [0, 32, -8] },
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
    const { mats, scene, gradientTargets, padMeshes, rearCollars } = sceneRefs.current;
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
    if (rearCollars) {
      rearCollars.children.forEach((c) => {
        if (c.material) c.material.color.set(theme.legs);
      });
    }
    gradientTargets.forEach((gt) => {
      applyVerticalGradient(gt.geometry, theme.legs, theme.body, 3.0, 14.2, gt.restPositions);
    });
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
    camera.position.set(0, 48, 142);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.domElement.style.touchAction = 'none';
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
    keyLight.shadow.camera.left = -95;
    keyLight.shadow.camera.right = 95;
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
        roughness: 0.45,
        metalness: 0.25,
      }),
      magnetCore: new THREE.MeshStandardMaterial({
        color: initTheme.magnetCore,
        roughness: 0.38,
        metalness: 0.32,
      }),
    };

    const wallMountContainer = new THREE.Group();
    scene.add(wallMountContainer);

    // Main circular black magnetic base dock
    const magneticDock = buildDetachableMagneticDock(mats.magnetRim, mats.magnetCore);
    wallMountContainer.add(magneticDock);

    const octoRoot = new THREE.Group();
    wallMountContainer.add(octoRoot);

    const headAssemblyGroup = new THREE.Group();
    octoRoot.add(headAssemblyGroup);

    const headAIVoice = buildHeadAIVoiceIndicator();
    headAssemblyGroup.add(headAIVoice.group);

    const propsGroup = buildDeskProps();
    octoRoot.add(propsGroup.root);
    propsGroup.deskGroup.parent?.remove(propsGroup.deskGroup);
    scene.add(propsGroup.deskGroup);

    // Enlarged dual buttons mounted vertically on the lamp tentacle
    const suctionButtons = buildSuctionButtons(mats.suction);

    // Clean non-magnetic silicone collars & Lego-style couplings on the 3 rear tentacles
    const rearCollars = buildRearTentacleCollars(mats.legs);
    octoRoot.add(rearCollars);

    const legoJoints = buildRearTentacleLegoJoints(mats.body);
    octoRoot.add(legoJoints.bodySocketsGroup);

    const leftTentacleGroup = new THREE.Group();
    const rightTentacleGroup = new THREE.Group();
    const neckTentacleGroup = new THREE.Group();
    octoRoot.add(leftTentacleGroup, rightTentacleGroup, neckTentacleGroup);
    leftTentacleGroup.add(legoJoints.pegGroups.left.group);
    rightTentacleGroup.add(legoJoints.pegGroups.right.group);
    neckTentacleGroup.add(legoJoints.pegGroups.neck.group);
    neckTentacleGroup.add(suctionButtons.group);

    const headModules = buildHeadAssemblyModules(mats.body);
    octoRoot.add(headModules.bodySocket);
    headAssemblyGroup.add(headModules.headConnector);

    const octoUndersideMagnet = buildOctoBodyUndersideMagnet(mats.magnetRim, mats.magnetCore);
    octoRoot.add(octoUndersideMagnet);

    const btLedMat = new THREE.MeshBasicMaterial({ color: '#6ee7ff' });
    const btLed = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 16), btLedMat);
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

    // New Interactive Props: Hair Tie + Snap Indicators, Open Picture Book + Cradle Indicator
    const hairTieObj = buildInteractiveHairTieMesh();
    hairTieObj.group.position.copy(HAIR_TIE_DESK_POS);
    hairTieObj.group.rotation.set(Math.PI / 2, 0, 0);
    scene.add(hairTieObj.group);

    const hairTieIndicators = buildHairTieSnapIndicators();
    octoRoot.add(hairTieIndicators.group);

    const bookObj = buildPictureBookMesh();
    bookObj.group.position.copy(BOOK_DESK_POS);
    bookObj.group.rotation.copy(BOOK_DESK_EULER);
    bookObj.group.scale.setScalar(0.84);
    scene.add(bookObj.group);

    const bookCradleIndicator = buildBookCradleZoneIndicator();
    octoRoot.add(bookCradleIndicator.group);

    // Rhino-style Gumball Gizmo in world space
    const gumball = new GumballGizmo();
    scene.add(gumball.group);

    let disposed = false;
    const animPose = JSON.parse(JSON.stringify(stateRef.current.pose));
    let animHeadLift = stateRef.current.headAssembled ? 0 : 1;
    let animRearDetach = stateRef.current.rearTentaclesDetached ? 1 : 0;
    let animDetachLift = stateRef.current.magnetDetached ? 1 : 0;
    let animDragLift = 0;
    let magnetSnapBounce = 0;
    let animOffsetX = stateRef.current.baseOffset?.x || 0;
    let animOffsetZ = stateRef.current.baseOffset?.z || 0;
    let buttonBounce = { power: 0, light: 0 };

    // Smooth head yaw rotation state (4.A)
    let headYaw = 0;
    let headYawTarget = 0;
    let headHovered = false;

    // Hair tie & picture book animation state
    const hairTieWorldPos = HAIR_TIE_DESK_POS.clone();
    const hairTieWorldQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
    let hairTieSnapPop = 1;
    let nearestHairSlot = null;
    let nearestHairDist = Infinity;

    const bookWorldPos = BOOK_DESK_POS.clone();
    const bookWorldQuat = new THREE.Quaternion().setFromEuler(BOOK_DESK_EULER);
    let bookScale = 0.84;
    let lastBookSupported = false;

    let leftRig = null;
    let rightRig = null;
    let neckRig = null;
    let leftAttach = null;
    let rightAttach = null;
    let lampHeadPivot = null;
    const lampRestTip = new THREE.Vector3();
    let lampPointLight = null;
    let lampSpotLight = null;

    const gradientTargets = [];
    const padMeshes = [];
    const selectableMeshes = [];
    const headMeshes = [];
    const tentacleDragMeshes = [];
    const bodyDragMeshes = [octoUndersideMagnet];
    const hairTieHitMeshes = [hairTieObj.group];
    const bookHitMeshes = [bookObj.group];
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

        const headMesh = addPart(p.headDome, mats.body, headAssemblyGroup, { kind: 'head' });
        const eyesMesh = addPart(p.eyes, mats.eye, headAssemblyGroup, { kind: 'head' });
        headMeshes.push(headMesh, eyesMesh);

        const baseHubGeo = createBufferGeo(p.baseHub);
        applyVerticalGradient(baseHubGeo, initTheme.legs, initTheme.body, 3.0, 14.2);
        gradientTargets.push({ geometry: baseHubGeo, restPositions: null });
        const baseHubMesh = new THREE.Mesh(baseHubGeo, mats.gradientBody);
        baseHubMesh.castShadow = true;
        baseHubMesh.receiveShadow = true;
        baseHubMesh.userData.selectPart = { kind: 'body' };
        selectableMeshes.push(baseHubMesh);
        bodyDragMeshes.push(baseHubMesh);
        octoRoot.add(baseHubMesh);

        bodyDragMeshes.push(addPart(p.baseBottomPlate, mats.magnetCore, octoRoot, { kind: 'body' }));
        bodyDragMeshes.push(addPart(p.legFrontBody, mats.legs, octoRoot, { kind: 'body' }));
        bodyDragMeshes.push(addPart(p.legFrontTip, mats.tips, octoRoot, { kind: 'body' }));
        bodyDragMeshes.push(addPart(p.legLeftBody, mats.legs, octoRoot, { kind: 'body' }));
        bodyDragMeshes.push(addPart(p.legLeftTip, mats.tips, octoRoot, { kind: 'body' }));
        bodyDragMeshes.push(addPart(p.legRightBody, mats.legs, octoRoot, { kind: 'body' }));
        bodyDragMeshes.push(addPart(p.legRightTip, mats.tips, octoRoot, { kind: 'body' }));

        // Left Tentacle
        leftRig = new TentacleRig(p.tentacleLeft, { curlAxis: [0.22, 0, -0.97] });
        applyVerticalGradient(leftRig.geometry, initTheme.legs, initTheme.body, 3.0, 14.2, leftRig.restPositions);
        gradientTargets.push({ geometry: leftRig.geometry, restPositions: leftRig.restPositions });
        const leftMesh = new THREE.Mesh(leftRig.geometry, mats.gradientBody);
        leftMesh.castShadow = true;
        leftMesh.receiveShadow = true;
        leftMesh.userData.selectPart = { kind: 'arm', arm: 'left' };
        selectableMeshes.push(leftMesh);
        tentacleDragMeshes.push(leftMesh);
        leftTentacleGroup.add(leftMesh);

        leftAttach = buildTentacleAttachments('left', mats.suction);
        leftAttach.pads.forEach((pad) => padMeshes.push(pad.mesh));
        leftTentacleGroup.add(leftAttach.group);

        // Right Tentacle
        rightRig = new TentacleRig(p.tentacleRight, { curlAxis: [0.22, 0, 0.97] });
        applyVerticalGradient(rightRig.geometry, initTheme.legs, initTheme.body, 3.0, 14.2, rightRig.restPositions);
        gradientTargets.push({ geometry: rightRig.geometry, restPositions: rightRig.restPositions });
        const rightMesh = new THREE.Mesh(rightRig.geometry, mats.gradientBody);
        rightMesh.castShadow = true;
        rightMesh.receiveShadow = true;
        rightMesh.userData.selectPart = { kind: 'arm', arm: 'right' };
        selectableMeshes.push(rightMesh);
        tentacleDragMeshes.push(rightMesh);
        rightTentacleGroup.add(rightMesh);

        rightAttach = buildTentacleAttachments('right', mats.suction);
        rightAttach.pads.forEach((pad) => padMeshes.push(pad.mesh));
        rightTentacleGroup.add(rightAttach.group);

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
        tentacleDragMeshes.push(neckMesh);
        neckTentacleGroup.add(neckMesh);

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
        neckTentacleGroup.add(lampHeadPivot);

        stateRef.current.attachedItems.forEach((it, idx) => {
          const holder = new THREE.Group();
          const mesh = buildExampleItemMesh(it.type, it.uid, it.variant ?? idx);
          holder.add(mesh);
          octoRoot.add(holder);
          attachedItemMap.set(it.uid, { holder, mesh, pop: 1, data: it });
        });

        setLoading(false);
      });

    // Raycasting & Multi-Interaction Drag State
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const dragPlane = new THREE.Plane();
    const planeHit = new THREE.Vector3();

    let activeGumball = null;
    let activeButtonClick = false;
    let activeHeadDrag = null;
    let activePropDrag = null; // { kind: 'hairTie' | 'pictureBook', startWorld, startHit, detachedFromSnap }
    let activeTentacleDrag = null; // { arm, t, startPose, startHit }
    let activeBodyDrag = null; // { startOffset, startHit, moved }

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
        const armGroup = sel.arm === 'left' ? leftTentacleGroup : sel.arm === 'right' ? rightTentacleGroup : neckTentacleGroup;
        const localPos = rig.getFrameAt(sel.t ?? 0.90).position.clone();
        return armGroup.localToWorld(localPos);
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

      // 2. Check Suction-Pad Buttons (Power & Light on lamp neck)
      const btnHits = raycaster.intersectObjects(buttonObjects, false);
      if (btnHits.length > 0) {
        const action = btnHits[0].object.userData.buttonAction;
        activeButtonClick = true;
        controls.enabled = false;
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

      // 3. Check Hair Tie direct drag
      const hairHits = raycaster.intersectObjects(hairTieHitMeshes, true);
      if (hairHits.length > 0) {
        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        const startWorld = hairTieWorldPos.clone();
        dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), startWorld);
        raycaster.ray.intersectPlane(dragPlane, dragStartHit);
        activePropDrag = {
          kind: 'hairTie',
          startWorld,
          startHit: dragStartHit.clone(),
          detached: stateRef.current.hairTieState?.mode !== 'snapped',
        };
        controls.enabled = false;
        hairTieIndicators.group.visible = true;
        renderer.domElement.style.cursor = 'grabbing';
        setStatusPill('머리끈을 양쪽 보라색 촉수 근처로 끌어보세요 🎀');
        e.stopPropagation();
        return;
      }

      // 4. Check Picture Book direct drag
      const bookHits = raycaster.intersectObjects(bookHitMeshes, true);
      if (bookHits.length > 0) {
        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        const startWorld = bookWorldPos.clone();
        dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), startWorld);
        raycaster.ray.intersectPlane(dragPlane, dragStartHit);
        activePropDrag = {
          kind: 'pictureBook',
          startWorld,
          startHit: dragStartHit.clone(),
          detached: stateRef.current.bookState?.mode !== 'placed',
        };
        controls.enabled = false;
        bookCradleIndicator.group.visible = true;
        renderer.domElement.style.cursor = 'grabbing';
        setStatusPill('그림책을 양쪽 보라색 촉수 사이 거치 영역으로 끌어보세요 📖');
        e.stopPropagation();
        return;
      }

      // 5. Check Head direct horizontal drag (Head Rotation Interaction)
      const headHits = raycaster.intersectObjects(headMeshes, false);
      if (headHits.length > 0) {
        activeHeadDrag = {
          startClientX: e.clientX,
          startYaw: headYaw,
        };
        controls.enabled = false;
        renderer.domElement.style.cursor = 'grabbing';
        setStatusPill('문어 머리를 좌우로 드래그해 회전해 보세요');
        e.stopPropagation();
        return;
      }

      // 6. Check Direct Tentacle Drag (supports intuitive inward bending for book cradling or posing)
      const tentHits = raycaster.intersectObjects(tentacleDragMeshes, false);
      if (tentHits.length > 0) {
        const sp = tentHits[0].object.userData.selectPart;
        if (sp?.kind === 'arm') {
          const localPt = octoRoot.worldToLocal(tentHits[0].point.clone());
          const tGuess = sp.arm === 'neck' ? 0.88 : localPt.y < 36 ? 0.50 : 0.88;
          const camDir = new THREE.Vector3();
          camera.getWorldDirection(camDir);
          dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), tentHits[0].point);
          raycaster.ray.intersectPlane(dragPlane, dragStartHit);
          activeTentacleDrag = {
            arm: sp.arm,
            t: tGuess,
            startPose: JSON.parse(JSON.stringify(stateRef.current.pose)),
            startHit: dragStartHit.clone(),
          };
          controls.enabled = false;
          renderer.domElement.style.cursor = 'grabbing';
          e.stopPropagation();
          return;
        }
      }

      // 7. Check Whole-Product Body / Legs Drag across the Steel Desk + Magnetic Snap
      const bodyHits = raycaster.intersectObjects(bodyDragMeshes, true);
      if (bodyHits.length > 0) {
        dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 0));
        if (!raycaster.ray.intersectPlane(dragPlane, dragStartHit)) {
          dragStartHit.copy(bodyHits[0].point);
        }
        activeBodyDrag = {
          startOffset: { ...(stateRef.current.baseOffset || { x: 0, z: 0 }) },
          startHit: dragStartHit.clone(),
          moved: false,
        };
        controls.enabled = false;
        renderer.domElement.style.cursor = 'grabbing';
        setStatusPill('철제 책상 위 전체 이동 · 검은색 자석 플레이트로 스냅 가능 🧲');
        e.stopPropagation();
        return;
      }
    };

    const onPointerMove = (e) => {
      getPointerNDC(e);
      raycaster.setFromCamera(pointer, camera);

      // A. Active Head Rotation Drag
      if (activeHeadDrag) {
        const deltaX = e.clientX - activeHeadDrag.startClientX;
        headYawTarget = Math.max(-0.96, Math.min(0.96, activeHeadDrag.startYaw + deltaX * 0.011));
        setStatusPill('문어 머리 좌우 회전 중 · 놓으면 부드럽게 원위치');
        return;
      }

      // B. Active Interactive Prop Drag (Hair Tie or Picture Book)
      if (activePropDrag) {
        if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
          const delta = planeHit.clone().sub(activePropDrag.startHit);
          const nextWorld = activePropDrag.startWorld.clone().add(delta);

          if (activePropDrag.kind === 'hairTie') {
            nextWorld.y = Math.max(1.2, nextWorld.y);
            if (!activePropDrag.detached && nextWorld.distanceTo(activePropDrag.startWorld) > 8) {
              activePropDrag.detached = true;
              stateRef.current.onHairTieStateChange?.({ mode: 'desk', side: 'right', t: 0.70 });
            }
            hairTieWorldPos.copy(nextWorld);

            // Evaluate closest tentacle snap slot
            nearestHairSlot = null;
            nearestHairDist = Infinity;
            const slotWorld = new THREE.Vector3();
            for (const slot of hairTieIndicators.slots) {
              slot.ring.getWorldPosition(slotWorld);
              const d = nextWorld.distanceTo(slotWorld);
              if (d < nearestHairDist) {
                nearestHairDist = d;
                nearestHairSlot = slot;
              }
            }
            const canSnap = nearestHairSlot && nearestHairDist < 15.0;
            hairTieIndicators.slots.forEach((slot) => {
              const isTarget = canSnap && slot === nearestHairSlot;
              slot.mat.color.set(isTarget ? '#2ec4b6' : '#8b68e8');
              slot.mat.opacity = isTarget ? 0.92 : 0.36;
              slot.ring.scale.setScalar(isTarget ? 1.18 : 1.0);
            });
            setStatusPill(
              canSnap
                ? '놓으면 촉수에 팔찌처럼 쏙! 걸려요 🎀'
                : '머리끈을 양쪽 보라색 촉수 근처로 끌어보세요 🎀'
            );
          } else if (activePropDrag.kind === 'pictureBook') {
            nextWorld.y = Math.max(8.6, nextWorld.y);
            if (!activePropDrag.detached && nextWorld.distanceTo(activePropDrag.startWorld) > 10) {
              activePropDrag.detached = true;
              stateRef.current.onBookStateChange?.({ mode: 'desk' });
            }
            bookWorldPos.copy(nextWorld);

            const cradleWorld = octoRoot.localToWorld(BOOK_CRADLE_LOCAL_POS.clone());
            const distToCradle = nextWorld.distanceTo(cradleWorld);
            const inZone = distToCradle < 24.5;
            bookCradleIndicator.frameMat.color.set(inZone ? '#2ec4b6' : '#8b68e8');
            bookCradleIndicator.frameMat.opacity = inZone ? 0.42 : 0.18;
            bookCradleIndicator.lineMat.color.set(inZone ? '#14b8a6' : '#6d4aff');
            setStatusPill(
              inZone
                ? '놓으면 거치대에 그림책이 세워져요! (양쪽 촉수를 안쪽으로 구부려 보세요) 📖'
                : '그림책을 꼬옥토 양쪽 촉수 사이로 가져가 보세요 📖'
            );
          }
        }
        return;
      }

      // C. Active Direct Tentacle Drag
      if (activeTentacleDrag) {
        const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
        if (dist >= 5 && raycaster.ray.intersectPlane(dragPlane, planeHit)) {
          const deltaWorld = planeHit.clone().sub(activeTentacleDrag.startHit);
          const arm = activeTentacleDrag.arm;
          const rig = arm === 'left' ? leftRig : arm === 'right' ? rightRig : neckRig;
          if (rig) {
            rig.computeSpineOnly(activeTentacleDrag.startPose[arm]);
            const startLocal = rig.getFrameAt(activeTentacleDrag.t).position;
            const startWorld = octoRoot.localToWorld(startLocal.clone());
            const targetWorld = startWorld.add(deltaWorld);
            const targetLocal = octoRoot.worldToLocal(targetWorld);
            const solved = rig.solveToTarget(
              targetLocal,
              activeTentacleDrag.startPose[arm],
              activeTentacleDrag.t < 0.65 ? 'mid' : 'tip'
            );
            stateRef.current.onPoseChange?.({ ...activeTentacleDrag.startPose, [arm]: solved });
            setStatusPill(
              arm === 'left'
                ? '왼쪽 촉수 구부리는 중 (책이나 소품에 맞춰 조절해 보세요)'
                : arm === 'right'
                ? '오른쪽 촉수 구부리는 중 (책이나 소품에 맞춰 조절해 보세요)'
                : '조명 촉수 각도 조절 중'
            );
          }
        }
        return;
      }

      // C-2. Active Whole-Product Drag across Steel Desk + Magnetic Snap Feedback
      if (activeBodyDrag) {
        const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
        if (dist >= 4 && raycaster.ray.intersectPlane(dragPlane, planeHit)) {
          activeBodyDrag.moved = true;
          const delta = planeHit.clone().sub(activeBodyDrag.startHit);
          const nx = Math.max(-56, Math.min(56, activeBodyDrag.startOffset.x + delta.x));
          const nz = Math.max(-32, Math.min(34, activeBodyDrag.startOffset.z + delta.z));
          stateRef.current.onBaseOffsetChange?.({ x: nx, z: nz });

          const nearDock = Math.hypot(nx, nz) < 18.5;
          const snapRingMat = magneticDock.userData.snapRingMat;
          if (snapRingMat) {
            snapRingMat.color.set(nearDock ? '#2ec4b6' : '#8b68e8');
            snapRingMat.opacity = nearDock ? 0.95 : 0.62;
          }
          setStatusPill(
            nearDock
              ? '놓으면 검은색 원형 자석 플레이트에 착! 스냅돼요 🧲'
              : '철제 책상 위 이동 중 · 놓으면 철제 책상에 자석으로 붙어요 🧲'
          );
        }
        return;
      }

      // D. Active Gumball Gizmo Drag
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
        } else if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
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
        return;
      }

      // E. Hover Feedback
      headHovered = false;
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
        setStatusPill(
          act === 'power'
            ? '조명 촉수 하단 · BT 전원 버튼 (클릭)'
            : '조명 촉수 상단 · 3단계 조명 버튼 (클릭)'
        );
        return;
      }

      const hairHits = raycaster.intersectObjects(hairTieHitMeshes, true);
      if (hairHits.length > 0) {
        renderer.domElement.style.cursor = 'grab';
        setStatusPill(
          stateRef.current.hairTieState?.mode === 'snapped'
            ? '머리끈 드래그: 촉수에서 분리 또는 위치 이동 🎀'
            : '머리끈 드래그: 보라색 촉수에 팔찌처럼 걸기 🎀'
        );
        return;
      }

      const bookHits = raycaster.intersectObjects(bookHitMeshes, true);
      if (bookHits.length > 0) {
        renderer.domElement.style.cursor = 'grab';
        setStatusPill(
          stateRef.current.bookState?.mode === 'placed'
            ? '그림책 드래그: 거치대에서 내려놓기 📖'
            : '그림책 드래그: 양쪽 촉수 사이에 올려 세우기 📖'
        );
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

      const headHits = raycaster.intersectObjects(headMeshes, false);
      if (headHits.length > 0) {
        headHovered = true;
        renderer.domElement.style.cursor = 'grab';
        setStatusPill('AI 음성 머리: 좌우 드래그로 회전 · 클릭 시 선택');
        return;
      }

      const tentHits = raycaster.intersectObjects(tentacleDragMeshes, false);
      if (tentHits.length > 0) {
        renderer.domElement.style.cursor = 'grab';
        setStatusPill('촉수 직접 드래그로 구부리기 · 클릭 시 검볼 표시');
        return;
      }

      const bodyHits = raycaster.intersectObjects(bodyDragMeshes, true);
      if (bodyHits.length > 0) {
        renderer.domElement.style.cursor = 'grab';
        setStatusPill('제품 본체 드래그: 철제 책상 이동 및 자석 스냅 🧲');
        return;
      }

      renderer.domElement.style.cursor = 'default';
      setStatusPill(null);
    };

    const onPointerUp = (e) => {
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);

      if (activeButtonClick) {
        activeButtonClick = false;
        controls.enabled = true;
        return;
      }

      if (activeHeadDrag) {
        activeHeadDrag = null;
        headYawTarget = 0; // Smoothly return to neutral after release
        controls.enabled = true;
        setStatusPill(null);
        if (dist < 5) {
          stateRef.current.onSelectPart?.({ kind: 'head' });
        }
        return;
      }

      if (activePropDrag) {
        const kind = activePropDrag.kind;
        activePropDrag = null;
        controls.enabled = true;
        hairTieIndicators.group.visible = false;
        bookCradleIndicator.group.visible = false;

        if (kind === 'hairTie') {
          if (nearestHairSlot && nearestHairDist < 15.0) {
            hairTieSnapPop = 1.24;
            stateRef.current.onHairTieStateChange?.({
              mode: 'snapped',
              side: nearestHairSlot.side,
              t: nearestHairSlot.t,
            });
          } else {
            stateRef.current.onHairTieStateChange?.({
              mode: 'desk',
              side: 'right',
              t: 0.70,
            });
          }
          nearestHairSlot = null;
          nearestHairDist = Infinity;
        } else if (kind === 'pictureBook') {
          const cradleWorld = octoRoot.localToWorld(BOOK_CRADLE_LOCAL_POS.clone());
          if (bookWorldPos.distanceTo(cradleWorld) < 24.5) {
            stateRef.current.onBookStateChange?.({ mode: 'placed' });
          } else {
            stateRef.current.onBookStateChange?.({ mode: 'desk' });
          }
        }
        setStatusPill(null);
        return;
      }

      if (activeTentacleDrag) {
        const arm = activeTentacleDrag.arm;
        const t = activeTentacleDrag.t;
        activeTentacleDrag = null;
        controls.enabled = true;
        setStatusPill(null);
        if (dist < 5) {
          stateRef.current.onSelectPart?.({ kind: 'arm', arm, t });
        }
        return;
      }

      if (activeBodyDrag) {
        const wasMoved = activeBodyDrag.moved;
        activeBodyDrag = null;
        controls.enabled = true;
        const snapRingMat = magneticDock.userData.snapRingMat;
        if (snapRingMat) {
          snapRingMat.color.set('#7c6aa8');
          snapRingMat.opacity = 0.45;
        }
        if (!wasMoved || dist < 5) {
          setStatusPill(null);
          stateRef.current.onSelectPart?.({ kind: 'body' });
        } else {
          const cur = stateRef.current.baseOffset || { x: 0, z: 0 };
          const nearDock = Math.hypot(cur.x, cur.z) < 18.5;
          if (nearDock) {
            stateRef.current.onBaseOffsetChange?.({ x: 0, z: 0 });
            stateRef.current.onSetMagnetDetached?.(false);
            magnetSnapBounce = 1.0;
            setStatusPill('검은색 원형 자석 플레이트에 스냅 부착 완료! 🧲');
          } else {
            stateRef.current.onSetMagnetDetached?.(false);
            magnetSnapBounce = 1.0;
            setStatusPill('철제 책상 면에 자석으로 착! 부착되었어요 🧲');
          }
          window.setTimeout(() => setStatusPill(null), 1800);
        }
        return;
      }

      if (activeGumball) {
        const sel = stateRef.current.selection;
        if (sel?.kind === 'body') {
          const cur = stateRef.current.baseOffset || { x: 0, z: 0 };
          if (Math.hypot(cur.x, cur.z) < 16) {
            stateRef.current.onBaseOffsetChange?.({ x: 0, z: 0 });
            stateRef.current.onSetMagnetDetached?.(false);
            magnetSnapBounce = 1.0;
          }
        }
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

        // 2. Check suction pads in 3D
        const padHits = raycaster.intersectObjects(padMeshes, false);
        if (padHits.length > 0) {
          const sp = padHits[0].object.userData.suctionPad;
          if (sp) {
            stateRef.current.onAttachToPad?.(sp.side, sp.padIndex);
            return;
          }
        }

        // 3. Check selectable 3D model parts
        const partHits = raycaster.intersectObjects(selectableMeshes, false);
        if (partHits.length > 0) {
          const sp = partHits[0].object.userData.selectPart;
          if (sp) {
            if (sp.kind === 'arm' && sp.arm !== 'neck') {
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
    window.addEventListener('pointercancel', onPointerUp);

    sceneRefs.current = {
      scene,
      camera,
      controls,
      mats,
      gradientTargets,
      padMeshes,
      rearCollars,
      attachedItemMap,
      octoRoot,
      cameraAnim: null,
    };

    let rafId = 0;
    const clock = new THREE.Clock();
    const _zAxis = new THREE.Vector3(0, 0, 1);
    const _slotLocalPos = new THREE.Vector3();
    const _slotTangent = new THREE.Vector3();
    const _slotQuat = new THREE.Quaternion();
    const _targetWorldPos = new THREE.Vector3();
    const _targetWorldQuat = new THREE.Quaternion();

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

      controls.autoRotate = s.autoRotate && !activeGumball && !activeHeadDrag && !activePropDrag && !activeTentacleDrag && !activeBodyDrag;
      controls.autoRotateSpeed = 1.65;
      controls.update();

      const alpha = activeGumball || activeTentacleDrag ? 0.45 : 0.16;
      lerpPosePart(animPose.left, s.pose.left, alpha);
      lerpPosePart(animPose.right, s.pose.right, alpha);
      lerpPosePart(animPose.neck, s.pose.neck, alpha);

      // Keep product upright on the Steel Desk (`철제 책상`) and slide/snap via magnet
      wallMountContainer.rotation.x = 0;
      wallMountContainer.position.set(0, 0, 0);

      const targetDetach = s.magnetDetached ? 1 : 0;
      animDetachLift += (targetDetach - animDetachLift) * 0.14;
      const targetDragLift = activeBodyDrag?.moved ? 6.2 : 0;
      animDragLift += (targetDragLift - animDragLift) * 0.25;
      magnetSnapBounce *= 0.84;
      animOffsetX += ((s.baseOffset?.x || 0) - animOffsetX) * 0.24;
      animOffsetZ += ((s.baseOffset?.z || 0) - animOffsetZ) * 0.24;
      octoRoot.position.set(
        animOffsetX,
        animDetachLift * 18 + animDragLift,
        animOffsetZ
      );
      octoRoot.scale.set(
        1 + magnetSnapBounce * 0.025,
        1 - magnetSnapBounce * 0.03,
        1 + magnetSnapBounce * 0.025
      );

      const targetRearDetach = s.rearTentaclesDetached ? 1 : 0;
      animRearDetach += (targetRearDetach - animRearDetach) * 0.14;
      leftTentacleGroup.position.copy(legoJoints.pegGroups.left.dir).multiplyScalar(animRearDetach * 14.5);
      rightTentacleGroup.position.copy(legoJoints.pegGroups.right.dir).multiplyScalar(animRearDetach * 14.5);
      neckTentacleGroup.position.copy(legoJoints.pegGroups.neck.dir).multiplyScalar(animRearDetach * 14.5);
      rearCollars.visible = animRearDetach < 0.08;

      const targetHeadLift = s.headAssembled ? 0 : 1;
      animHeadLift += (targetHeadLift - animHeadLift) * 0.14;
      headAssemblyGroup.position.y = animHeadLift * 20;

      // Smooth head yaw rotation + AI speaking nod/aura
      if (activeHeadDrag) {
        headYaw += (headYawTarget - headYaw) * 0.38;
      } else {
        const aiSway = s.aiState === 'speaking' ? Math.sin(t * 3.8) * 0.08 : s.aiState === 'thinking' ? Math.sin(t * 2.2) * 0.12 : 0;
        headYaw += (aiSway - headYaw) * 0.10;
      }
      headAssemblyGroup.rotation.y = headYaw;
      headAssemblyGroup.rotation.x = s.aiState === 'speaking' ? Math.sin(t * 6.5) * 0.035 : 0;

      // Head AI Voice halo & wave rings
      if (s.aiState === 'speaking') {
        headAIVoice.haloMat.color.set('#38bdf8');
        headAIVoice.haloMat.opacity = 0.65 + Math.sin(t * 8) * 0.25;
      } else if (s.aiState === 'thinking') {
        headAIVoice.haloMat.color.set('#fbbf24');
        headAIVoice.haloMat.opacity = 0.55 + Math.sin(t * 5) * 0.25;
      } else {
        headAIVoice.haloMat.color.set('#8b68e8');
        headAIVoice.haloMat.opacity = headHovered || activeHeadDrag ? 0.72 : 0.24;
      }

      headAIVoice.voiceRings.forEach((vr) => {
        if (s.aiState === 'speaking' || s.aiState === 'thinking') {
          const cycle = (t * 0.75 + vr.phase) % 1;
          vr.mesh.position.y = 22 + cycle * 13;
          vr.mesh.scale.setScalar(0.95 + cycle * 0.85);
          vr.mat.color.set(s.aiState === 'speaking' ? '#60a5fa' : '#fbbf24');
          vr.mat.opacity = Math.sin(cycle * Math.PI) * 0.42;
          vr.mesh.visible = true;
        } else {
          vr.mesh.visible = false;
        }
      });

      buttonBounce.power *= 0.82;
      buttonBounce.light *= 0.82;
      suctionButtons.buttons.forEach((b) => {
        const bounce = b.action === 'power' ? buttonBounce.power : buttonBounce.light;
        b.btnGroup.scale.setScalar(1 - bounce * 0.16);
        if (b.action === 'power') {
          b.glowRing.material.opacity = s.btConnected ? 0.92 : 0.28;
          b.capMat.emissiveIntensity = s.btPlaying ? 0.65 : s.btConnected ? 0.30 : 0.04;
        } else {
          b.glowRing.material.opacity = s.lampLevel > 0 ? 0.94 : 0.24;
          b.capMat.emissiveIntensity = s.lampLevel * 0.28;
        }
      });

      if (leftRig && rightRig && neckRig) {
        leftRig.applyPose(animPose.left);
        rightRig.applyPose(animPose.right);
        neckRig.applyPose(animPose.neck);

        updateTentacleAttachments(leftRig, leftAttach);
        updateTentacleAttachments(rightRig, rightAttach);
        updateSuctionButtonsOnNeck(neckRig, suctionButtons);

        // Update Hair Tie snap indicator rings along left & right tentacles
        if (hairTieIndicators.group.visible) {
          for (const slot of hairTieIndicators.slots) {
            const rig = slot.side === 'left' ? leftRig : rightRig;
            const armGroup = slot.side === 'left' ? leftTentacleGroup : rightTentacleGroup;
            const frame = rig.getFrameAt(slot.t);
            slot.ring.position.copy(frame.position).add(armGroup.position);
            _slotQuat.setFromUnitVectors(_zAxis, frame.tangent);
            slot.ring.quaternion.copy(_slotQuat);
          }
        }

        // Update Hair Tie position & bracelet orientation
        if (activePropDrag?.kind === 'hairTie') {
          hairTieObj.group.position.lerp(hairTieWorldPos, 0.45);
          if (nearestHairSlot && nearestHairDist < 15.0) {
            const rig = nearestHairSlot.side === 'left' ? leftRig : rightRig;
            const frame = rig.getFrameAt(nearestHairSlot.t);
            _slotTangent.copy(frame.tangent).applyQuaternion(octoRoot.getWorldQuaternion(_targetWorldQuat));
            _slotQuat.setFromUnitVectors(_zAxis, _slotTangent.normalize());
            hairTieObj.group.quaternion.slerp(_slotQuat, 0.25);
          }
        } else if (s.hairTieState?.mode === 'snapped') {
          const rig = s.hairTieState.side === 'left' ? leftRig : rightRig;
          const armGroup = s.hairTieState.side === 'left' ? leftTentacleGroup : rightTentacleGroup;
          const frame = rig.getFrameAt(s.hairTieState.t ?? 0.70);
          _slotLocalPos.copy(frame.position);
          _targetWorldPos.copy(_slotLocalPos);
          armGroup.localToWorld(_targetWorldPos);

          octoRoot.getWorldQuaternion(_targetWorldQuat);
          _slotTangent.copy(frame.tangent).applyQuaternion(_targetWorldQuat).normalize();
          _slotQuat.setFromUnitVectors(_zAxis, _slotTangent);

          hairTieWorldPos.lerp(_targetWorldPos, 0.28);
          hairTieWorldQuat.slerp(_slotQuat, 0.28);
          hairTieObj.group.position.copy(hairTieWorldPos);
          hairTieObj.group.quaternion.copy(hairTieWorldQuat);
        } else {
          _targetWorldQuat.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
          hairTieWorldPos.lerp(HAIR_TIE_DESK_POS, 0.18);
          hairTieWorldQuat.slerp(_targetWorldQuat, 0.18);
          hairTieObj.group.position.copy(hairTieWorldPos);
          hairTieObj.group.quaternion.copy(hairTieWorldQuat);
        }
        hairTieSnapPop += (1 - hairTieSnapPop) * 0.18;
        hairTieObj.group.scale.setScalar(hairTieSnapPop);

        // Update Picture Book position (desk vs placed in cradle)
        if (activePropDrag?.kind === 'pictureBook') {
          bookObj.group.position.lerp(bookWorldPos, 0.45);
          bookScale += (0.95 - bookScale) * 0.2;
          bookObj.group.scale.setScalar(bookScale);
        } else if (s.bookState?.mode === 'placed') {
          _targetWorldPos.copy(BOOK_CRADLE_LOCAL_POS);
          octoRoot.localToWorld(_targetWorldPos);
          octoRoot.getWorldQuaternion(_targetWorldQuat);
          _slotQuat.setFromEuler(BOOK_CRADLE_EULER);
          _targetWorldQuat.multiply(_slotQuat);

          bookWorldPos.lerp(_targetWorldPos, 0.22);
          bookWorldQuat.slerp(_targetWorldQuat, 0.22);
          bookScale += (1.0 - bookScale) * 0.18;
          bookObj.group.position.copy(bookWorldPos);
          bookObj.group.quaternion.copy(bookWorldQuat);
          bookObj.group.scale.setScalar(bookScale);
        } else {
          _targetWorldQuat.setFromEuler(BOOK_DESK_EULER);
          bookWorldPos.lerp(BOOK_DESK_POS, 0.18);
          bookWorldQuat.slerp(_targetWorldQuat, 0.18);
          bookScale += (0.84 - bookScale) * 0.18;
          bookObj.group.position.copy(bookWorldPos);
          bookObj.group.quaternion.copy(bookWorldQuat);
          bookObj.group.scale.setScalar(bookScale);
        }

        // Check whether both purple tentacles are actively supporting the placed book
        let supportedNow = false;
        if (s.bookState?.mode === 'placed') {
          const lFrame = leftRig.getFrameAt(0.86).position;
          const rFrame = rightRig.getFrameAt(0.86).position;
          const leftOk = lFrame.z > 8 && lFrame.x < -8 && lFrame.x > -24 && lFrame.y > 22 && lFrame.y < 52;
          const rightOk = rFrame.z > 8 && rFrame.x > 8 && rFrame.x < 24 && rFrame.y > 22 && rFrame.y < 52;
          supportedNow = leftOk && rightOk;
        }
        if (supportedNow !== lastBookSupported) {
          lastBookSupported = supportedNow;
          s.onBookSupportChange?.(supportedNow);
        }

        // Update all items stuck onto suction pads
        for (const entry of attachedItemMap.values()) {
          const it = entry.data;
          if (!it) continue;
          const attach = it.side === 'left' ? leftAttach : rightAttach;
          const armGroup = it.side === 'left' ? leftTentacleGroup : rightTentacleGroup;
          const pad = attach.pads[it.padIndex];
          if (pad) {
            entry.holder.position.copy(pad.mesh.position).add(armGroup.position);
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
      propsGroup.noteGroup.visible = s.activeProp === 'note';
      propsGroup.deskGroup.visible = true;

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
      window.removeEventListener('pointercancel', onPointerUp);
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
