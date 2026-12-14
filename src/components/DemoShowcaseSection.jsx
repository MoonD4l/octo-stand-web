import { useEffect, useState } from 'react';
import { Play, Pause, Film, BookOpen, MessageCircle, Sparkles, Magnet } from 'lucide-react';

const DEMO_SCENES = [
  {
    step: '01',
    title: '아이가 꼬옥토에게 말을 건넨다',
    desc: '화이트 철제 책상에 앉은 아이가 라벤더 드림 꼬옥토를 바라보며 하루 인사를 건넵니다.',
    badge: 'AI 음성 시작',
  },
  {
    step: '02',
    title: '그림책을 가져와 양쪽 촉수를 직접 구부린다',
    desc: '펼쳐진 어린이용 그림책을 올려놓고 양쪽 보라색 촉수를 안쪽으로 부드럽게 당겨 맞춥니다.',
    badge: '촉수 조작',
  },
  {
    step: '03',
    title: '촉수가 책을 세워서 지지한다',
    desc: '앞쪽 다리와 양쪽 보라색 촉수가 그림책의 무게중심을 받쳐 아이 방향으로 세워 줍니다.',
    badge: '책 거치 완성',
  },
  {
    step: '04',
    title: '아이가 꼬옥토에게 질문한다',
    desc: '“꼬옥토야, 동화 들려줘!” 책을 보며 궁금한 점을 바로 물어봅니다.',
    badge: '질문 입력',
  },
  {
    step: '05',
    title: '꼬옥토가 상단 자막으로 친근하게 대답한다',
    desc: '머리 모듈이 부드럽게 반응하며 아이에게 다정한 이야기와 퀴즈를 화면 자막으로 들려줍니다.',
    badge: 'AI 답변 표시',
  },
  {
    step: '06',
    title: '아이가 웃으며 책을 읽는다',
    desc: '촉수에 세워진 그림책과 은은한 조명, 대화가 어우러진 즐거운 책상 시간을 보냅니다.',
    badge: '즐거운 독서',
  },
];

export default function DemoShowcaseSection({
  onLaunchBookDemo,
  onLaunchAIDemo,
}) {
  const [videoAvailable, setVideoAvailable] = useState(true);
  const [storyboardPlaying, setStoryboardPlaying] = useState(false);
  const [sceneIndex, setSceneIndex] = useState(0);

  useEffect(() => {
    if (!storyboardPlaying) return;
    const timer = window.setInterval(() => {
      setSceneIndex((prev) => {
        if (prev >= DEMO_SCENES.length - 1) {
          setStoryboardPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 2400);
    return () => clearInterval(timer);
  }, [storyboardPlaying]);

  const activeScene = DEMO_SCENES[sceneIndex];

  return (
    <section id="demo" className="demo-section">
      <div className="section-inner">
        <div className="section-heading">
          <span className="eyebrow">02 · REAL DESK SCENARIO &amp; AI DEMO</span>
          <h2>책상 위에서 만나는 꼬옥토 AI 독서 · 대화 시연</h2>
          <p>
            화이트 철제 책상과 타공판에 검은색 원형 자석 플레이트로 단단히 부착하고, 양쪽 보라색 촉수로 그림책을 세워 아이와 함께 대화하는 실제 사용 시나리오입니다.
          </p>
        </div>

        <div className="demo-grid">
          {/* Left: Video Slot + User-Controlled 6-Scene Storyboard */}
          <div className="demo-video-card">
            <div className="demo-card-head">
              <span className="demo-pill">
                <Film size={14} />
                <span>AI 사용 시연 영상 영역</span>
              </span>
              <span className="demo-mode-note">사용자 직접 재생 · 자동재생 없음</span>
            </div>

            <div className="video-stage">
              {/* Prepared <video> slot: activates seamlessly when public/media/kko-octo-demo.mp4 is provided */}
              <video
                className={`demo-real-video ${videoAvailable ? 'ready' : 'hidden-slot'}`}
                src="./media/kko-octo-demo.mp4"
                poster="./images/desk-usage-demo.jpg"
                controls
                playsInline
                preload="metadata"
                onLoadedMetadata={() => setVideoAvailable(true)}
                onError={() => setVideoAvailable(false)}
              />

              {!videoAvailable && (
                <div className="video-placeholder-stage">
                  <div className="storyboard-screen">
                    <span className="scene-step-badge">
                      SCENE {activeScene.step} · {activeScene.badge}
                    </span>
                    <h3>{activeScene.title}</h3>
                    <p>{activeScene.desc}</p>

                    <div className="storyboard-controls">
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => {
                          if (!storyboardPlaying && sceneIndex === DEMO_SCENES.length - 1) {
                            setSceneIndex(0);
                          }
                          setStoryboardPlaying((v) => !v);
                        }}
                      >
                        {storyboardPlaying ? <Pause size={15} /> : <Play size={15} />}
                        <span>{storyboardPlaying ? '시연 일시정지' : '6단계 시연 프리뷰 재생'}</span>
                      </button>
                      <span className="video-slot-hint">
                        영상 파일 준비 시 <code>public/media/kko-octo-demo.mp4</code> 경로에 바로 연결됩니다.
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="scene-timeline">
              {DEMO_SCENES.map((sc, idx) => (
                <button
                  key={sc.step}
                  type="button"
                  className={`scene-chip ${sceneIndex === idx ? 'active' : ''}`}
                  onClick={() => {
                    setStoryboardPlaying(false);
                    setSceneIndex(idx);
                  }}
                >
                  <small>{sc.step}</small>
                  <span>{sc.badge}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Right: Desk Usage Illustration + Structural Highlights */}
          <div className="demo-image-card">
            <div className="demo-image-frame">
              <img
                src="./images/desk-usage-demo.jpg"
                alt="화이트 철제 책상과 타공판에 검은색 자석 플레이트로 부착된 꼬옥토가 양쪽 보라색 촉수로 그림책을 세우고 아이와 대화하는 사용 예시"
                loading="lazy"
              />
            </div>

            <div className="demo-image-caption">
              <h3>화이트 철제 책상 · 타공판 실제 사용 예시</h3>
              <ul className="demo-callout-list">
                <li>
                  <Magnet size={15} />
                  <span>
                    <strong>검은색 원형 메인 자석 플레이트:</strong> 화이트 철제 책상 및 후면 타공판 면에 흔들림 없이 부착
                  </span>
                </li>
                <li>
                  <BookOpen size={15} />
                  <span>
                    <strong>양쪽 보라색 촉수 책 거치:</strong> 펼쳐진 그림책의 좌우를 감싸 세워 아이를 향해 고정
                  </span>
                </li>
                <li>
                  <MessageCircle size={15} />
                  <span>
                    <strong>머리 모듈 AI 대화:</strong> 책을 읽으며 궁금한 내용을 꼬옥토에게 바로 질문
                  </span>
                </li>
              </ul>
              <div className="demo-quick-links">
                <button type="button" className="btn-primary" onClick={onLaunchBookDemo}>
                  <BookOpen size={14} /> 3D에서 책 거치해 보기
                </button>
                <button type="button" className="btn-ghost" onClick={onLaunchAIDemo}>
                  <Sparkles size={14} /> AI 대화 바로 체험
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
