<script setup lang="ts">
import { computed } from 'vue'
import { Play, Pause, RotateCcw, X, ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useExplore } from '@/stores/explore'
import { usePreviewCaption } from '@/composables/usePreviewCaption'
import { useScreens } from '@/composables/useScreens'
import { useUi } from '@/stores/ui'

/**
 * Controls of the route preview (stores/explore): start, pause and resume, restart, close; with
 * reduced motion, previous and next stage instead of playing. The caption says which stage and
 * what happens in it, and the note that keeps it apart from real trains is always in view.
 */
const { t } = useI18n()
const explore = useExplore()
const caption = usePreviewCaption()
const ui = useUi()
const screens = useScreens()

/** On the phone the planner's screen folds away, so the preview runs on the map (or plan). */
function start() {
  explore.startPreview()
  if (ui.compact && screens.screen.value) void screens.close()
}

const on = computed(() => explore.previewStatus !== 'off')
const playing = computed(() => explore.previewStatus === 'playing')
const done = computed(() => explore.preview?.phase === 'done')
const atStart = computed(() => {
  const p = explore.preview
  return !p || (p.stage === 0 && p.phase !== 'done')
})
</script>

<template>
  <div class="preview" :class="{ 'is-on': on }" data-testid="preview-controls">
    <button
      v-if="!on"
      type="button"
      class="button button--quiet preview__start"
      data-testid="preview-start"
      @click="start"
    >
      <Play aria-hidden="true" />{{ t('preview.play') }}
    </button>

    <template v-else>
      <div class="preview__head">
        <p class="preview__step tabular" data-testid="preview-step">
          {{ caption?.step }}
        </p>
        <div class="preview__buttons">
          <template v-if="explore.previewStepped">
            <button
              type="button"
              class="preview__icon"
              :aria-label="t('preview.previous')"
              :disabled="atStart"
              data-testid="preview-previous"
              @click="explore.stepPreview(-1)"
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <button
              type="button"
              class="preview__icon"
              :aria-label="t('preview.next')"
              :disabled="done"
              data-testid="preview-next"
              @click="explore.stepPreview(1)"
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </template>
          <template v-else>
            <button
              v-if="playing"
              type="button"
              class="preview__icon"
              :aria-label="t('preview.pause')"
              data-testid="preview-pause"
              @click="explore.pausePreview()"
            >
              <Pause aria-hidden="true" />
            </button>
            <button
              v-else
              type="button"
              class="preview__icon"
              :aria-label="done ? t('preview.restart') : t('preview.resume')"
              data-testid="preview-resume"
              @click="explore.resumePreview()"
            >
              <RotateCcw v-if="done" aria-hidden="true" />
              <Play v-else aria-hidden="true" />
            </button>
            <button
              v-if="!done"
              type="button"
              class="preview__icon"
              :aria-label="t('preview.restart')"
              data-testid="preview-restart"
              @click="explore.startPreview()"
            >
              <RotateCcw aria-hidden="true" />
            </button>
          </template>
          <button
            type="button"
            class="preview__icon"
            :aria-label="t('preview.stop')"
            data-testid="preview-stop"
            @click="explore.stopPreview()"
          >
            <X aria-hidden="true" />
          </button>
        </div>
      </div>
      <p class="preview__text" aria-live="polite" data-testid="preview-text">{{ caption?.text }}</p>
      <p class="preview__note">
        {{ t('preview.note') }}
        <template v-if="explore.previewStepped"> {{ t('preview.stepped') }}</template>
      </p>
    </template>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.preview__start {
  width: 100%;

  svg {
    width: 1rem;
    height: 1rem;
  }
}

// Running: a quiet card. It enters with a short fade (200 ms ease-out), nothing else moves.
.preview.is-on {
  display: grid;
  gap: var(--space-1);
  padding: var(--space-2) var(--space-3) var(--space-3);
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
  box-shadow: inset 0 0 0 var(--rule) var(--rule-color);
  transition: opacity 200ms var(--ease-out);

  @starting-style {
    opacity: 0;
  }
}

.preview__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.preview__step {
  margin: 0;
  color: var(--ink-2);
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.preview__buttons {
  display: flex;
  gap: 0.125rem;
}

.preview__icon {
  display: grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--ink);
  transition: transform var(--dur-press) var(--ease-out);

  svg {
    width: 1.125rem;
    height: 1.125rem;
  }

  &:active:not(:disabled) {
    transform: scale(0.94);
  }

  &:disabled {
    color: var(--ink-3);
  }

  @include hover {
    background: var(--paper-raised);
  }
}

.preview__text {
  margin: 0;
  color: var(--ink);
  font-size: var(--text-sm);
  font-weight: 600;
}

.preview__note {
  margin: 0;
  color: var(--ink-2);
  font-size: var(--text-xs);
}
</style>
