import { useEffect, useState } from 'react';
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
  CheckCircle2,
  ArrowDown,
  Trash2,
  Move3d,
  BookOpen,
  MessageCircle,
  Lightbulb,
} from 'lucide-react';
import OctoViewport from './components/OctoViewport.jsx';
import AIDialoguePanel, { AICaptionBanner } from './components/AIDialoguePanel.jsx';
import DemoShowcaseSection from './components/DemoShowcaseSection.jsx';
import { EXAMPLE_ITEMS } from './three/attachedItems.js';
import {
  COLOR_THEMES,
  DEFAULT_POSE,
  BOOK_CRADLE_POSE,
  POSE_PRESETS,
  LAMP_LEVELS,
  BLUETOOTH_TRACKS,
} from './data/presets.js';
import { bluetoothAudio } from './audio/bluetoothAudio.js';
import { AI_DIALOGUE_PRESETS } from './ai/aiDialogueData.js';
import { octoVoiceService } from './ai/aiVoiceService.js';

export default function App() {
  const [themeId, setThemeId] = useState('lavender');
  const [pose, setPose] = useState(() => JSON.parse(JSON.stringify(DEFAULT_POSE)));
  const [activePresetId, setActivePresetId] = useState('default');
  const [activeProp, setActiveProp] = useState(null);
  const [lampLevel, setLampLevel] = useState(2);
  const [autoRotate, setAutoRotate] = useState(false);
  const [gumballEnabled, setGumballEnabled] = useState(true);
  const [selection, setSelection] = useState({ kind: 'arm', arm: 'right', t: 0.90 });

  // Attached items stuck directly onto suction pads
  const [attachedItems, setAttachedItems] = useState([
    { uid: 'init-crayon', type: 'crayon', side: 'right', padIndex: 2, rot: [0, 0, 0], offset: [0, 0, 0], variant: 0 },
  ]);
  const [armedItemType, setArmedItemType] = useState('crayon');

  // New interactive 3D props: Hair Tie snap + Picture Book cradle
  const [hairTieState, setHairTieState] = useState({ mode: 'desk', side: 'right', t: 0.70 });
  const [bookState, setBookState] = useState({ mode: 'desk' });
  const [bookSupported, setBookSupported] = useState(false);

  // AI Dialogue state (text caption mode, separated from provider in octoVoiceService)
  const [aiState, setAiState] = useState('idle'); // 'idle' | 'thinking' | 'speaking'
  const [activeDialogue, setActiveDialogue] = useState(null);

  const [headAssembled, setHeadAssembled] = useState(true);
  const [rearTentaclesDetached, setRearTentaclesDetached] = useState(false);
  const [magnetDetached, setMagnetDetached] = useState(false);
  const [baseOffset, setBaseOffset] = useState({ x: 0, z: 0 });
  const [cameraCommand, setCameraCommand] = useState(null);

  // Bluetooth speaker state
  const [btConnected, setBtConnected] = useState(true);
  const [btPlaying, setBtPlaying] = useState(false);
  const [btTrackId, setBtTrackId] = useState('lullaby');
  const [btVolume, setBtVolume] = useState(0.55);

  const theme = COLOR_THEMES[themeId];

  useEffect(() => {
    return () => {
      bluetoothAudio.stop();
      octoVoiceService.stop();
    };
  }, []);

  const handleSelectPreset = (preset) => {
    setActivePresetId(preset.id);
    setActiveProp(preset.prop === 'book' ? null : preset.prop);
    setPose(JSON.parse(JSON.stringify(preset.pose)));
    setMagnetDetached(false);

    if (preset.id === 'book_stand') {
      setBookState({ mode: 'placed' });
      setCameraCommand({ view: 'book_view', ts: Date.now() });
    } else if (bookState.mode === 'placed') {
      setBookState({ mode: 'desk' });
    }

    if (preset.id === 'wall_magnet') {
      setBaseOffset({ x: 0, z: 0 });
      setMagnetDetached(false);
      setCameraCommand({ view: 'front', ts: Date.now() });
    }
  };

  const handleCustomPoseChange = (nextPose) => {
    setActivePresetId('custom');
    setPose(nextPose);
  };

  // Click an item chip -> attach onto suction pad & select it!
  const handleQuickAddItem = (itemSpec) => {
    setArmedItemType(itemSpec.id);
    setActiveProp(null);
    const preferredSide = itemSpec.defaultPad.side;
    const usedPads = new Set(
      attachedItems.filter((it) => it.side === preferredSide).map((it) => it.padIndex)
    );
    const padPriority = [itemSpec.defaultPad.padIndex, 2, 3, 1, 4, 0];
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
    setSelection({ kind: 'item', uid });
  };

  const handleAttachToPad = (side, padIndex) => {
    const type = armedItemType || 'crayon';
    const existing = attachedItems.find((it) => it.side === side && it.padIndex === padIndex);
    if (existing) {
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
    setAttachedItems((prev) => [...prev, nextItem]);
    setSelection({ kind: 'item', uid });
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
    const armPose =
      targetArm === 'left'
        ? { bendX: 112, bendZ: -38, curl: -118, twist: -20 }
        : { bendX: 118, bendZ: 15, curl: -140, twist: 140 };
    handleCustomPoseChange({
      ...pose,
      [targetArm]: armPose,
    });
  };

  const handleBookQuickToggle = () => {
    if (bookState.mode === 'placed') {
      setBookState({ mode: 'desk' });
      setPose(JSON.parse(JSON.stringify(DEFAULT_POSE)));
      setActivePresetId('default');
    } else {
      setActiveProp(null);
      setBookState({ mode: 'placed' });
      setPose(JSON.parse(JSON.stringify(BOOK_CRADLE_POSE)));
      setActivePresetId('book_stand');
      setCameraCommand({ view: 'book_view', ts: Date.now() });
    }
  };

  const handleSupportPlacedBook = () => {
    setBookState({ mode: 'placed' });
    handleCustomPoseChange({
      ...pose,
      left: { ...BOOK_CRADLE_POSE.left },
      right: { ...BOOK_CRADLE_POSE.right },
      wallMount: false,
    });
  };

  const handleHairTieQuickToggle = () => {
    if (hairTieState.mode === 'snapped') {
      setHairTieState({ mode: 'desk', side: 'right', t: 0.70 });
    } else {
      setHairTieState({ mode: 'snapped', side: 'right', t: 0.72 });
      setCameraCommand({ view: 'closeup_tentacle', ts: Date.now() });
    }
  };

  // AI Dialogue handlers (text-caption display + 3D head reaction)
  const handleAskAIQuestion = (presetId) => {
    setSelection({ kind: 'head' });
    setHeadAssembled(true);

    const item = AI_DIALOGUE_PRESETS.find((p) => p.id === presetId);
    if (item) setActiveDialogue(item);

    octoVoiceService.askPreset(presetId, {
      onThinking: () => {
        setAiState('thinking');
      },
      onAnswerReady: (resolvedItem) => {
        setActiveDialogue(resolvedItem);
      },
      onSpeakingStart: () => {
        setAiState('speaking');
      },
      onSpeakingEnd: () => {
        setAiState('idle');
      },
    });
  };

  const handleReplayAI = () => {
    if (!activeDialogue) return;
    handleAskAIQuestion(activeDialogue.id);
  };

  const handleStopAI = () => {
    octoVoiceService.stop();
    setAiState('idle');
  };

  const handleTogglePlay = () => {
    if (!btConnected) setBtConnected(true);
    if (btPlaying) {
      bluetoothAudio.stop();
      setBtPlaying(false);
    } else {
      octoVoiceService.stop();
      setAiState('idle');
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
    setRearTentaclesDetached(false);
    setMagnetDetached(false);
    setBaseOffset({ x: 0, z: 0 });
    setHairTieState({ mode: 'desk', side: 'right', t: 0.70 });
    setBookState({ mode: 'desk' });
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
      ? 'AI 음성 문어 머리'
      : selection?.kind === 'body'
      ? '자석 바닥 · 본체'
      : selection?.kind === 'item'
      ? `흡착패드 소품 (${EXAMPLE_ITEMS.find((e) => e.id === attachedItems.find((a) => a.uid === selection.uid)?.type)?.label || '소품'})`
      : '선택 없음';

  return (
    <div
      className="app-shell"
      style={{
        '--accent': theme.accent,
        '--bg-top': theme.bgTop,
        '--bg-bottom': theme.bgBottom,
      }}
    >
      {/* Top Header */}
      <header className="top-nav">
        <div className="nav-inner">
          <div className="brand-lockup">
            <span className="brand-logo">KKO·OCTO</span>
            <span className="brand-kr">꼬옥토</span>
            <span className="brand-sub">5–7세 키즈 AI 실리콘 데스크 스탠드</span>
          </div>
          <nav className="nav-links">
            <a href="#studio">3D 체험관</a>
            <a href="#features">핵심 기능</a>
            <a href="#demo">AI·책 거치 시연</a>
            <a href="#bluetooth">사운드·조명</a>
            <a href="#specs">구조·스펙</a>
          </nav>
          <button
            type="button"
            className="nav-cta"
            onClick={() => {
              document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
              handleAskAIQuestion('what_did_you_do');
            }}
          >
            <MessageCircle size={15} />
            꼬옥토와 대화하기
          </button>
        </div>
      </header>

      {/* Hero + Interactive 3D Studio */}
      <section id="studio" className="studio-section">
        <div className="studio-header">
          <div className="hero-badge-row">
            <span className="pill-badge">KKO·OCTO · AI Interactive Desk Companion</span>
            <span className="pill-badge pill-soft">5~7세 아이의 책상 위 다용도 스탠드</span>
          </div>
          <h1>
            구부리고, 붙이고, <span className="accent-text">대화하며 책 읽는</span> 문어 스탠드
          </h1>
          <p className="studio-lead">
            부드러운 라벤더 촉수로 <strong>그림책을 세워 받치고</strong>, <strong>머리끈을 팔찌처럼 걸며</strong>,
            머리 모듈의 <strong>AI 대화 시연</strong>까지 직접 체험해 보세요.
          </p>

          <div className="hero-pillars">
            <span className="pillar-chip">
              <Sparkles size={13} className="pillar-ico lavender" />
              <span>Flexible Tentacles · 자유 꺾기 &amp; 책 거치</span>
            </span>
            <span className="pillar-chip">
              <Magnet size={13} className="pillar-ico pink" />
              <span>Magnetic Attachment · 철제 책상 자석 스냅</span>
            </span>
            <span className="pillar-chip">
              <MessageCircle size={13} className="pillar-ico sky" />
              <span>AI Voice Interaction · 머리 모듈 AI 대화 시연</span>
            </span>
          </div>

          <div className="hero-cta-row">
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                const p = POSE_PRESETS.find((x) => x.id === 'book_stand');
                if (p) handleSelectPreset(p);
              }}
            >
              <BookOpen size={15} />
              <span>그림책 거치 바로 체험</span>
            </button>
            <a href="#features" className="btn-ghost hero-link-btn">
              <span>5대 핵심 기능 살펴보기</span>
              <ArrowDown size={15} />
            </a>
          </div>
        </div>

        <div className="studio-grid">
          {/* Left Column: Top AI Subtitle Banner + Main 3D Viewport */}
          <div className="viewport-column">
            <AICaptionBanner
              aiState={aiState}
              activeDialogue={activeDialogue}
              onReplay={handleReplayAI}
            />

            <div className="viewport-card">
              <OctoViewport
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
                rearTentaclesDetached={rearTentaclesDetached}
                magnetDetached={magnetDetached}
                onSetMagnetDetached={setMagnetDetached}
                baseOffset={baseOffset}
                onBaseOffsetChange={setBaseOffset}
                onPressPowerButton={handleToggleBtPower}
                onPressLightButton={() => setLampLevel((prev) => (prev + 1) % 4)}
                aiState={aiState}
                hairTieState={hairTieState}
                onHairTieStateChange={setHairTieState}
                bookState={bookState}
                onBookStateChange={setBookState}
                onBookSupportChange={setBookSupported}
              />

              {/* Top-left info */}
              <div className="vp-top-left">
                <div className="vp-chip">
                  <span className="dot" style={{ background: theme.body }} />
                  {theme.krName}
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
                  type="button"
                  className={`vp-icon-btn ${gumballEnabled ? 'active' : ''}`}
                  onClick={() => setGumballEnabled((v) => !v)}
                >
                  <Move3d size={14} />
                  <span>검볼 {gumballEnabled ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  className={`vp-icon-btn ${autoRotate ? 'active' : ''}`}
                  onClick={() => setAutoRotate((v) => !v)}
                >
                  <RotateCw size={14} className={autoRotate ? 'spin-slow' : ''} />
                  <span>360°</span>
                </button>
              </div>

              {/* Placed Book Guided Feedback Banner */}
              {bookState.mode === 'placed' && (
                <div className={`book-guide-pill ${bookSupported ? 'supported' : ''}`}>
                  <BookOpen size={14} />
                  <span>
                    {bookSupported
                      ? '양쪽 보라색 촉수가 그림책을 단단히 받치고 있어요!'
                      : '양쪽 보라색 촉수를 안쪽으로 드래그하거나 버튼을 눌러 책을 받쳐주세요'}
                  </span>
                  {!bookSupported && (
                    <button type="button" onClick={handleSupportPlacedBook}>
                      촉수로 받치기
                    </button>
                  )}
                </div>
              )}

              {/* Left floating tray: Interactive Props + Suction Pad Items */}
              <div className="vp-item-tray">
                <div className="tray-title">신규 3D 체험</div>
                <button
                  type="button"
                  className={`tray-item-btn highlight ${bookState.mode === 'placed' ? 'armed' : ''}`}
                  onClick={handleBookQuickToggle}
                  title="펼쳐진 그림책을 3D에서 드래그해 촉수 사이에 세우거나 버튼으로 바로 체험"
                >
                  <span className="tray-emoji">📖</span>
                  <span className="tray-label">
                    {bookState.mode === 'placed' ? '책 내려놓기' : '그림책 거치'}
                  </span>
                </button>
                <button
                  type="button"
                  className={`tray-item-btn highlight ${hairTieState.mode === 'snapped' ? 'armed' : ''}`}
                  onClick={handleHairTieQuickToggle}
                  title="머리끈을 3D에서 드래그해 촉수에 팔찌처럼 걸거나 버튼으로 바로 걸기"
                >
                  <span className="tray-emoji">🎀</span>
                  <span className="tray-label">
                    {hairTieState.mode === 'snapped' ? '머리끈 풀기' : '머리끈 걸기'}
                  </span>
                </button>

                <div className="tray-divider" />
                <div className="tray-title">흡착패드 소품</div>
                {EXAMPLE_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`tray-item-btn ${armedItemType === item.id ? 'armed' : ''}`}
                    onClick={() => handleQuickAddItem(item)}
                    title={`클릭 시 흡착패드에 ${item.label} 즉시 부착`}
                  >
                    <span className="tray-emoji">{item.emoji}</span>
                    <span className="tray-label">{item.label}</span>
                  </button>
                ))}
                {attachedItems.length > 0 && (
                  <button
                    type="button"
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
                <div className="vp-interact-hint">
                  💡 <strong>본체</strong> 드래그(전체 이동·자석 스냅) · <strong>머리</strong> 좌우 드래그(회전) · <strong>그림책 / 머리끈</strong> 직접 드래그 · <strong>촉수</strong> 직접 드래그
                </div>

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
                          type="button"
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
                      <button type="button" className="ctx-act-btn primary" onClick={handleWrapSelectedArm}>
                        🌀 촉수로 감싸기
                      </button>
                    )}
                    {selection?.kind === 'item' && (
                      <button type="button" className="ctx-act-btn danger" onClick={handleRemoveSelectedItem}>
                        <Trash2 size={12} /> 이 소품 떼기
                      </button>
                    )}
                    <button
                      type="button"
                      className={`ctx-act-btn ${!headAssembled ? 'on' : ''}`}
                      onClick={() => {
                        setHeadAssembled((v) => !v);
                        setSelection({ kind: 'head' });
                      }}
                    >
                      <Layers size={12} /> {headAssembled ? '머리 분리' : '머리 조립'}
                    </button>
                    <button
                      type="button"
                      className={`ctx-act-btn ${rearTentaclesDetached ? 'on' : ''}`}
                      onClick={() => {
                        setRearTentaclesDetached((v) => !v);
                      }}
                    >
                      <Layers size={12} /> {rearTentaclesDetached ? '촉수 결합' : '촉수 분리'}
                    </button>
                    <button
                      type="button"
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
                    type="button"
                    className="cam-pill"
                    onClick={() => setCameraCommand({ view: 'front', ts: Date.now() })}
                  >
                    <Compass size={12} /> 정면
                  </button>
                  <button
                    type="button"
                    className="cam-pill"
                    onClick={() => setCameraCommand({ view: 'book_view', ts: Date.now() })}
                  >
                    <BookOpen size={12} /> 책 거치 뷰
                  </button>
                  <button
                    type="button"
                    className="cam-pill"
                    onClick={() => setCameraCommand({ view: 'closeup_tentacle', ts: Date.now() })}
                  >
                    <Eye size={12} /> 촉수·흡착 확대
                  </button>
                  <button
                    type="button"
                    className="cam-pill"
                    onClick={() => setCameraCommand({ view: 'back_module', ts: Date.now() })}
                  >
                    <Layers size={12} /> 후면 촉수·자석
                  </button>
                  <button
                    type="button"
                    className="cam-pill"
                    onClick={() => setCameraCommand({ view: 'under_magnet', ts: Date.now() })}
                  >
                    <Magnet size={12} /> 블랙 자석 플레이트
                  </button>
                  <button type="button" className="cam-pill" onClick={handleResetAll}>
                    <RotateCcw size={12} /> 초기화
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Inspector Panel */}
          <aside className="control-panel">
            {/* 1. AI Voice Dialogue Panel */}
            <AIDialoguePanel
              aiState={aiState}
              activeDialogue={activeDialogue}
              onSelectQuestion={handleAskAIQuestion}
              onReplay={handleReplayAI}
              onStop={handleStopAI}
            />

            {/* 2. Quick Pose Presets */}
            <div className="panel-card">
              <div className="panel-title">
                <Sparkles size={16} />
                <span>원클릭 활용 · 포즈 프리셋</span>
              </div>
              <div className="preset-list">
                {POSE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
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

            {/* 3. Color Lineup */}
            <div className="panel-card">
              <div className="panel-title">
                <Palette size={16} />
                <span>제품 컬러 (기본: 라벤더 드림)</span>
              </div>
              <div className="color-swatches">
                {Object.values(COLOR_THEMES).map((c) => (
                  <button
                    key={c.id}
                    type="button"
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

            {/* 4. Lamp Tentacle Dual Buttons + Lighting & Bluetooth */}
            <div className="panel-card">
              <div className="panel-title">
                <Lightbulb size={16} />
                <span>조명 촉수 듀얼 버튼 · 조명 · BT</span>
              </div>

              <div className="button-guide-grid">
                <button
                  type="button"
                  className={`suction-ui-btn ${lampLevel > 0 ? 'on' : ''}`}
                  onClick={() => setLampLevel((prev) => (prev + 1) % 4)}
                >
                  <Sun size={15} />
                  <span>
                    <strong>상단 · 조명 버튼</strong>
                    <small>{LAMP_LEVELS[lampLevel].label}</small>
                  </span>
                </button>
                <button
                  type="button"
                  className={`suction-ui-btn ${btConnected ? 'on' : ''}`}
                  onClick={handleToggleBtPower}
                >
                  <Power size={15} />
                  <span>
                    <strong>하단 · BT 전원 버튼</strong>
                    <small>{btConnected ? '전원 ON' : '전원 OFF'}</small>
                  </span>
                </button>
              </div>

              <div className="lamp-grid">
                {LAMP_LEVELS.map((l) => (
                  <button
                    key={l.level}
                    type="button"
                    className={`lamp-btn ${lampLevel === l.level ? 'active' : ''}`}
                    onClick={() => setLampLevel(l.level)}
                  >
                    <strong>{l.label}</strong>
                    <small>{l.desc}</small>
                  </button>
                ))}
              </div>

              <div className="bt-compact-box">
                <div className="track-pills">
                  {BLUETOOTH_TRACKS.map((tr) => (
                    <button
                      key={tr.id}
                      type="button"
                      className={`track-pill ${btTrackId === tr.id ? 'active' : ''}`}
                      onClick={() => handleSelectTrack(tr.id)}
                    >
                      {tr.emoji} {tr.title}
                    </button>
                  ))}
                </div>
                <div className="bt-player-bar">
                  <button type="button" className="play-btn" onClick={handleTogglePlay}>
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
                      aria-label="블루투스 볼륨"
                      value={btVolume}
                      onChange={(e) => handleVolumeChange(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <div className="scroll-cue">
          <a href="#features">
            <span>꼬옥토 5대 핵심 기능 살펴보기</span>
            <ArrowDown size={15} />
          </a>
        </div>
      </section>

      {/* Section 1: 5 Core Product Features */}
      <section id="features" className="story-section">
        <div className="section-inner">
          <div className="section-heading">
            <span className="eyebrow">01 · FIVE CORE FEATURES</span>
            <h2>아이의 책상 위를 바꾸는 꼬옥토 5대 핵심 기능</h2>
            <p>
              부드러운 실리콘 촉수와 안정적인 자석 구조, 그리고 아이와 소통하는 AI 대화 기능까지 책상 생활에 꼭 맞게 설계했습니다.
            </p>
          </div>

          <div className="feature-cards-5">
            <article className="f-card">
              <div className="f-card-top">
                <span className="f-icon-wrap lavender">
                  <Sparkles size={16} />
                </span>
                <div className="f-badge">01 · FLEXIBLE TENTACLES</div>
              </div>
              <h3>자유롭게 구부리는 실리콘 촉수</h3>
              <p>
                일정한 굵기의 뭉특한 촉수 안에 와이어 심지가 있어 색연필을 감거나 원하는 각도로 부드럽게 구부릴 수 있습니다. 후면 3개 촉수는 자석 없는 레고 방식 결합으로 마감했습니다.
              </p>
            </article>

            <article className="f-card">
              <div className="f-card-top">
                <span className="f-icon-wrap pink">
                  <Magnet size={16} />
                </span>
                <div className="f-badge">02 · MAGNETIC ATTACHMENT</div>
              </div>
              <h3>검은색 원형 자석 플레이트</h3>
              <p>
                본체 바닥의 검은색 원형 메인 자석 플레이트로 화이트 철제 책상 어디든 드래그 후 자석 스냅으로 흔들림 없이 탈부착 이동할 수 있습니다.
              </p>
            </article>

            <article className="f-card">
              <div className="f-card-top">
                <span className="f-icon-wrap sky">
                  <MessageCircle size={16} />
                </span>
                <div className="f-badge">03 · AI VOICE INTERACTION</div>
              </div>
              <h3>머리 모듈 AI 대화 연동</h3>
              <p>
                좌우로 부드럽게 회전하는 문어 머리에 AI 대화 기능을 탑재했습니다. 아이가 질문을 고르면 상단 자막과 머리 반응으로 동화와 퀴즈를 들려줍니다.
              </p>
            </article>

            <article className="f-card">
              <div className="f-card-top">
                <span className="f-icon-wrap lavender">
                  <BookOpen size={16} />
                </span>
                <div className="f-badge">04 · MULTI-PURPOSE STAND</div>
              </div>
              <h3>그림책 거치 · 머리끈 팔찌 수납</h3>
              <p>
                양쪽 보라색 거치 촉수를 안쪽으로 구부려 펼쳐진 그림책을 아이 방향으로 세워 고정하고, 촉수 곡면을 따라 머리끈을 팔찌처럼 걸어둘 수 있습니다.
              </p>
            </article>

            <article className="f-card">
              <div className="f-card-top">
                <span className="f-icon-wrap pink">
                  <Sun size={16} />
                </span>
                <div className="f-badge">05 · AMBIENT LIGHTING</div>
              </div>
              <h3>조명 촉수 &amp; 듀얼 빨판 버튼</h3>
              <p>
                조명 촉수 전면에 상단 조명 버튼과 바로 아래 확대된 BT 전원 버튼을 구분해 배치했습니다. 3단계 링 무드등으로 독서등과 수면등을 손쉽게 전환합니다.
              </p>
            </article>
          </div>

          <div className="usage-showcase">
            <div className="usage-copy">
              <span className="eyebrow">NEW INTERACTION HIGHLIGHTS</span>
              <h3>손끝으로 만지고, 세우고, 이야기하는 3가지 새로운 경험</h3>
              <ul className="check-list">
                <li>
                  <CheckCircle2 size={18} />
                  <span>
                    <strong>양쪽 보라색 촉수로 그림책 세워 거치:</strong> 책을 올린 뒤 양쪽 촉수를 직접 안쪽으로 구부리면 책의 좌우를 안정적으로 받쳐 아이 눈높이로 유지합니다.
                  </span>
                </li>
                <li>
                  <CheckCircle2 size={18} />
                  <span>
                    <strong>머리끈 스냅 &amp; 팔찌 걸기:</strong> 머리끈을 촉수 근처로 드래그하면 스냅 영역이 표시되고, 촉수 곡면을 감싸 팔찌처럼 걸립니다.
                  </span>
                </li>
                <li>
                  <CheckCircle2 size={18} />
                  <span>
                    <strong>머리 회전 &amp; AI 대화 연동:</strong> 문어 머리를 좌우로 살짝 돌려 교감하고, 상단 자막 대화로 즐겁게 소통합니다.
                  </span>
                </li>
              </ul>
              <div className="usage-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    const p = POSE_PRESETS.find((x) => x.id === 'book_stand');
                    if (p) handleSelectPreset(p);
                    document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  3D 그림책 거치 체험
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    const p = POSE_PRESETS.find((x) => x.id === 'wall_magnet');
                    if (p) handleSelectPreset(p);
                    document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  철제 책상 자석 부착 보기
                </button>
              </div>
            </div>

            <div className="usage-visual-grid">
              <div className="mini-card">
                <span className="mini-tag">INTERACTION 01</span>
                <h4>머리 좌우 회전 교감</h4>
                <p>머리를 좌우로 드래그하면 제한 각도 내에서 자연스럽게 회전 후 부드럽게 복귀합니다.</p>
              </div>
              <div className="mini-card">
                <span className="mini-tag">INTERACTION 02</span>
                <h4>머리끈 팔찌 스냅</h4>
                <p>촉수에 가까이 대면 자석처럼 스냅되어 곡면에 맞춰 걸리고, 다시 당기면 분리됩니다.</p>
              </div>
              <div className="mini-card">
                <span className="mini-tag">INTERACTION 03</span>
                <h4>그림책 촉수 거치</h4>
                <p>앞다리 위에 책을 올리고 양쪽 보라색 촉수를 구부려 좌우를 단단히 지지합니다.</p>
              </div>
              <div className="mini-card">
                <span className="mini-tag">INTERACTION 04</span>
                <h4>조명·BT 듀얼 버튼</h4>
                <p>조명 버튼 바로 아래 BT 전원 버튼을 키우고 색상·아이콘으로 기능을 명확히 구분했습니다.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: AI Use-Case Demo Video Slot + Real Desk Usage Image */}
      <DemoShowcaseSection
        onLaunchBookDemo={() => {
          const p = POSE_PRESETS.find((x) => x.id === 'book_stand');
          if (p) handleSelectPreset(p);
          document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
        }}
        onLaunchAIDemo={() => {
          document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
          handleAskAIQuestion('tell_story');
        }}
      />

      {/* Section 3: Bluetooth Speaker & 3-Stage Mood Lamp */}
      <section id="bluetooth" className="bt-section">
        <div className="section-inner">
          <div className="bt-banner">
            <div className="bt-banner-text">
              <span className="eyebrow">03 · BLUETOOTH 5.3 + 3-STEP MOOD LAMP</span>
              <h2>불빛과 사운드, AI 대화가 어우러진 하루 종일 책상 파트너</h2>
              <p>
                조명 촉수 앞면에 나란히 배치된 상단 조명 버튼과 하단 BT 전원 버튼을 눌러 밝기와 사운드를 직관적으로 제어하세요.
                낮에는 그림책 거치와 AI 퀴즈로, 밤에는 1단계 링 조명과 자장가로 아이의 하루 루틴을 돕습니다.
              </p>
              <div className="routine-grid">
                <div className="routine-box">
                  <strong>☀️ 낮 · 그림책 독서 &amp; AI 대화</strong>
                  <p>보라색 촉수로 책을 세우고 조명 촉수를 앞으로 꺾어 밝은 책상등과 함께 독서 시간</p>
                </div>
                <div className="routine-box">
                  <strong>🌙 밤 · 잠자리 10분 루틴</strong>
                  <p>1단계 은은한 수면 무드등 + 잔잔한 오르골 자장가로 포근한 수면 준비</p>
                </div>
              </div>
            </div>

            <div className="bt-interactive-widget">
              <div className="widget-badge">
                <Bluetooth size={16} />
                <span>KKO·OCTO SOUND DEMO</span>
              </div>
              <h3>블루투스 사운드 미리듣기</h3>
              <p className="widget-sub">트랙을 누르면 웹 오디오로 바로 재생됩니다</p>
              <div className="widget-tracks">
                {BLUETOOTH_TRACKS.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    className={`w-track ${btTrackId === tr.id && btPlaying ? 'active' : ''}`}
                    onClick={() => {
                      octoVoiceService.stop();
                      setAiState('idle');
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
              {btPlaying && (
                <button
                  type="button"
                  className="btn-stop-audio"
                  onClick={() => {
                    bluetoothAudio.stop();
                    setBtPlaying(false);
                  }}
                >
                  <Pause size={14} /> 음악 멈추기
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Updated Product Structure & Specs */}
      <section id="specs" className="specs-section">
        <div className="section-inner">
          <div className="section-heading">
            <span className="eyebrow">04 · STRUCTURE &amp; SPECIFICATIONS</span>
            <h2>업데이트된 제품 구조 및 상세 스펙</h2>
            <p>기존 라벤더 드림의 부드러운 실리콘 질감과 비율을 유지하면서 안전성과 조작 편의성을 높였습니다.</p>
          </div>

          <div className="structure-cards-4">
            <div className="struct-card">
              <span className="struct-tag">PART A · AI HEAD</span>
              <h4>AI 대화 · 회전 머리</h4>
              <p>구 형태로 파인 본체 소켓과 매끄럽게 맞물리는 머리 하단 접합부를 유지하며 좌우 회전 교감을 지원합니다.</p>
            </div>
            <div className="struct-card">
              <span className="struct-tag">PART B · REAR TENTACLES</span>
              <h4>후면 3촉수 레고 방식 결합</h4>
              <p>뒤쪽 3개 촉수 결합부의 자석을 제거하고 원통형 레고 결합 핀·소켓 구조로 외형 일체감과 안전성을 높였습니다.</p>
            </div>
            <div className="struct-card">
              <span className="struct-tag">PART C · DUAL BUTTONS</span>
              <h4>조명 촉수 듀얼 빨판 버튼</h4>
              <p>BT 전원 버튼을 조명 버튼 바로 아래로 이동하고 크기를 확대해 두 기능을 색상·아이콘으로 명확히 구분합니다.</p>
            </div>
            <div className="struct-card">
              <span className="struct-tag">PART D · MAIN MAGNET</span>
              <h4>검은색 원형 자석 플레이트</h4>
              <p>제품 바닥의 검은색 원형 메인 자석 플레이트를 유지해 철제 책상 위에 스냅으로 견고하게 부착됩니다.</p>
            </div>
          </div>

          <div className="specs-grid">
            <div className="spec-card">
              <ShieldCheck size={20} className="spec-icon" />
              <dl>
                <div>
                  <dt>브랜드 · 제품명</dt>
                  <dd>KKO·OCTO (꼬옥토) AI 실리콘 문어 다용도 스탠드</dd>
                </div>
                <div>
                  <dt>타깃 연령</dt>
                  <dd>5~7세 유아 책상 꾸미기 · 그림책 거치 · AI 말벗</dd>
                </div>
                <div>
                  <dt>제품 크기</dt>
                  <dd>약 220mm(가로) × 150mm(깊이) × 180mm(최대 높이)</dd>
                </div>
                <div>
                  <dt>소재 · 마감</dt>
                  <dd>무독성 실리콘(일정 굵기 촉수 + 와이어 심지), 흡착 패드, 레고 방식 비자석 후면 3촉수 결합, 검은색 원형 메인 자석 플레이트</dd>
                </div>
                <div>
                  <dt>조작 버튼</dt>
                  <dd>조명 촉수 전면 수직 듀얼 버튼 (상단: 3단계 조명 / 하단: 확대형 BT 전원)</dd>
                </div>
                <div>
                  <dt>AI · 사운드</dt>
                  <dd>머리 모듈 AI 대화(사전 제작 텍스트 시연 · 음성/AI API 확장 구조) · 블루투스 5.3 · 3단계 링 LED</dd>
                </div>
              </dl>
            </div>

            <div className="palette-summary-card">
              <h3>라벤더 드림 기본 · 3종 투톤 컬러</h3>
              <p>라벤더 본체·거치 촉수, 핑크 전면 촉수, 하늘색 끝부분, 블랙 자석 플레이트의 조화를 유지합니다.</p>
              <div className="palette-rows">
                {Object.values(COLOR_THEMES).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`palette-row ${themeId === c.id ? 'active' : ''}`}
                    onClick={() => {
                      setThemeId(c.id);
                      document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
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
            </div>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <div className="section-inner footer-inner">
          <div>
            <strong>KKO·OCTO (꼬옥토) — Ocean-inspired Kids AI Desk Companion</strong>
            <p>Rhino 3D 모델 기반 인터랙티브 제품 쇼케이스 · 책 거치 · 머리끈 스냅 · AI 대화 시연</p>
          </div>
          <span className="footer-note">5–7세 아이들의 즐거운 책상 정리와 독서 습관을 응원합니다.</span>
        </div>
      </footer>
    </div>
  );
}
