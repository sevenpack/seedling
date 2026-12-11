import type { ProducerId } from '../core/content/era1';
import type { EventId } from '../core/content/events';
import type { LookKey } from '../core/look';
import type { BuyMode, GameState } from '../core/state';

export interface Actions {
  buyProducer(id: ProducerId): void;
  buyUpgrade(id: string): void;
  setBuyMode(mode: BuyMode): void;
  requestPrestige(): void;
  buyTrait(id: string): void;
  setLook(key: LookKey, value: string): void;
  setHaptics(on: boolean): void;
  setSound(on: boolean): void;
  /** How long a purchase vibrates (ms). */
  setVibration(ms: number): void;
  /** Switch developer mode on or off (reloads the game). */
  setDevMode(on: boolean): void;
  exportSave(): string;
  /** Share or download a backup file; false if the player cancelled. */
  saveBackup(): Promise<boolean>;
  /** Whether the browser promises to keep the save. */
  storageStatus(): Promise<'kept' | 'installed' | 'browser'>;
  lastBackup(): number | null;
  markBackup(): void;
  importSave(text: string): void;
  hardReset(): void;
  /** Only wired up in development builds. */
  debugSkip?(seconds: number): void;
  debugEvent?(id: EventId): void;
  debugGift?(): void;
  debugSeason?(): void;
  debugFriends?(): void;
  setDevSetting?(key: 'bestValue' | 'autoBuy' | 'infiniteGifts', on: boolean): void;
}

export interface Tab {
  id: string;
  label: string;
  visible(s: GameState): boolean;
  badge(s: GameState): boolean;
  /** When this changes, the tab is rebuilt; otherwise only update() runs. */
  signature(s: GameState): string;
  build(s: GameState): HTMLElement;
  update(s: GameState): void;
  /** After the tab was opened and first built (e.g. to scroll to what matters). */
  onShow?(content: HTMLElement): void;
}
