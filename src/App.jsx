import { useEffect, useRef, useState } from 'react';
import {
  RotateCw,
  RotateCcw,
  Sparkles,
  Sun,
  Bluetooth,
  Volume2,
  Play,
  Pause,
  Magnet,
  Palette,
  ShieldCheck,
  Eye,
  Compass,
  Layers,
  Power,
  ArrowDown,
  ArrowRight,
  Trash2,
  Move3d,
  ChevronDown,
  Hand,
  MousePointerClick,
} from 'lucide-react';
import OctoViewport from './components/OctoViewport.jsx';
import { EXAMPLE_ITEMS, getPropSpec } from './three/attachedItems.js';
import {
  COLOR_THEMES,
  DEFAULT_POSE,
  POSE_PRESETS,
  LAMP_LEVELS,
  BLUETOOTH_TRACKS,
} from './data/presets.js';
import { bluetoothAudio } from './audio/bluetoothAudio.js';

export default function App() {
  const [themeId, setThemeId] = useState('lavender');
  const [pose, setPose] = useState(() => JSON.parse(JSON.stringify(DEFAULT_POSE)));
  const [activePresetId, setActivePresetId] = useState('default');
  const [activeProp, setActiveProp] = useState(null);
  const [lampLevel, setLampLevel] = useState(2);
  const [autoRotate, setAutoRotate] = useState(false);
  const [gumballEnabled, setGumballEnabled] = useState(true);
  const [selection, setSelection] = useState({ kind: 'arm', arm: 'right', t: 0.90 });

  const viewportRef = useRef(null);
  const justDraggedTrayRef = useRef(false);
  const [draggingTrayItem, setDraggingTrayItem] = useState(null);
  const [showcaseRenders, setShowcaseRenders] = useState({});
  const [showAdvancedControls, setShowAdvancedControls] = useState(false);

  // Attached items stuck directly onto suction pads (padIndex: 0..2)
  const [attachedItems, setAttachedItems] = useState([
    { uid: 'init-crayon', type: 'crayon', side: 'right', padIndex: 1, rot: [0, 0, 0], offset: [0, 0, 0], variant: 0 },
  ]);
  const [armedItemType, setArmedItemType] = useState('crayon');

  const [headAssembled, setHeadAssembled] = useState(true);
  const [rearDetached, setRearDetached] = useState({ left: false, right: false, neck: false });
  const [magnetDetached, setMagnetDetached] = useState(false);
  const [baseOffset, setBaseOffset] = useState({ x: 0, z: 0 });
  const [cameraCommand, setCameraCommand] = useState(null);

  // Bluetooth speaker state
  const [btConnected, setBtConnected] = useState(true);
  const [btPlaying, setBtPlaying] = useState(false);
  const [btTrackId, setBtTrackId] = useState('lullaby');
  const [btVolume, setBtVolume] = useState(0.55);

  const theme = COLOR_THEMES[themeId];
  const currentLamp = LAMP_LEVELS[lampLevel] || LAMP_LEVELS[2];

  useEffect(() => {
    return () => {
      bluetoothAudio.stop();
    };
  }, []);

  // Subtle fade-in + slide-up scroll reveal (simplified/instant on reduced motion or small mobile)
  useEffect(() => {
    const els = document.querySelectorAll('.reveal-section');
    if (!els.length) return;
    const isReduced =
      window.matchMedia('(prefers-reduced-motion: reduce)').matches || window.innerWidth <= 640;
    if (isReduced || typeof IntersectionObserver === 'undefined') {
      els.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const scrollToSection = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSelectPreset = (preset) => {
    setActivePresetId(preset.id);
    setActiveProp(preset.prop);
    setPose(JSON.parse(JSON.stringify(preset.pose)));
    setMagnetDetached(false);
    if (preset.id === 'wall_magnet') {
      setBaseOffset({ x: 0, z: 0 });
      setCameraCommand({ view: 'front', ts: Date.now() });
    }
  };

  const handleJumpToExperience = (presetIndex = null, view = 'front', options = {}) => {
    if (presetIndex !== null && POSE_PRESETS[presetIndex]) {
      handleSelectPreset(POSE_PRESETS[presetIndex]);
    }
    if (typeof options.headAssembled === 'boolean') {
      setHeadAssembled(options.headAssembled);
    }
    if (typeof options.magnetDetached === 'boolean') {
      setMagnetDetached(options.magnetDetached);
    }
    if (view) {
      setCameraCommand({ view, ts: Date.now() });
    }
    scrollToSection('experience');
  };

  const handleCustomPoseChange = (nextPose) => {
    setActivePresetId('custom');
    setPose(nextPose);
  };

  const coilArmAroundProp = (targetSide, itemType) => {
    const spec = getPropSpec(itemType);
    const sign = targetSide === 'left' ? -1 : 1;
    setActivePresetId('custom');
    setPose((prev) => {
      if (targetSide === 'neck') {
        return {
          ...prev,
          neck: { bendX: 28, bendZ: 0, curl: 48, twist: 0 },
        };
      }
      return {
        ...prev,
        [targetSide]: {
          bendX: 24,
          bendZ: -10 * sign,
          curl: spec.recommendedCurl || 260,
          twist: -20 * sign,
        },
      };
    });
  };

  const handleQuickAddItem = (itemSpec) => {
    setArmedItemType(itemSpec.id);
    setActiveProp(null);
    const preferredSide = itemSpec.defaultPad.side;
    const usedPads = new Set(
      attachedItems.filter((it) => it.side === preferredSide).map((it) => it.padIndex)
    );
    const padPriority = [itemSpec.defaultPad.padIndex, 1, 2, 0];
    let chosenSide = preferredSide;
    let chosenPad = padPriority.find((p) => !usedPads.has(p));
    if (chosenPad === undefined) {
      const otherSide = preferredSide === 'right' ? 'left' : 'right';
      const usedOther = new Set(
        attachedItems.filter((it) => it.side === otherSide).map((it) => it.padIndex)
      );
      const otherPad = padPriority.find((p) => !usedOther.has(p));
      chosenSide = otherPad !== undefined ? otherSide : preferredSide;
      chosenPad = otherPad !== undefined ? otherPad : itemSpec.defaultPad.padIndex;
    }

    const uid = `${itemSpec.id}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const nextItem = {
      uid,
      type: itemSpec.id,
      side: chosenSide,
      padIndex: chosenPad,
      rot: [0, 0, 0],
      offset: [0, 0, 0],
      variant: attachedItems.length,
    };
    setAttachedItems((prev) => [...prev, nextItem]);
    coilArmAroundProp(chosenSide, itemSpec.id);
    setSelection({ kind: 'item', uid });
  };

  const handleAttachToPad = (side, padIndex, overrideType = null, wrapAround = true) => {
    const type = overrideType || armedItemType || 'crayon';
    const existing = attachedItems.find((it) => it.side === side && it.padIndex === padIndex);
    if (existing && !overrideType) {
      setSelection({ kind: 'item', uid: existing.uid });
      return;
    }
    const uid = `${type}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const nextItem = {
      uid,
      type,
      side,
      padIndex,
      rot: [0, 0, 0],
      offset: [0, 0, 0],
      variant: attachedItems.length,
    };
    setAttachedItems((prev) => [
      ...prev.filter((it) => !(it.side === side && it.padIndex === padIndex)),
      nextItem,
    ]);
    if (wrapAround) {
      coilArmAroundProp(side, type);
    }
    setSelection({ kind: 'item', uid });
  };

  const handleSetRearDetached = (arm, detached) => {
    setRearDetached((prev) => ({ ...prev, [arm]: detached }));
  };

  const handleSetWallMount = (wallMount) => {
    setPose((prev) => ({ ...prev, wallMount }));
  };

  const handleTrayItemPointerDown = (itemSpec, e) => {
    const startX = e.clientX;
    const startY = e.clientY;
    let dragged = false;

    const onMove = (ev) => {
      if (!dragged && Math.hypot(ev.clientX - startX, ev.clientY - startY) >= 8) {
        dragged = true;
      }
      if (dragged) {
        setDraggingTrayItem({ item: itemSpec, x: ev.clientX, y: ev.clientY });
      }
    };

    const onUp = (ev) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (dragged) {
        justDraggedTrayRef.current = true;
        setTimeout(() => {
          justDraggedTrayRef.current = false;
        }, 80);
        setDraggingTrayItem(null);
        setArmedItemType(itemSpec.id);
        setActiveProp(null);
        const dropped = viewportRef.current?.dropItemAtClientPos(itemSpec.id, ev.clientX, ev.clientY);
        if (!dropped) {
          handleQuickAddItem(itemSpec);
        }
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleUpdateAttachedItem = (uid, patch) => {
    setAttachedItems((prev) =>
      prev.map((it) => (it.uid === uid ? { ...it, ...patch } : it))
    );
  };

  const handleRemoveSelectedItem = () => {
    if (selection?.kind !== 'item') return;
    setAttachedItems((prev) => prev.filter((it) => it.uid !== selection.uid));
    setSelection({ kind: 'arm', arm: 'right', t: 0.90 });
  };

  const handleWrapSelectedArm = () => {
    const targetArm =
      selection?.kind === 'arm'
        ? selection.arm
        : selection?.kind === 'item'
        ? attachedItems.find((it) => it.uid === selection.uid)?.side || 'right'
        : 'right';

    if (targetArm === 'neck') {
      handleCustomPoseChange({
        ...pose,
        neck: { bendX: 44, bendZ: 0, curl: 48, twist: 0 },
      });
      return;
    }
    const sign = targetArm === 'left' ? -1 : 1;
    handleCustomPoseChange({
      ...pose,
      [targetArm]: {
        bendX: 28,
        bendZ: -12 * sign,
        curl: 285,
        twist: -24 * sign,
      },
    });
  };

  const handleTogglePlay = () => {
    if (!btConnected) setBtConnected(true);
    if (btPlaying) {
      bluetoothAudio.stop();
      setBtPlaying(false);
    } else {
      bluetoothAudio.setVolume(btVolume);
      bluetoothAudio.start(btTrackId);
      setBtPlaying(true);
    }
  };

  const handleSelectTrack = (id) => {
    setBtTrackId(id);
    if (btPlaying) bluetoothAudio.start(id);
  };

  const handleToggleBtPower = () => {
    const next = !btConnected;
    setBtConnected(next);
    if (!next && btPlaying) {
      bluetoothAudio.stop();
      setBtPlaying(false);
    }
  };

  const handleVolumeChange = (v) => {
    const num = Number(v);
    setBtVolume(num);
    bluetoothAudio.setVolume(num);
  };

  const handleResetAll = () => {
    handleSelectPreset(POSE_PRESETS[0]);
    setHeadAssembled(true);
    setRearDetached({ left: false, right: false, neck: false });
    setMagnetDetached(false);
    setBaseOffset({ x: 0, z: 0 });
    setSelection({ kind: 'arm', arm: 'right', t: 0.90 });
    setCameraCommand({ view: 'front', ts: Date.now() });
  };

  const selectedLabel =
    selection?.kind === 'arm'
      ? selection.arm === 'left'
        ? '왼쪽 촉수'
        : selection.arm === 'right'
        ? '오른쪽 촉수'
        : '조명 촉수'
      : selection?.kind === 'head'
      ? '조립식 문어 머리'
      : selection?.kind === 'body'
      ? '자석 바닥 · 본체'
      : selection?.kind === 'item'
      ? `흡착패드 소품 (${EXAMPLE_ITEMS.find((e) => e.id === attachedItems.find((a) => a.uid === selection.uid)?.type)?.label || '소품'})`
      : '선택 없음';

  const featureCards = [
    {
      num: '01',
      title: '유연한 나선형 촉수',
      desc: '일정 굵기 실리콘 심지 구조로 위쪽으로 상승하며 꼬여 색연필과 문구를 감싸 보관합니다.',
      image: showcaseRenders.featSpiral,
      alt: 'KKO·OCTO 나선형으로 감긴 실리콘 촉수 3D 렌더링',
      actionLabel: '나선형 감기 체험',
      onAction: () => handleJumpToExperience(1, 'front'),
    },
    {
      num: '02',
      title: '흡착패드 수납',
      desc: '각 촉수마다 3개씩 배치된 흡착패드가 소품을 미끄럼 없이 잡아주며 촉수로 한 번 더 감쌉니다.',
      image: showcaseRenders.featSuction,
      alt: '촉수 3구 흡착패드와 크레파스 부착 확대 3D 렌더링',
      actionLabel: '흡착패드 확대 보기',
      onAction: () => handleJumpToExperience(0, 'closeup_tentacle'),
    },
    {
      num: '03',
      title: '모듈형 머리 구조',
      desc: '둥근 구형 자석 크래들로 머리와 뒤쪽 촉수 3개가 부드럽게 분리되고 정확한 위치에 스냅 결합됩니다.',
      image: showcaseRenders.featHead,
      alt: '둥근 구형 자석으로 분리된 문어 머리 모듈 3D 렌더링',
      actionLabel: '머리 분리·조립 보기',
      onAction: () => handleJumpToExperience(0, 'head_assembly', { headAssembled: false }),
    },
    {
      num: '04',
      title: '탈부착 자석 바닥판',
      desc: '4개의 원형 맥세이프형 자석이 내장된 무광 블랙 바닥판으로 책상과 철제 벽면 어디든 스냅 고정됩니다.',
      image: showcaseRenders.featMagnet,
      alt: '검은색 무광 맥세이프 4자석 바닥판과 본체 하단 3D 렌더링',
      actionLabel: '자석 바닥 보기',
      onAction: () => handleJumpToExperience(0, 'under_magnet', { magnetDetached: true }),
    },
  ];

  const lifestyleCards = [
    {
      tag: 'ROUTINE 01 · 문구 정리',
      title: '색연필과 크레파스 걸어두기',
      desc: '필통 바닥에 쌓이는 먼지 없이, 촉수에 돌돌 감아 한눈에 꺼내 씁니다.',
      image: showcaseRenders.featSpiral,
      onAction: () => handleJumpToExperience(1, 'front'),
    },
    {
      tag: 'ROUTINE 02 · 잠자리 준비',
      title: '안경 및 머리끈 거치',
      desc: '잠들기 전 아이의 안경과 머리끈을 촉수에 걸어두는 습관을 만듭니다.',
      image: showcaseRenders.lifeGlasses,
      onAction: () => handleJumpToExperience(2, 'front'),
    },
    {
      tag: 'ROUTINE 03 · 소품 수납',
      title: '안전가위 등 작은 소품 부착',
      desc: '촉수의 3구 흡착패드에 가위·그림카드 등을 착 붙여 잃어버리지 않습니다.',
      image: showcaseRenders.featSuction,
      onAction: () => handleJumpToExperience(0, 'closeup_tentacle'),
    },
    {
      tag: 'ROUTINE 04 · 공간 확장',
      title: '자석 바닥판으로 벽면까지 활용',
      desc: '책상 위는 물론 철제 보드나 벽면 자석 패드로 자유롭게 옮겨 붙입니다.',
      image: showcaseRenders.lifeWall,
      onAction: () => handleJumpToExperience(4, 'side'),
    },
  ];

  return (
    <div
      className="app-shell"
      style={{
        '--accent': theme.accent,
        '--bg-top': theme.bgTop,
        '--bg-bottom': theme.bgBottom,
      }}
    >
      {/* Sticky Top Header */}
      <header className="top-nav">
        <div className="nav-inner">
          <a href="#hero" className="brand-lockup">
            <span className="brand-logo">KKO·OCTO</span>
            <span className="brand-kr">꼬옥토</span>
            <span className="brand-sub">5–7세 키즈 실리콘 데스크 스탠드</span>
          </a>
          <nav className="nav-links">
            <a href="#hero">제품 소개</a>
            <a href="#experience">3D 체험</a>
            <a href="#features">핵심 기능</a>
            <a href="#lifestyle">사용 장면</a>
            <a href="#light-sound">조명·사운드</a>
            <a href="#specs">구조·스펙</a>
          </nav>
          <button
            className="nav-cta"
            onClick={() => scrollToSection('experience')}
          >
            <Sparkles size={15} />
            3D 체험하기
          </button>
        </div>
      </header>

      {/* SECTION 01. HERO — 제품 첫인상 */}
      <section id="hero" className="hero-section">
        <div className="hero-grid">
          <div className="hero-copy">
            <div className="hero-badge-row">
              <span className="pill-badge">KKO·OCTO (꼬옥토)</span>
              <span className="pill-badge pill-soft">5~7세 키즈 실리콘 다용도 데스크 스탠드</span>
            </div>
            <h1>
              구부리고, 붙이고, 정리하는{' '}
              <span className="accent-text">나만의 작은 문어</span>
            </h1>
            <p className="hero-lead">
              아이의 작은 책상 위에 펼쳐지는 무한한 상상력. 유연한 촉수와 자석 바닥판으로
              나만의 정리 공간을 만들어 보세요.
            </p>

            <ul className="hero-summary-list">
              <li>
                <span className="summary-dot" />
                <div>
                  <strong>나선형 실리콘 촉수</strong>
                  <span>컵 대신 위쪽으로 돌돌 감아 문구를 안전하게 보관</span>
                </div>
              </li>
              <li>
                <span className="summary-dot pink" />
                <div>
                  <strong>촉수별 3구 흡착패드</strong>
                  <span>크레파스·안경·안전가위를 미끄럼 없이 밀착 고정</span>
                </div>
              </li>
              <li>
                <span className="summary-dot blue" />
                <div>
                  <strong>무광 자석 바닥판 · 3단계 조명</strong>
                  <span>책상과 벽면을 오가는 스냅 고정 &amp; 블루투스 사운드</span>
                </div>
              </li>
            </ul>

            <div className="hero-actions">
              <button
                className="btn-primary hero-cta-btn"
                onClick={() => scrollToSection('experience')}
              >
                <Move3d size={17} />
                3D 체험하기
              </button>
              <button
                className="btn-ghost"
                onClick={() => scrollToSection('features')}
              >
                핵심 구조 살펴보기
                <ArrowRight size={15} />
              </button>
            </div>
          </div>

          <div className="hero-visual-card">
            <div className="hero-visual-stage">
              {showcaseRenders.hero ? (
                <img
                  src={showcaseRenders.hero}
                  alt="KKO·OCTO 실리콘 문어 다용도 스탠드 메인 3D 렌더링"
                  className="hero-render-img"
                />
              ) : (
                <div className="render-placeholder">
                  <div className="spinner" />
                  <span>3D 제품 이미지 준비 중...</span>
                </div>
              )}
              <div className="hero-floating-tag">
                <span className="dot" style={{ background: theme.body }} />
                <strong>{theme.krName}</strong>
                <small>220 × 150 × 180 mm</small>
              </div>
            </div>

            <div className="hero-theme-bar">
              <span>투톤 컬러 미리보기</span>
              <div className="hero-theme-pills">
                {Object.values(COLOR_THEMES).map((c) => (
                  <button
                    key={c.id}
                    className={`hero-theme-pill ${themeId === c.id ? 'active' : ''}`}
                    onClick={() => setThemeId(c.id)}
                  >
                    <i style={{ background: c.body }} />
                    <i style={{ background: c.legs }} />
                    <span>{c.krName}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="scroll-cue">
          <a href="#experience">
            <span>아래 3D 체험관에서 촉수·자석·조명을 직접 조작해 보세요</span>
            <ArrowDown size={15} />
          </a>
        </div>
      </section>

      {/* SECTION 02. INTERACTIVE EXPERIENCE — 직접 체험하기 */}
      <section id="experience" className="studio-section reveal-section">
        <div className="studio-header">
          <span className="eyebrow">02 · INTERACTIVE 3D STUDIO</span>
          <h2>
            직접 만지고 <span className="accent-text">구부리고 붙이는</span> 3D 체험관
          </h2>
          <p className="studio-lead">
            촉수를 직접 드래그해 구부리고, 왼쪽 소품을 촉수로 끌어다 놓아 나선형 감기를 체험해 보세요.
            본체를 드래그하면 자석 바닥판·벽면 스냅이 작동합니다.
          </p>

          <div className="interaction-hints">
            <span><Hand size={13} /> 촉수 드래그: 자유 꺾기</span>
            <span><MousePointerClick size={13} /> 소품 드래그/클릭: 흡착패드 부착·감기</span>
            <span><Magnet size={13} /> 본체 드래그: 책상·벽 자석 스냅</span>
            <span><Layers size={13} /> 머리·뒤촉수 클릭/드래그: 분리·스냅 결합</span>
            <span><Sun size={13} /> 조명 촉수 빨판: 3단 밝기</span>
          </div>
        </div>

        <div className="studio-grid">
          {/* Main 3D Viewport */}
          <div className="viewport-card">
            <OctoViewport
              ref={viewportRef}
              themeId={themeId}
              pose={pose}
              onPoseChange={handleCustomPoseChange}
              lampLevel={lampLevel}
              autoRotate={autoRotate}
              gumballEnabled={gumballEnabled}
              selection={selection}
              onSelectPart={setSelection}
              attachedItems={attachedItems}
              onUpdateAttachedItem={handleUpdateAttachedItem}
              onAttachToPad={handleAttachToPad}
              armedItemType={armedItemType}
              activeProp={activeProp}
              cameraCommand={cameraCommand}
              btConnected={btConnected}
              btPlaying={btPlaying}
              headAssembled={headAssembled}
              onSetHeadAssembled={setHeadAssembled}
              rearDetached={rearDetached}
              onSetRearDetached={handleSetRearDetached}
              magnetDetached={magnetDetached}
              onSetMagnetDetached={setMagnetDetached}
              baseOffset={baseOffset}
              onBaseOffsetChange={setBaseOffset}
              onSetWallMount={handleSetWallMount}
              onPressPowerButton={handleToggleBtPower}
              onPressLightButton={() => setLampLevel((prev) => (prev + 1) % 4)}
              onRendersReady={setShowcaseRenders}
            />

            {/* Top-left info + Gumball legend */}
            <div className="vp-top-left">
              <div className="vp-chip">
                <span className="dot" style={{ background: theme.body }} />
                {theme.krName} · 220×150×180mm
              </div>
              <div className="vp-chip vp-gumball-legend">
                <Move3d size={13} />
                <span>선택: <strong>{selectedLabel}</strong></span>
                <i className="axis-dot red" title="X 이동 / 앞뒤 꺾기" />
                <i className="axis-dot green" title="Y 이동 / 방향 회전" />
                <i className="axis-dot blue" title="Z 이동 / 나선형 감기" />
              </div>
            </div>

            {/* Top-right 3D toggles */}
            <div className="vp-top-right">
              <button
                className={`vp-icon-btn ${gumballEnabled ? 'active' : ''}`}
                onClick={() => setGumballEnabled((v) => !v)}
              >
                <Move3d size={14} />
                <span>검볼 {gumballEnabled ? 'ON' : 'OFF'}</span>
              </button>
              <button
                className={`vp-icon-btn ${autoRotate ? 'active' : ''}`}
                onClick={() => setAutoRotate((v) => !v)}
              >
                <RotateCw size={14} className={autoRotate ? 'spin-slow' : ''} />
                <span>360°</span>
              </button>
            </div>

            {/* Left floating tray: Drag or Click Example Items onto Suction Pads */}
            <div className="vp-item-tray">
              <div className="tray-title">소품 드래그/부착</div>
              {EXAMPLE_ITEMS.map((item) => (
                <button
                  key={item.id}
                  className={`tray-item-btn ${armedItemType === item.id ? 'armed' : ''}`}
                  onPointerDown={(e) => handleTrayItemPointerDown(item, e)}
                  onClick={() => {
                    if (justDraggedTrayRef.current) return;
                    handleQuickAddItem(item);
                  }}
                  title={`촉수로 드래그하거나 클릭해 ${item.label} 부착 + 나선형 감기`}
                >
                  <span className="tray-emoji">{item.emoji}</span>
                  <span className="tray-label">{item.label}</span>
                </button>
              ))}
              {attachedItems.length > 0 && (
                <button
                  className="tray-clear-btn"
                  onClick={() => {
                    setAttachedItems([]);
                    setSelection({ kind: 'arm', arm: 'right', t: 0.90 });
                  }}
                >
                  <Trash2 size={12} /> 모두 떼기
                </button>
              )}
            </div>

            {/* Bottom contextual bar */}
            <div className="vp-bottom-bar">
              <div className="contextual-bar">
                <div className="part-pills">
                  {[
                    { label: '오른쪽 촉수', sel: { kind: 'arm', arm: 'right', t: 0.90 } },
                    { label: '왼쪽 촉수', sel: { kind: 'arm', arm: 'left', t: 0.90 } },
                    { label: '조명 촉수', sel: { kind: 'arm', arm: 'neck', t: 0.92 } },
                    { label: '문어 머리', sel: { kind: 'head' } },
                    { label: '자석 바닥', sel: { kind: 'body' } },
                  ].map((p) => {
                    const isAct =
                      (p.sel.kind === 'arm' && selection?.kind === 'arm' && selection.arm === p.sel.arm) ||
                      (p.sel.kind !== 'arm' && selection?.kind === p.sel.kind);
                    return (
                      <button
                        key={p.label}
                        className={`ctx-part-btn ${isAct ? 'active' : ''}`}
                        onClick={() => setSelection(p.sel)}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>

                <div className="ctx-actions">
                  {(selection?.kind === 'arm' || selection?.kind === 'item') && (
                    <button className="ctx-act-btn primary" onClick={handleWrapSelectedArm}>
                      🌀 촉수로 감싸기
                    </button>
                  )}
                  {selection?.kind === 'arm' && (
                    <button
                      className={`ctx-act-btn ${rearDetached[selection.arm] ? 'on' : ''}`}
                      onClick={() =>
                        handleSetRearDetached(selection.arm, !rearDetached[selection.arm])
                      }
                    >
                      <Layers size={12} /> {rearDetached[selection.arm] ? '촉수 스냅 조립' : '촉수 분리'}
                    </button>
                  )}
                  {selection?.kind === 'item' && (
                    <button className="ctx-act-btn danger" onClick={handleRemoveSelectedItem}>
                      <Trash2 size={12} /> 이 소품 떼기
                    </button>
                  )}
                  <button
                    className={`ctx-act-btn ${!headAssembled ? 'on' : ''}`}
                    onClick={() => {
                      setHeadAssembled((v) => !v);
                      setSelection({ kind: 'head' });
                    }}
                  >
                    <Layers size={12} /> {headAssembled ? '머리 분리' : '머리 조립'}
                  </button>
                  <button
                    className={`ctx-act-btn ${magnetDetached ? 'on' : ''}`}
                    onClick={() => {
                      setMagnetDetached((v) => !v);
                      setSelection({ kind: 'body' });
                    }}
                  >
                    <Magnet size={12} /> {magnetDetached ? '자석 부착' : '자석 탈착'}
                  </button>
                </div>
              </div>

              {/* Camera quick views */}
              <div className="cam-pills">
                <button
                  className="cam-pill"
                  onClick={() => setCameraCommand({ view: 'front', ts: Date.now() })}
                >
                  <Compass size={12} /> 정면
                </button>
                <button
                  className="cam-pill"
                  onClick={() => setCameraCommand({ view: 'closeup_tentacle', ts: Date.now() })}
                >
                  <Eye size={12} /> 흡착패드 확대
                </button>
                <button
                  className="cam-pill"
                  onClick={() => setCameraCommand({ view: 'under_magnet', ts: Date.now() })}
                >
                  <Magnet size={12} /> 자석 바닥 보기
                </button>
                <button
                  className="cam-pill"
                  onClick={() => setCameraCommand({ view: 'rear_modules', ts: Date.now() })}
                >
                  <Layers size={12} /> 뒤쪽 촉수 모듈
                </button>
                <button className="cam-pill" onClick={handleResetAll}>
                  <RotateCcw size={12} /> 초기화
                </button>
              </div>
            </div>
          </div>

          {/* Grouped Inspector Panel with Collapsible Low-Frequency Settings */}
          <aside className="control-panel">
            {/* 1. Color Lineup */}
            <div className="panel-card">
              <div className="panel-title">
                <Palette size={16} />
                <span>투톤 그라데이션 컬러</span>
              </div>
              <div className="color-swatches">
                {Object.values(COLOR_THEMES).map((c) => (
                  <button
                    key={c.id}
                    className={`swatch-btn ${themeId === c.id ? 'active' : ''}`}
                    onClick={() => setThemeId(c.id)}
                  >
                    <span className="swatch-dots">
                      {c.swatch.map((hex, idx) => (
                        <i key={idx} style={{ backgroundColor: hex }} />
                      ))}
                    </span>
                    <span className="swatch-text">
                      <strong>{c.krName}</strong>
                      <small>{c.name}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Quick Pose Presets */}
            <div className="panel-card">
              <div className="panel-title">
                <Sparkles size={16} />
                <span>원클릭 연출 프리셋</span>
              </div>
              <div className="preset-list">
                {POSE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    className={`preset-btn ${activePresetId === p.id ? 'active' : ''}`}
                    onClick={() => handleSelectPreset(p)}
                  >
                    <div className="preset-head">
                      <strong>{p.label}</strong>
                      <span className="preset-badge">{p.badge}</span>
                    </div>
                    <p>{p.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Light & Power Controls + Collapsible Advanced Controls */}
            <div className="panel-card">
              <div className="panel-title">
                <Sun size={16} />
                <span>빨판 버튼 · 조명 밝기</span>
              </div>

              <div className="button-guide-grid">
                <button
                  className={`suction-ui-btn ${btConnected ? 'on' : ''}`}
                  onClick={handleToggleBtPower}
                >
                  <Power size={15} />
                  <span>
                    <strong>본체 빨판 · 전원/BT</strong>
                    <small>{btConnected ? '전원 ON' : '전원 OFF'}</small>
                  </span>
                </button>
                <button
                  className={`suction-ui-btn ${lampLevel > 0 ? 'on' : ''}`}
                  onClick={() => setLampLevel((prev) => (prev + 1) % 4)}
                >
                  <Sun size={15} />
                  <span>
                    <strong>조명 촉수 빨판 · 조명</strong>
                    <small>{currentLamp.label}</small>
                  </span>
                </button>
              </div>

              <div className="lamp-grid">
                {LAMP_LEVELS.map((l) => (
                  <button
                    key={l.level}
                    className={`lamp-btn ${lampLevel === l.level ? 'active' : ''}`}
                    onClick={() => setLampLevel(l.level)}
                  >
                    <strong>{l.label}</strong>
                    <small>{l.desc}</small>
                  </button>
                ))}
              </div>

              {/* Collapsible low-frequency detailed settings */}
              <div className="collapsible-group">
                <button
                  className="collapsible-trigger"
                  onClick={() => setShowAdvancedControls((v) => !v)}
                  aria-expanded={showAdvancedControls}
                >
                  <span>세부 설정 (블루투스 트랙 · 모듈 탈착)</span>
                  <ChevronDown
                    size={15}
                    className={showAdvancedControls ? 'rot-180' : ''}
                  />
                </button>

                {showAdvancedControls && (
                  <div className="collapsible-body">
                    <div className="bt-compact-box">
                      <div className="track-pills">
                        {BLUETOOTH_TRACKS.map((tr) => (
                          <button
                            key={tr.id}
                            className={`track-pill ${btTrackId === tr.id ? 'active' : ''}`}
                            onClick={() => handleSelectTrack(tr.id)}
                          >
                            {tr.emoji} {tr.title}
                          </button>
                        ))}
                      </div>
                      <div className="bt-player-bar">
                        <button className="play-btn" onClick={handleTogglePlay}>
                          {btPlaying ? <Pause size={15} /> : <Play size={15} />}
                          <span>{btPlaying ? '일시정지' : '블루투스 재생'}</span>
                        </button>
                        <div className="vol-control">
                          <Volume2 size={15} />
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.05"
                            value={btVolume}
                            onChange={(e) => handleVolumeChange(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="module-quick-grid">
                      {[
                        { arm: 'left', label: '왼쪽 촉수 모듈' },
                        { arm: 'right', label: '오른쪽 촉수 모듈' },
                        { arm: 'neck', label: '조명 촉수 모듈' },
                      ].map((m) => (
                        <button
                          key={m.arm}
                          className={`module-chip-btn ${rearDetached[m.arm] ? 'detached' : ''}`}
                          onClick={() => handleSetRearDetached(m.arm, !rearDetached[m.arm])}
                        >
                          <span>{m.label}</span>
                          <small>{rearDetached[m.arm] ? '분리됨' : '결합'}</small>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      </section>

      {/* SECTION 03. KEY FEATURES — 핵심 기능 소개 */}
      <section id="features" className="story-section reveal-section">
        <div className="section-inner">
          <div className="section-heading">
            <span className="eyebrow">03 · KEY FEATURES</span>
            <h2>아이의 책상을 바꾸는 4가지 핵심 설계</h2>
            <p>
              실제 Rhino 3D 구조 모델 그대로, 뭉특한 실리콘 촉수부터 둥근 구형 자석 머리와
              무광 맥세이프 자석 바닥판까지 아이가 안전하게 만지고 조립할 수 있도록 설계했습니다.
            </p>
          </div>

          <div className="feature-cards-4">
            {featureCards.map((card) => (
              <article key={card.num} className="f-card">
                <div className="f-card-media">
                  {card.image ? (
                    <img src={card.image} alt={card.alt} />
                  ) : (
                    <div className="f-media-fallback">{card.num}</div>
                  )}
                  <span className="f-num-badge">{card.num}</span>
                </div>
                <div className="f-card-body">
                  <h3>{card.title}</h3>
                  <p>{card.desc}</p>
                  <button className="card-link-btn" onClick={card.onAction}>
                    {card.actionLabel}
                    <ArrowRight size={13} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 04. DAILY LIFESTYLE — 실제 사용 장면 */}
      <section id="lifestyle" className="lifestyle-section reveal-section">
        <div className="section-inner">
          <div className="section-heading">
            <span className="eyebrow">04 · DAILY LIFESTYLE</span>
            <h2>놀이와 스스로 정리 습관이 만나는 일상 장면</h2>
            <p>
              단순한 장난감이 아니라, 매일 쓰는 문구·안경·소품을 아이 스스로 즐겁게 제자리에 두도록 돕습니다.
            </p>
          </div>

          <div className="lifestyle-grid">
            {lifestyleCards.map((scene) => (
              <article
                key={scene.tag}
                className="lifestyle-card"
                onClick={scene.onAction}
              >
                <div className="lifestyle-media">
                  {scene.image ? (
                    <img src={scene.image} alt={scene.title} />
                  ) : (
                    <div className="f-media-fallback">{scene.tag}</div>
                  )}
                </div>
                <div className="lifestyle-body">
                  <span className="mini-tag">{scene.tag}</span>
                  <h3>{scene.title}</h3>
                  <p>{scene.desc}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 05. LIGHT & SOUND — 조명과 음악 */}
      <section id="light-sound" className="bt-section reveal-section">
        <div className="section-inner">
          <div className="bt-banner">
            <div className="bt-visual-col">
              <div
                className={`lamp-showcase-frame level-${lampLevel} ${btPlaying ? 'playing' : ''}`}
              >
                {showcaseRenders.lampDark ? (
                  <img
                    src={showcaseRenders.lampDark}
                    alt="KKO·OCTO 조명 촉수 LED 발광 및 3단계 무드등 3D 렌더링"
                  />
                ) : (
                  <div className="render-placeholder dark">3D 조명 뷰</div>
                )}
                <div className="lamp-live-pill">
                  <Sun size={14} />
                  <span>현재 조명: <strong>{currentLamp.label}</strong> ({currentLamp.desc})</span>
                </div>
              </div>
            </div>

            <div className="bt-content-col">
              <div className="bt-banner-text">
                <span className="eyebrow">05 · LIGHT &amp; SOUND</span>
                <h2>하루 종일 함께하는 3단계 무드등과 블루투스 5.3 사운드</h2>
                <p>
                  조명 촉수에 달린 빨판 버튼으로 빛의 밝기를 3단계로 조절하고, 본체 블루투스 스피커로
                  낮에는 동요를, 밤에는 잔잔한 자장가를 바로 재생해 보세요.
                </p>

                <div className="dark-lamp-controls">
                  {LAMP_LEVELS.map((l) => (
                    <button
                      key={l.level}
                      className={`dark-lamp-btn ${lampLevel === l.level ? 'active' : ''}`}
                      onClick={() => setLampLevel(l.level)}
                    >
                      <strong>{l.label}</strong>
                      <small>{l.desc}</small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="bt-interactive-widget">
                <div className="widget-head-row">
                  <div className="widget-badge">
                    <Bluetooth size={15} />
                    <span>BLUETOOTH 5.3 · {btConnected ? '연결됨' : '대기 중'}</span>
                  </div>
                  <button className="widget-power-chip" onClick={handleToggleBtPower}>
                    <Power size={13} /> {btConnected ? '전원 끄기' : '전원 켜기'}
                  </button>
                </div>

                <h3>사운드 트랙 재생</h3>
                <div className="widget-tracks">
                  {BLUETOOTH_TRACKS.map((tr) => (
                    <button
                      key={tr.id}
                      className={`w-track ${btTrackId === tr.id && btPlaying ? 'active' : ''}`}
                      onClick={() => {
                        setBtConnected(true);
                        setBtTrackId(tr.id);
                        bluetoothAudio.setVolume(btVolume);
                        bluetoothAudio.start(tr.id);
                        setBtPlaying(true);
                      }}
                    >
                      <span>{tr.emoji} {tr.title}</span>
                      <small>{btTrackId === tr.id && btPlaying ? '재생 중' : '재생'}</small>
                    </button>
                  ))}
                </div>

                <div className="widget-footer-bar">
                  <button className="btn-stop-audio" onClick={handleTogglePlay}>
                    {btPlaying ? <Pause size={14} /> : <Play size={14} />}
                    <span>{btPlaying ? '일시정지' : '선택 트랙 재생'}</span>
                  </button>
                  <div className="vol-control dark">
                    <Volume2 size={15} />
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={btVolume}
                      onChange={(e) => handleVolumeChange(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 06. STRUCTURE & SPECIFICATIONS — 제품 구조와 스펙 */}
      <section id="specs" className="specs-section reveal-section">
        <div className="section-inner">
          <div className="section-heading">
            <span className="eyebrow">06 · STRUCTURE &amp; SPECIFICATIONS</span>
            <h2>제품 구조와 상세 스펙 · 3종 투톤 컬러</h2>
            <p>
              5~7세 아이의 손 크기와 책상 환경을 고려한 치수, 안전한 무독성 실리콘 소재와 모듈 구조를 확인하세요.
            </p>
          </div>

          <div className="structure-strip">
            <div className="structure-card">
              <span className="s-badge">PART A</span>
              <h4>조립형 둥근 자석 머리</h4>
              <p>구형 자석 크래들과 매칭 캡으로 부드럽게 탈착·정렬되는 둥근 머리 모듈</p>
            </div>
            <div className="structure-card">
              <span className="s-badge">PART B</span>
              <h4>와이어 내장 나선형 촉수</h4>
              <p>일정 굵기의 뭉특한 마감과 머리·본체 비관통 커브 제어</p>
            </div>
            <div className="structure-card">
              <span className="s-badge">PART C</span>
              <h4>촉수별 3구 흡착패드</h4>
              <p>좌·우·조명 촉수마다 3개씩 배치된 실리콘 흡착컵 &amp; 촉수 조명 버튼</p>
            </div>
            <div className="structure-card">
              <span className="s-badge">PART D</span>
              <h4>무광 맥세이프 자석 바닥판</h4>
              <p>4개의 원형 네오디뮴 자석 배열로 책상·철제 벽면에 스냅 고정</p>
            </div>
          </div>

          <div className="specs-grid">
            <div className="spec-card">
              <div className="spec-card-head">
                <ShieldCheck size={20} className="spec-icon" />
                <h3>제품 상세 사양</h3>
              </div>
              <dl>
                <div>
                  <dt>브랜드 · 제품명</dt>
                  <dd>KKO·OCTO (꼬옥토) 실리콘 문어 다용도 데스크 스탠드</dd>
                </div>
                <div>
                  <dt>타깃 연령</dt>
                  <dd>5~7세 유아 책상 꾸미기 &amp; 다용도 수납</dd>
                </div>
                <div>
                  <dt>제품 크기</dt>
                  <dd>약 220mm(가로) × 150mm(깊이) × 180mm(최대 높이)</dd>
                </div>
                <div>
                  <dt>구조 및 소재</dt>
                  <dd>무독성 실리콘(일정 굵기 뭉특 촉수 + 와이어 심지), 3구 흡착 패드, 둥근 자석 머리 모듈, 독립 탈착 뒤쪽 촉수 3종, 무광 맥세이프 4자석 바닥판</dd>
                </div>
                <div>
                  <dt>조작 버튼</dt>
                  <dd>본체 전면 빨판 버튼(전원·블루투스) / 조명 촉수 빨판 버튼(3단계 조명)</dd>
                </div>
                <div>
                  <dt>사운드 · 조명</dt>
                  <dd>블루투스 5.3 무선 스피커 · 유연 각도 조절 링 LED 무드등(3단계)</dd>
                </div>
              </dl>
            </div>

            <div className="palette-summary-card">
              <h3>투톤 그라데이션 3종 컬러</h3>
              <p>하단 다리에서 상단 촉수로 자연스럽게 이어지는 3가지 컬러 라인업을 클릭해 바로 적용해 보세요.</p>
              <div className="palette-rows">
                {Object.values(COLOR_THEMES).map((c) => (
                  <button
                    key={c.id}
                    className={`palette-row ${themeId === c.id ? 'active' : ''}`}
                    onClick={() => {
                      setThemeId(c.id);
                      scrollToSection('experience');
                    }}
                  >
                    <span className="p-swatches">
                      {c.swatch.map((hex, i) => (
                        <i key={i} style={{ background: hex }} />
                      ))}
                    </span>
                    <span className="p-info">
                      <strong>{c.krName} ({c.name})</strong>
                      <small>{c.tagline}</small>
                    </span>
                  </button>
                ))}
              </div>

              <div className="spec-detail-thumbs">
                {showcaseRenders.featHead && (
                  <div className="detail-thumb" onClick={() => handleJumpToExperience(0, 'head_assembly', { headAssembled: false })}>
                    <img src={showcaseRenders.featHead} alt="둥근 머리 자석 구조 상세" />
                    <span>둥근 머리 자석 구조</span>
                  </div>
                )}
                {showcaseRenders.featMagnet && (
                  <div className="detail-thumb" onClick={() => handleJumpToExperience(0, 'under_magnet', { magnetDetached: true })}>
                    <img src={showcaseRenders.featMagnet} alt="무광 자석 바닥판 상세" />
                    <span>무광 맥세이프 바닥판</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 07. FINAL CTA — 마무리 */}
      <section id="final-cta" className="final-cta-section reveal-section">
        <div className="final-cta-card">
          <span className="eyebrow">07 · CREATE YOUR OWN OCTO</span>
          <h2>나만의 꼬옥토를 완성해 보세요.</h2>
          <p>
            원하는 컬러를 고르고, 촉수를 자유롭게 구부려 소품을 붙인 뒤 자석 바닥판으로 책상과 벽면을 꾸며보세요.
          </p>
          <button
            className="btn-primary final-cta-btn"
            onClick={() => scrollToSection('experience')}
          >
            <Move3d size={17} />
            3D 체험 영역으로 이동
          </button>
        </div>
      </section>

      <footer className="site-footer">
        <div className="section-inner footer-inner">
          <div>
            <strong>KKO·OCTO (꼬옥토) — Ocean-inspired Kids Lifestyle</strong>
            <p>Rhino 3D 모델 기반 인터랙티브 제품 쇼케이스 · GitHub Pages &amp; Vercel 배포 대응</p>
          </div>
          <span className="footer-note">5–7세 아이들의 즐거운 책상 정리 습관을 응원합니다.</span>
        </div>
      </footer>

      {draggingTrayItem && (
        <div
          className="tray-drag-ghost"
          style={{ left: draggingTrayItem.x, top: draggingTrayItem.y }}
        >
          <span>{draggingTrayItem.item.emoji}</span>
          <span>{draggingTrayItem.item.label}</span>
        </div>
      )}
    </div>
  );
}
