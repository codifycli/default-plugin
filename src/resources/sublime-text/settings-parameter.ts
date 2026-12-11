import { ParameterSetting, StatefulParameter } from '@codifycli/plugin-core';

import type { SublimeTextConfig } from './sublime-text.js';
import { editSublimeSettings, preferencesPath, readSublimeSettings, SublimeSettings } from './sublime-settings.js';

/** Keys of Preferences.sublime-settings. Keys that aren't declared are kept. */
export class SublimeSettingsParameter extends StatefulParameter<SublimeTextConfig, SublimeSettings> {
  override getSettings(): ParameterSetting {
    return { type: 'object' };
  }

  async refresh(): Promise<null | SublimeSettings> {
    return readSublimeSettings(preferencesPath());
  }

  async add(valueToAdd: SublimeSettings): Promise<void> {
    await editSublimeSettings(preferencesPath(), (settings) => {
      Object.assign(settings, valueToAdd);
    });
  }

  async modify(newValue: SublimeSettings, previousValue: SublimeSettings): Promise<void> {
    await editSublimeSettings(preferencesPath(), (settings) => {
      for (const key of Object.keys(previousValue)) {
        if (!(key in newValue)) {
          delete settings[key];
        }
      }

      Object.assign(settings, newValue);
    });
  }

  async remove(valueToRemove: SublimeSettings): Promise<void> {
    await editSublimeSettings(preferencesPath(), (settings) => {
      for (const key of Object.keys(valueToRemove)) {
        delete settings[key];
      }
    });
  }
}
