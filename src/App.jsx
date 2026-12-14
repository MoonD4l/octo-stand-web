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
  Music,
  Eye,
  Compass,
  Layers,
  Power,
  CheckCircle2,
  ArrowDown,
  Trash2,
  Move3d,
} from 'lucide-react';
import OctoViewport from './components/OctoViewport.jsx';
import { EXAMPLE_ITEMS } from './three/attachedItems.js';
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

  // Attached items stuck directly onto suction pads
  const [attachedItems, setAttachedItems] = useState([
    { uid: 'init-crayon', type: 'crayon', side: 'right', padIndex: 2, rot: [0, 0, 0], offset: [0, 0, 0], variant: 0 },
  ]);
  const [armedItemType, setArmedItemType] = useState('crayon');

  const [headAssembled, setHeadAssembled] = useState(true);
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
    };
  }, []);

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

  const handleCustomPoseChange = (nextPose) => {
    setActivePresetId('custom');
    setPose(nextPose);
  };

  // Click an item chip -> attach onto suction pad & select it!
  const handleQuickAddItem = (itemSpec) => {
    setArmedItemType(itemSpec.id);
    setActiveProp(null);
    // Find an unoccupied pad on the preferred side, or replace/stack nicely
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

  // Clicking directly on a suction pad in 3D attaches the armed item right there!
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
            <span className="brand-sub">5–7세 키즈 실리콘 데스크 스탠드</span>
          </div>
          <nav className="nav-links">
            <a href="#studio">3D 검볼 체험관</a>
            <a href="#features">핵심 구조</a>
            <a href="#bluetooth">사운드·조명</a>
            <a href="#specs">스펙</a>
          </nav>
          <button
            className="nav-cta"
            onClick={() => {
              handleSelectPreset(POSE_PRESETS[1]);
              document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
            }}
          >
            <Sparkles size={15} />
            나선형 꼬기 체험
          </button>
        </div>
      </header>

      {/* Hero + Interactive 3D Gumball Studio */}
      <section id="studio" className="studio-section">
        <div className="studio-header">
          <div className="hero-badge-row">
            <span className="pill-badge">KKO·OCTO (꼬옥토)</span>
            <span className="pill-badge pill-soft">5~7세 책상 꾸미기 · 컵 대신 꼬아서 보관</span>
          </div>
          <h1>
            클릭하고 <span className="accent-text">검볼</span>로 꺾고, <span className="accent-text">흡착패드</span>에 붙이는 문어 스탠드
          </h1>
          <p className="studio-lead">
            촉수·머리·자석 바닥을 클릭하면 <strong>라이노 스타일 3D 검볼</strong>이 나타납니다.
            오른쪽 소품을 누르거나 촉수 흡착패드를 직접 클릭해 물건을 붙이고, 파란 호를 돌려 나선형으로 감아보세요.
          </p>
        </div>

        <div className="studio-grid">
          {/* Main 3D Viewport */}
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
              magnetDetached={magnetDetached}
              onSetMagnetDetached={setMagnetDetached}
              baseOffset={baseOffset}
              onBaseOffsetChange={setBaseOffset}
              onPressPowerButton={handleToggleBtPower}
              onPressLightButton={() => setLampLevel((prev) => (prev + 1) % 4)}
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

            {/* Left floating tray: Snap Example Items onto Suction Pads */}
            <div className="vp-item-tray">
              <div className="tray-title">흡착패드에 소품 붙이기</div>
              {EXAMPLE_ITEMS.map((item) => (
                <button
                  key={item.id}
                  className={`tray-item-btn ${armedItemType === item.id ? 'armed' : ''}`}
                  onClick={() => handleQuickAddItem(item)}
                  title={`클릭 시 흡착패드에 ${item.label} 즉시 부착 (또는 원하는 흡착패드를 3D에서 직접 클릭)`}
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

            {/* Bottom contextual bar (No hunting across tabs!) */}
            <div className="vp-bottom-bar">
              {/* Quick Contextual Actions for selected Gumball target */}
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
                <button className="cam-pill" onClick={handleResetAll}>
                  <RotateCcw size={12} /> 초기화
                </button>
              </div>
            </div>
          </div>

          {/* Slim Unified Right Inspector (No tab hunting!) */}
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

            {/* 3. Direct Suction-Pad Buttons + Lamp + Bluetooth */}
            <div className="panel-card">
              <div className="panel-title">
                <Bluetooth size={16} />
                <span>전면 빨판 버튼 · 조명 · 음악</span>
              </div>

              <div className="button-guide-grid">
                <button
                  className={`suction-ui-btn ${btConnected ? 'on' : ''}`}
                  onClick={handleToggleBtPower}
                >
                  <Power size={15} />
                  <span>
                    <strong>왼쪽 빨판 · 전원/BT</strong>
                    <small>{btConnected ? '전원 ON' : '전원 OFF'}</small>
                  </span>
                </button>
                <button
                  className={`suction-ui-btn ${lampLevel > 0 ? 'on' : ''}`}
                  onClick={() => setLampLevel((prev) => (prev + 1) % 4)}
                >
                  <Sun size={15} />
                  <span>
                    <strong>오른쪽 빨판 · 조명</strong>
                    <small>{LAMP_LEVELS[lampLevel].label}</small>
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
            </div>
          </aside>
        </div>

        <div className="scroll-cue">
          <a href="#features">
            <span>한눈에 보는 꼬옥토 핵심 포인트</span>
            <ArrowDown size={15} />
          </a>
        </div>
      </section>

      {/* Section 1: Concise 4-Point Product Overview */}
      <section id="features" className="story-section">
        <div className="section-inner">
          <div className="section-heading">
            <span className="eyebrow">01 · KKO·OCTO AT A GLANCE</span>
            <h2>한눈에 보는 꼬옥토(KKO·OCTO) 핵심 포인트</h2>
            <p>
              5~7세 아이가 책상 위에서 직접 만지고, 구부리고, 붙이며 스스로 정리하는 즐거움을 느끼도록 설계했습니다.
            </p>
          </div>

          <div className="feature-cards-4">
            <article className="f-card">
              <div className="f-icon">🐙</div>
              <h3>일정 굵기 · 나선형 촉수</h3>
              <p>
                실리콘 심지(와이어 코어)가 들어가 중간부터 끝까지 일정한 굵기로 뭉특하며, 나선형으로 돌돌 감아 물건을 보관할 수 있습니다.
              </p>
            </article>

            <article className="f-card">
              <div className="f-icon">🔘</div>
              <h3>빨판형 전원 · 조명 버튼</h3>
              <p>
                문어 몸통 앞쪽의 귀여운 빨판 모양 버튼 2개로 전원/블루투스와 3단계 조명을 아이도 직관적으로 켜고 끌 수 있습니다.
              </p>
            </article>

            <article className="f-card">
              <div className="f-icon">🧩</div>
              <h3>조립형 머리 · 투톤 바디</h3>
              <p>
                하단 다리 컬러에서 상단 촉수 컬러로 자연스럽게 이어지는 그라데이션 몸통과, 스냅·자석 방식으로 분리·조립되는 머리 구조입니다.
              </p>
            </article>

            <article className="f-card">
              <div className="f-icon">🧲</div>
              <h3>탈부착·이동 자석 바닥판</h3>
              <p>
                자석 바닥판 위에서 손쉽게 탈부착하고 책상·자석 보드·벽면 등 원하는 위치로 옮겨 흔들림 없이 고정합니다.
              </p>
            </article>
          </div>

          <div className="usage-showcase">
            <div className="usage-copy">
              <span className="eyebrow">5–7세 책상 꾸미기 + 다용도 정리</span>
              <h3>왜 ‘컵’ 대신 ‘흡착패드 + 꼬아서 보관’할까요?</h3>
              <ul className="check-list">
                <li>
                  <CheckCircle2 size={18} />
                  <span>
                    <strong>흡착패드로 착! 붙고 촉수로 감싸고:</strong> 촉수 안쪽 5개의 흡착 패드가 색연필·안경·안전가위를 미끄럼 없이 잡아주고, 유연한 촉수가 나선형으로 한 번 더 감싸줍니다.
                  </span>
                </li>
                <li>
                  <CheckCircle2 size={18} />
                  <span>
                    <strong>유연한 조명 촉수 각도 조절:</strong> 뒤쪽 조명 촉수도 원하는 방향으로 부드럽게 꺾어 그림 그릴 때는 아래로, 잘 때는 은은하게 비출 수 있습니다.
                  </span>
                </li>
                <li>
                  <CheckCircle2 size={18} />
                  <span>
                    <strong>자석 바닥판 탈부착 이동:</strong> 책상 매트, 철제 파티션, 냉장고 등 원하는 곳으로 손쉽게 떼어 옮겨 붙일 수 있습니다.
                  </span>
                </li>
              </ul>
              <div className="usage-actions">
                <button
                  className="btn-primary"
                  onClick={() => {
                    handleSelectPreset(POSE_PRESETS[1]);
                    document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  나선형 색연필 감기 보기
                </button>
                <button
                  className="btn-ghost"
                  onClick={() => {
                    handleSelectPreset(POSE_PRESETS[4]);
                    document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  자석 벽 부착 보기
                </button>
              </div>
            </div>

            <div className="usage-visual-grid">
              <div className="mini-card">
                <span className="mini-tag">POINT 01</span>
                <h4>색연필·문구 꼬아 보관</h4>
                <p>컵 바닥 먼지 걱정 없이, 촉수에 감싸 한눈에 보이게 정리합니다.</p>
              </div>
              <div className="mini-card">
                <span className="mini-tag">POINT 02</span>
                <h4>안경·머리끈 거치</h4>
                <p>자기 전 안경이나 머리끈을 걸어두어 아침마다 찾는 수고를 줄입니다.</p>
              </div>
              <div className="mini-card">
                <span className="mini-tag">POINT 03</span>
                <h4>자석 탈부착 공간 활용</h4>
                <p>책상 매트, 철제 선반, 벽면 보드로 자유롭게 옮겨 붙일 수 있습니다.</p>
              </div>
              <div className="mini-card">
                <span className="mini-tag">POINT 04</span>
                <h4>뾰족함 없는 안전 마감</h4>
                <p>끝이 뭉특한 무독성 실리콘 촉수로 5~7세 아이가 안심하고 만집니다.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Bluetooth Speaker & 3-Stage Mood Lamp */}
      <section id="bluetooth" className="bt-section">
        <div className="section-inner">
          <div className="bt-banner">
            <div className="bt-banner-text">
              <span className="eyebrow">02 · BLUETOOTH 5.3 + 3-STEP MOOD LAMP</span>
              <h2>불빛과 음악이 하나로, 하루 종일 함께하는 책상 파트너</h2>
              <p>
                몸통 앞쪽 빨판 버튼을 눌러 조명 밝기와 블루투스 스피커를 간편하게 조작하세요.
                낮에는 동요와 오디오북으로, 밤에는 1단계 링 조명과 자장가로 아이의 하루 루틴을 돕습니다.
              </p>
              <div className="routine-grid">
                <div className="routine-box">
                  <strong>☀️ 낮 · 그림 &amp; 정리 시간</strong>
                  <p>조명 촉수를 아래로 꺾고 3단계 밝기 + 경쾌한 동요로 즐거운 책상 놀이</p>
                </div>
                <div className="routine-box">
                  <strong>🌙 밤 · 잠자리 10분 루틴</strong>
                  <p>1단계 은은한 무드등 + 잔잔한 바다 자장가 사운드로 포근한 수면 유도</p>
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
              {btPlaying && (
                <button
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

      {/* Section 3: Specs & Safety */}
      <section id="specs" className="specs-section">
        <div className="section-inner">
          <div className="section-heading">
            <span className="eyebrow">03 · SPECIFICATIONS</span>
            <h2>제품 요약 스펙 및 컬러 라인업</h2>
          </div>

          <div className="specs-grid">
            <div className="spec-card">
              <ShieldCheck size={20} className="spec-icon" />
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
                  <dd>무독성 실리콘(일정 굵기 뭉특 촉수 + 와이어 심지), 흡착 패드, 조립식 머리 모듈, 탈부착 자석 바닥판</dd>
                </div>
                <div>
                  <dt>조작 버튼</dt>
                  <dd>본체 전면 빨판형 듀얼 버튼 (전원·블루투스 / 3단계 조명)</dd>
                </div>
                <div>
                  <dt>사운드 · 조명</dt>
                  <dd>블루투스 5.3 무선 스피커 · 유연 각도 조절 링 LED 무드등(3단계)</dd>
                </div>
              </dl>
            </div>

            <div className="palette-summary-card">
              <h3>투톤 그라데이션 3종 컬러</h3>
              <p>하단 다리에서 상단 촉수로 자연스럽게 이어지는 3가지 감성 컬러입니다.</p>
              <div className="palette-rows">
                {Object.values(COLOR_THEMES).map((c) => (
                  <button
                    key={c.id}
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
            <strong>KKO·OCTO (꼬옥토) — Ocean-inspired Kids Lifestyle</strong>
            <p>Rhino 3D 모델 기반 인터랙티브 제품 쇼케이스 · GitHub Pages 공유 대응</p>
          </div>
          <span className="footer-note">5–7세 아이들의 즐거운 책상 정리 습관을 응원합니다.</span>
        </div>
      </footer>
    </div>
  );
}
