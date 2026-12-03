export type EmulatorCheatFormat =
  | 'game_boy_auto'
  | 'game_boy_game_shark'
  | 'game_boy_game_genie'
  | 'game_boy_vba'
  | 'game_advance_auto'
  | 'game_advance_code_breaker'
  | 'game_advance_game_shark'
  | 'game_advance_action_replay'
  | 'game_advance_vba';

export interface EmulatorCheatEntry {
  id: string;
  name: string;
  code: string;
  format: EmulatorCheatFormat;
  origin: 'manual' | 'imported_file';
  enabled: boolean;
}

export interface EmulatorCheatPackage {
  schemaVersion: 1;
  platform: 'gb' | 'gbc' | 'gba';
  cheats: EmulatorCheatEntry[];
}
