// The settings, in one place for the main menu and the in-game menu: music,
// effects and ambience volume, mute all, graphics quality, reduce motion,
// resetting progress (after a confirmation), and the credits. Every change is stored at
// once through the player's preferences; the host decides how the panel is
// shown (a screen of the title screens, or a card in the game's modal layer).

import { qualityPreferences, type Preferences, type SoundPreferences } from '../../../session';
import { button, element } from '../../dom/elements';
import { glyph } from '../../dom/glyphs';
import type { ConfirmationRequest } from '../../parts/ModalLayer';
import { qualityNames, settingsText } from '../../text';
import { gameCredit, musicCredit } from '../credits';
import '../styles/settings.css';

export interface SettingsHost {
  readonly preferences: Preferences;
  /** Asks a yes-or-no question; resolves true if the player confirms. */
  confirm(request: ConfirmationRequest): Promise<boolean>;
  /** Forgets the saved game; the host decides what the player sees next. */
  resetProgress(): void;
  /** Whether there is any progress to reset. */
  hasProgress(): boolean;
  /** Back or Close: leaves the settings. */
  leave(): void;
}

type VolumeSetting = 'musicVolume' | 'effectsVolume' | 'ambienceVolume';

const volumeSliders: readonly { readonly setting: VolumeSetting; readonly label: string }[] = [
  { setting: 'musicVolume', label: settingsText.music },
  { setting: 'effectsVolume', label: settingsText.effects },
  { setting: 'ambienceVolume', label: settingsText.ambience },
];

let nextControlNumber = 1;

export class SettingsPanel {
  readonly element: HTMLElement;

  constructor(private readonly host: SettingsHost) {
    const closeButton = button('round-button close-button', glyph('close'), () => host.leave());
    closeButton.setAttribute('aria-label', settingsText.close);
    this.element = element(
      'section',
      'settings-panel',
      element('div', 'modal-heading', element('h2', 'modal-title', settingsText.title), closeButton),
      this.section(settingsText.sound, ...volumeSliders.map((slider) => this.volumeSlider(slider.setting, slider.label)), this.muteSwitch()),
      this.section(settingsText.graphics, this.qualityChoice(), this.reduceMotionSwitch()),
      this.section(settingsText.progress, this.resetButton()),
      this.section(settingsText.credits, element('p', 'settings-panel__credit', gameCredit), element('p', 'settings-panel__credit', musicCredit)),
      element('div', 'modal-actions', button('action-button is-primary', settingsText.back, () => host.leave())),
    );
    this.element.dataset.testid = 'settings-panel';
    // Muted sliders stay usable, only dimmed: they set the level sound returns at.
    this.element.classList.toggle('is-muted', !host.preferences.sound.soundOn);
  }

  private section(title: string, ...controls: HTMLElement[]): HTMLElement {
    return element('div', 'settings-panel__section', element('h3', 'menu-label', title), ...controls);
  }

  private volumeSlider(setting: VolumeSetting, label: string): HTMLElement {
    const preferences = this.host.preferences;
    const input = element('input', 'settings-panel__slider');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '5';
    input.id = `settings-control-${nextControlNumber++}`;
    input.dataset.setting = setting;
    const showValue = (sound: SoundPreferences) => {
      input.value = String(Math.round(sound[setting] * 100));
      input.setAttribute('aria-valuetext', `${input.value}%`);
      input.style.setProperty('--fraction', String(sound[setting]));
    };
    showValue(preferences.sound);
    input.addEventListener('input', () => {
      const changes: Partial<SoundPreferences> = { [setting]: Number(input.value) / 100 };
      preferences.setSound(changes);
      showValue(preferences.sound);
    });
    const name = element('label', 'settings-panel__label', label);
    name.htmlFor = input.id;
    return element('div', 'settings-panel__row', name, input);
  }

  private muteSwitch(): HTMLElement {
    const preferences = this.host.preferences;
    return this.switchRow(
      settingsText.muteAll,
      null,
      () => !preferences.sound.soundOn,
      (muted) => {
        preferences.setSound({ soundOn: !muted });
        this.element.classList.toggle('is-muted', muted);
      },
    );
  }

  private reduceMotionSwitch(): HTMLElement {
    const preferences = this.host.preferences;
    return this.switchRow(settingsText.reduceMotion, settingsText.reduceMotionNote, () => preferences.reduceMotion, (reduce) => preferences.setReduceMotion(reduce));
  }

  /** A labelled on/off switch: a real button with the switch role, so Space and Enter work. */
  private switchRow(label: string, note: string | null, isOn: () => boolean, change: (on: boolean) => void): HTMLElement {
    const toggle = button('settings-panel__switch', element('span', 'settings-panel__switch-knob'), () => {
      change(!isOn());
      toggle.setAttribute('aria-checked', String(isOn()));
    });
    toggle.setAttribute('role', 'switch');
    toggle.setAttribute('aria-checked', String(isOn()));
    toggle.setAttribute('aria-label', label);
    const words = element('span', 'settings-panel__label', label, ...(note === null ? [] : [element('small', 'settings-panel__note', note)]));
    return element('div', 'settings-panel__row', words, toggle);
  }

  private qualityChoice(): HTMLElement {
    const preferences = this.host.preferences;
    const group = element('div', 'segmented');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', settingsText.graphics);
    const choiceButtons = qualityPreferences.map((quality) => {
      const choice = button('segmented__option', qualityNames[quality], () => {
        preferences.setQuality(quality);
        for (const [index, other] of choiceButtons.entries()) {
          other.setAttribute('aria-checked', String(qualityPreferences[index] === quality));
        }
      });
      choice.setAttribute('role', 'radio');
      choice.setAttribute('aria-checked', String(preferences.quality === quality));
      return choice;
    });
    group.append(...choiceButtons);
    return group;
  }

  private resetButton(): HTMLElement {
    const reset = button('action-button is-destructive-quiet', settingsText.resetProgress, () => void this.confirmReset(reset));
    reset.disabled = !this.host.hasProgress();
    reset.dataset.testid = 'reset-progress';
    return reset;
  }

  private async confirmReset(reset: HTMLButtonElement): Promise<void> {
    const confirmed = await this.host.confirm({
      title: settingsText.resetProgressTitle,
      body: settingsText.resetProgressBody,
      confirmLabel: settingsText.resetProgressConfirm,
      cancelLabel: settingsText.resetProgressCancel,
      isDestructive: true,
    });
    if (confirmed) {
      this.host.resetProgress();
      reset.disabled = true;
    }
  }
}
