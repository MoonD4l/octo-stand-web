/**
 * Pre-scripted demo dialogue dataset for KKO·OCTO AI Interaction (Text Caption Mode).
 * Kept strictly separate from future live AI API / voice transport logic (see aiVoiceService.js).
 */
export const AI_DIALOGUE_PRESETS = [
  {
    id: 'what_did_you_do',
    question: '꼬옥토야, 오늘 뭐 했어?',
    answer:
      '안녕! 나는 오늘 책상 위에서 친구를 기다리면서 바닷속 노래를 흥얼거리고 있었어! 우리 이제 같이 책도 읽고 놀이할까?',
    emotion: 'happy',
    durationMs: 4200,
  },
  {
    id: 'tell_story',
    question: '동화 들려줘!',
    answer:
      '좋아! 아주 먼 바닷속에 호기심 많은 작은 문어가 살고 있었어! 작은 문어는 보라색 촉수로 예쁜 조개껍질을 소중하게 안아주었대.',
    emotion: 'story',
    durationMs: 4600,
  },
  {
    id: 'eight_legs',
    question: '왜 문어는 다리가 여덟 개야?',
    answer:
      '문어는 팔이 여덟 개야! 여러 팔로 물건도 잡고, 바닷속도 탐험할 수 있지!',
    emotion: 'curious',
    durationMs: 3800,
  },
  {
    id: 'feeling_sad',
    question: '나 오늘 속상했어.',
    answer:
      '그랬구나. 무슨 일이 있었어? 꼬옥토가 네 이야기를 들어줄게!',
    emotion: 'comfort',
    durationMs: 3600,
  },
  {
    id: 'play_quiz',
    question: '우리 같이 퀴즈 하자!',
    answer:
      '신난다! 꼬옥토 퀴즈 타임! 바닷속에 살고, 다리가 여덟 개인 귀여운 친구는 누구일까요? 정답은 바로 꼬옥토!',
    emotion: 'quiz',
    durationMs: 4400,
  },
];
