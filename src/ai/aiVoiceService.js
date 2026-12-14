import { AI_DIALOGUE_PRESETS } from './aiDialogueData.js';

/**
 * Clean abstraction layer separating pre-scripted demo dialogue
 * from any future live LLM / Voice API integration.
 *
 * Currently configured in text-caption mode (no voice audio output);
 * future `LiveOctoAIProvider` can implement the same `{ askPreset, stop }`
 * interface to plug in real AI APIs & Korean voice synthesis without changing UI code.
 */
class DemoTextDialogueProvider {
  constructor(presets = AI_DIALOGUE_PRESETS) {
    this.mode = 'demo-text';
    this.presets = presets;
    this.thinkTimer = null;
    this.displayTimer = null;
    this.cancelled = false;
  }

  stop() {
    this.cancelled = true;
    if (this.thinkTimer) {
      clearTimeout(this.thinkTimer);
      this.thinkTimer = null;
    }
    if (this.displayTimer) {
      clearTimeout(this.displayTimer);
      this.displayTimer = null;
    }
  }

  askPreset(presetId, callbacks = {}) {
    this.stop();
    this.cancelled = false;
    const item = this.presets.find((p) => p.id === presetId) || this.presets[0];
    if (!item) return null;

    callbacks.onThinking?.(item);

    this.thinkTimer = window.setTimeout(() => {
      if (this.cancelled) return;
      callbacks.onAnswerReady?.(item);
      callbacks.onSpeakingStart?.({ source: 'text-caption' });

      this.displayTimer = window.setTimeout(() => {
        if (this.cancelled) return;
        callbacks.onSpeakingEnd?.({ source: 'text-caption' });
      }, item.durationMs || 4000);
    }, 600);

    return item;
  }

  replayPreset(presetId, callbacks = {}) {
    return this.askPreset(presetId, callbacks);
  }
}

export const octoVoiceService = new DemoTextDialogueProvider(AI_DIALOGUE_PRESETS);
