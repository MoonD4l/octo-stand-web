export const COLOR_THEMES = {
  lavender: {
    id: 'lavender',
    name: 'Lavender Dream',
    krName: '라벤더 드림',
    tagline: '라벤더 본체·거치 촉수 ↔ 핑크 전면 촉수 · 하늘색 끝부분 · 블랙 자석 플레이트',
    body: '#bca7eb',
    legs: '#f29ab4',
    tips: '#9fc5eb',
    suction: '#ebe0fc',
    lampHousing: '#bca7eb',
    lampGlow: '#ffe8cc',
    eye: '#2d2640',
    magnetRim: '#262632',
    magnetCore: '#171720',
    bgTop: '#f7f4ff',
    bgBottom: '#fff7f4',
    accent: '#8b68e8',
    swatch: ['#bca7eb', '#f29ab4', '#9fc5eb'],
  },
  mint: {
    id: 'mint',
    name: 'Ocean Mint',
    krName: '오션 민트',
    tagline: '파스텔 민트 본체 ↔ 아쿠아 민트 전면 촉수 · 스카이블루 끝부분',
    body: '#95d6c9',
    legs: '#bcebe0',
    tips: '#97c4e8',
    suction: '#eaf8f4',
    lampHousing: '#95d6c9',
    lampGlow: '#fff0d6',
    eye: '#243438',
    magnetRim: '#262932',
    magnetCore: '#171920',
    bgTop: '#edf9f6',
    bgBottom: '#f4f9ff',
    accent: '#2fa896',
    swatch: ['#95d6c9', '#bcebe0', '#97c4e8'],
  },
  coral: {
    id: 'coral',
    name: 'Coral Breeze',
    krName: '코랄 브리즈',
    tagline: '피치 크림 본체 ↔ 웜 코랄 전면 촉수 · 스카이블루 끝부분',
    body: '#ffc5b3',
    legs: '#ff9689',
    tips: '#a0c8e8',
    suction: '#fff0eb',
    lampHousing: '#ffc5b3',
    lampGlow: '#ffebd0',
    eye: '#3b2826',
    magnetRim: '#29252c',
    magnetCore: '#19161c',
    bgTop: '#fff3ee',
    bgBottom: '#fff9f2',
    accent: '#f07864',
    swatch: ['#ffc5b3', '#ff9689', '#a0c8e8'],
  },
};

export const DEFAULT_POSE = {
  left: { bendX: 0, bendZ: 0, curl: 0, twist: 0 },
  right: { bendX: 0, bendZ: 0, curl: 0, twist: 0 },
  neck: { bendX: 0, bendZ: 0, curl: 0, twist: 0 },
  wallMount: false,
};

export const BOOK_CRADLE_POSE = {
  left: { bendX: 78, bendZ: 13, curl: 30, twist: 0 },
  right: { bendX: 78, bendZ: -13, curl: 30, twist: 0 },
  neck: { bendX: 8, bendZ: 0, curl: 10, twist: 0 },
  wallMount: false,
};

export const POSE_PRESETS = [
  {
    id: 'default',
    label: '기본 실루엣',
    badge: '원형 비율',
    desc: '라벤더 거치 촉수, 핑크 전면 촉수, 하늘색 끝부분의 기본 형태',
    prop: null,
    pose: {
      left: { bendX: 0, bendZ: 0, curl: 0, twist: 0 },
      right: { bendX: 0, bendZ: 0, curl: 0, twist: 0 },
      neck: { bendX: 0, bendZ: 0, curl: 0, twist: 0 },
      wallMount: false,
    },
  },
  {
    id: 'book_stand',
    label: '그림책 세워 거치',
    badge: 'NEW · 책 거치',
    desc: '양쪽 보라색 촉수를 안쪽으로 구부려 펼쳐진 그림책을 단단히 받칩니다',
    prop: 'book',
    pose: JSON.parse(JSON.stringify(BOOK_CRADLE_POSE)),
  },
  {
    id: 'wrap_pencils',
    label: '나선형 색연필 감기',
    badge: '컵 대신 꼬기',
    desc: '양쪽 촉수를 나선형으로 크게 감아 색연필을 단단히 쥡니다',
    prop: 'crayons',
    pose: {
      left: { bendX: 112, bendZ: -38, curl: -118, twist: -20 },
      right: { bendX: 118, bendZ: 15, curl: -140, twist: 140 },
      neck: { bendX: 8, bendZ: 0, curl: 10, twist: 0 },
      wallMount: false,
    },
  },
  {
    id: 'wall_magnet',
    label: '철제 책상·자석 부착',
    badge: '자석 스냅',
    desc: '제품 전체를 철제 책상 위에서 드래그해 검은색 원형 자석 플레이트에 스냅 결합해 보세요',
    prop: 'steel_desk',
    pose: {
      left: { bendX: 28, bendZ: 8, curl: 36, twist: 0 },
      right: { bendX: 28, bendZ: -8, curl: 36, twist: 0 },
      neck: { bendX: 14, bendZ: 0, curl: 14, twist: 0 },
      wallMount: false,
    },
  },
];

export const LAMP_LEVELS = [
  { level: 0, label: '꺼짐', desc: '조명 OFF', intensity: 0, emissive: 0.05 },
  { level: 1, label: '1단계', desc: '수면 무드등', intensity: 0.75, emissive: 0.65 },
  { level: 2, label: '2단계', desc: '따뜻한 조명', intensity: 1.5, emissive: 1.2 },
  { level: 3, label: '3단계', desc: '밝은 책상등', intensity: 2.5, emissive: 1.9 },
];

export const BLUETOOTH_TRACKS = [
  {
    id: 'lullaby',
    title: '별빛 바다 자장가',
    subtitle: '잠자리 10분 루틴 · 오르골',
    bpm: 76,
    emoji: '🌙',
  },
  {
    id: 'playtime',
    title: '꼬옥토 마림바 동요',
    subtitle: '스스로 정리 시간 · 경쾌한 멜로디',
    bpm: 112,
    emoji: '🐙',
  },
  {
    id: 'ocean',
    title: '작은 파도 화이트노이즈',
    subtitle: '그림 그리기 · 집중 사운드',
    bpm: 64,
    emoji: '🌊',
  },
];
