import { Player as RiffyPlayer } from 'riffy';
import { Player as ShoukakuPlayer } from 'shoukaku';
import { QueueManager } from './QueueManager';
import { FilterManager } from './FilterManager';
import { User, TextChannel } from 'discord.js';

export type AnyAudioPlayer = RiffyPlayer | ShoukakuPlayer;

export interface VoteSkipState {
  skip: Set<string>;
  required: number;
}

export class GuildPlayer {
  public player: AnyAudioPlayer;
  public guildId: string;
  public isRiffy: boolean;
  public queue: QueueManager; // Active source of truth for Shoukaku; synced helper for Riffy
  public filters: FilterManager;
  public textChannel: TextChannel | null = null;
  public textChannelId: string | null = null;
  public playerMessageId: string | null = null;
  public lastActivity: number;
  public requesters: Map<string, User> = new Map();
  public votes: VoteSkipState = { skip: new Set(), required: 0 };
  public autoplay: boolean = false;
  public isStopped: boolean = false;
  public loopMode: 'none' | 'track' | 'queue' = 'none';
  public currentVolume: number = 100;

  constructor(player: AnyAudioPlayer, guildId: string, isRiffy: boolean) {
    this.player = player;
    this.guildId = guildId;
    this.isRiffy = isRiffy;
    this.queue = new QueueManager();
    this.filters = new FilterManager(player as any);
    this.lastActivity = Date.now();
  }

  /**
   * Unified getter for currently playing track across Riffy & Shoukaku
   */
  public get currentTrack(): any {
    if (this.isRiffy) {
      const p = this.player as RiffyPlayer;
      return p.current || (p.queue as any)?.current || this.queue.current;
    }
    return this.queue.current;
  }

  /**
   * Unified getter for queue length across Riffy & Shoukaku
   */
  public get queueLength(): number {
    if (this.isRiffy) {
      const p = this.player as RiffyPlayer;
      return p.queue?.length ?? 0;
    }
    return this.queue.size;
  }

  /**
   * Unified getter for playing status
   */
  public get isPlaying(): boolean {
    if (this.isRiffy) {
      const p = this.player as RiffyPlayer;
      return Boolean(p.playing && !p.paused);
    }
    const p = this.player as ShoukakuPlayer;
    return Boolean(p.track && !p.paused);
  }

  /**
   * Unified getter for playback position (ms)
   */
  public get position(): number {
    return this.player?.position ?? 0;
  }

  /**
   * Unified loop mode setter & numeric converter (0 = none, 1 = track, 2 = queue)
   */
  public setLoop(mode: 'none' | 'track' | 'queue'): void {
    this.loopMode = mode;
    if (this.isRiffy) {
      const p = this.player as RiffyPlayer;
      if (typeof p.setLoop === 'function') {
        p.setLoop(mode);
      } else {
        (p as any).loop = mode;
      }
    }
  }

  public get numericLoopMode(): number {
    if (this.isRiffy) {
      const loop = (this.player as RiffyPlayer).loop || this.loopMode;
      return loop === 'none' ? 0 : loop === 'track' ? 1 : 2;
    }
    return this.loopMode === 'none' ? 0 : this.loopMode === 'track' ? 1 : 2;
  }

  public async resendPanel(client: any): Promise<void> {
    if (!this.textChannelId) return;
    const channel =
      client.channels.cache.get(this.textChannelId) ||
      (await client.channels.fetch(this.textChannelId).catch(() => null));
    if (!channel) return;

    if (this.playerMessageId) {
      const msg = await channel.messages.fetch(this.playerMessageId).catch(() => null);
      if (msg) await msg.delete().catch(() => {});
    }

    const { buildPlayerUI } = require('../ui/playerEmbed');
    const { cv2 } = require('../ui/containers');
    const track = this.currentTrack;
    if (!track) return;

    const ui = buildPlayerUI(
      this.guildId,
      track,
      this.position,
      this.isPlaying,
      this.numericLoopMode,
      this.queueLength,
      this.currentVolume,
      this.autoplay
    );

    const newMsg = await channel.send(cv2(ui) as any).catch(() => null);
    if (newMsg) this.playerMessageId = newMsg.id;
  }

  public updateActivity(): void {
    this.lastActivity = Date.now();
  }

  public resetVotes(required: number): void {
    this.votes = { skip: new Set(), required };
  }
}
