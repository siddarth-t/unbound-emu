export type ConsoleId =
  | "gb"
  | "gbc"
  | "gba"
  | "nds"
  | "genesis"
  | "n64"
  | "psx"
  | "3ds"
  | "gamecube";
export interface ConsoleManifest {
  id: ConsoleId;
  name: string;
  core: string;
  extensions: string[];
  maxBytes: number;
  screens: { width: number; height: number }[];
  bios: string;
  controls: string;
  buttons: { id: string; label: string; input: number; key: string }[];
  version: string;
  standalone: boolean;
  optionalCore?: boolean;
  capabilities: { states: boolean; touch: boolean; debug: boolean };
}
export interface Game {
  id: string;
  title: string;
  console: ConsoleId;
  filename: string;
  psxCue?: { text: string; sizes: number[] };
  bytes: number;
  favorite: boolean;
  lastPlayed: number;
  playtime: number;
  genre: string;
  year: string;
  cover?: string;
  coverDismissed?: boolean;
}
export interface CoreAdapter {
  load(game: Game, rom: Uint8Array, save?: Uint8Array): Promise<void>;
  pause(paused: boolean): void;
  reset(): void;
  save(): Uint8Array | null;
  state(): Uint8Array;
  restore(data: Uint8Array): void;
  volume(value: number): void;
  speed(value: number): void;
  dispose(): void;
}
