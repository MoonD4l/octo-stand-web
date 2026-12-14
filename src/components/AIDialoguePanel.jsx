import { MessageCircle, RotateCcw, Sparkles } from 'lucide-react';
import { AI_DIALOGUE_PRESETS } from '../ai/aiDialogueData.js';

/**
 * Top subtitle / caption bar displayed above the 3D viewport so the child's
 * selected question and KKO·OCTO's reply connect directly to the 3D head.
 */
export function AICaptionBanner({
  aiState,
  activeDialogue,
  onReplay,
}) {
  const statusBadge =
    aiState === 'thinking'
      ? '꼬옥토가 생각 중...'
      : aiState === 'speaking'
      ? '꼬옥토가 대답하는 중'
      : activeDialogue
      ? '답변 완료 · 다음 질문을 골라보세요'
      : '머리 모듈 AI 대화 대기 중';

  return (
    <div className={`ai-caption-banner state-${aiState}`} aria-live="polite">
      <div className="ai-caption-meta">
        <span className="ai-status-pill">
          <span className={`ai-dot ${aiState}`} />
          <MessageCircle size={12} />
          <span>{statusBadge}</span>
        </span>
        <span className="ai-head-link-hint">
          머리 모듈 AI 대화 시연 · 텍스트 자막 모드
        </span>
      </div>

      {activeDialogue ? (
        <div className="ai-caption-body">
          <div className="ai-caption-q">
            <span className="q-tag">아이 질문</span>
            <strong>“{activeDialogue.question}”</strong>
          </div>
          {aiState === 'thinking' ? (
            <div className="ai-caption-a thinking">
              <span className="a-tag">꼬옥토</span>
              <span>음... 잠깐만 생각해 볼게! 🐙💭</span>
            </div>
          ) : (
            <div className="ai-caption-a">
              <span className="a-tag">꼬옥토</span>
              <p>{activeDialogue.answer}</p>
              <button
                type="button"
                className="ai-replay-mini"
                onClick={onReplay}
                title="답변 다시 보기"
              >
                <RotateCcw size={13} />
                <span>다시 보기</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="ai-caption-empty">
          <Sparkles size={14} />
          <span>
            오른쪽 <strong>AI 질문 버튼</strong>을 누르면 꼬옥토의 머리가 반응하며 상단 자막으로 대답해 줘요.
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Interactive AI Question Panel for selecting child questions,
 * viewing status, and replaying KKO·OCTO's text dialogue response.
 */
export default function AIDialoguePanel({
  aiState,
  activeDialogue,
  onSelectQuestion,
  onReplay,
  onStop,
}) {
  return (
    <div className="panel-card ai-panel-card">
      <div className="ai-panel-header">
        <div className="panel-title">
          <MessageCircle size={16} />
          <span>꼬옥토 AI 대화 체험</span>
        </div>
        <span className={`ai-state-chip ${aiState}`}>
          {aiState === 'thinking'
            ? '생각 중'
            : aiState === 'speaking'
            ? '답변 표시 중'
            : activeDialogue
            ? '대화 가능'
            : '준비됨'}
        </span>
      </div>

      <p className="ai-panel-desc">
        머리 모듈의 AI 대화 기능을 체험해 보세요. 질문을 누르면 3D 머리가 반응하고 상단 자막에 꼬옥토의 답변이 표시됩니다.
      </p>

      <div className="ai-question-list">
        {AI_DIALOGUE_PRESETS.map((item) => {
          const isActive = activeDialogue?.id === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`ai-q-btn ${isActive ? 'active' : ''}`}
              onClick={() => onSelectQuestion(item.id)}
            >
              <span className="ai-q-text">“{item.question}”</span>
              <span className="ai-q-action">
                {isActive && aiState === 'speaking' ? '💬 답변 중' : '질문하기'}
              </span>
            </button>
          );
        })}
      </div>

      {activeDialogue && (
        <div className="ai-playback-bar">
          <button
            type="button"
            className="ai-ctrl-btn primary"
            onClick={onReplay}
            disabled={aiState === 'thinking'}
          >
            <RotateCcw size={14} />
            <span>답변 다시 보기</span>
          </button>
          {aiState === 'speaking' && (
            <button type="button" className="ai-ctrl-btn" onClick={onStop}>
              초기화
            </button>
          )}
        </div>
      )}
    </div>
  );
}
