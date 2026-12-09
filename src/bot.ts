import { Client, Collection, GatewayIntentBits, GatewayDispatchEvents, Options } from 'discord.js';
import { Riffy } from 'riffy';
import { Shoukaku, Connectors, NodeOption } from 'shoukaku';
import { PrismaClient } from '@prisma/client';
import NodeCache from 'node-cache';
import chalk from 'chalk';
import gradient from 'gradient-string';
import 'dotenv/config';
import { Logger } from './utils/logger';
import { Command } from './types/command';
import { CommandHandler } from './handlers/CommandHandler';
import { EventHandler } from './handlers/EventHandler';
import { ComponentHandler } from './handlers/ComponentHandler';
import { MusicHandler } from './handlers/MusicHandler';
import { GuildPlayer } from './managers/PlayerManager';

export interface ParsedNodeConfig {
  name: string;
  host: string;
  port: number;
  url: string;
  password: string;
  secure: boolean;
}

export class CreoClient extends Client {
  public commands: Collection<string, Command> = new Collection();
  public aliases: Collection<string, string> = new Collection();
  public db: PrismaClient = new PrismaClient({});
  public cache: NodeCache = new NodeCache({ stdTTL: 60, checkperiod: 120, maxKeys: 1000 });

  // Dual Engine Properties
  public readonly isLowMemoryMode: boolean = process.env.LOW_MEMORY_MODE !== 'false';
  public riffy?: Riffy;
  public shoukaku?: Shoukaku;
  public music!: Riffy | Shoukaku;

  public guildPlayers: Collection<string, GuildPlayer> = new Collection();

  public commandHandler = new CommandHandler(this);
  public eventHandler = new EventHandler(this);
  public componentHandler = new ComponentHandler(this);
  public musicHandler = new MusicHandler(this);

  constructor() {
    super({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildVoiceStates,
      ],
      makeCache: Options.cacheWithLimits({
        MessageManager: 10,
        StageInstanceManager: 0,
        PresenceManager: 0,
        ReactionManager: 0,
        ThreadManager: 0,
        ThreadMemberManager: 0,
        GuildBanManager: 0,
        GuildInviteManager: 0,
        GuildStickerManager: 0,
        GuildScheduledEventManager: 0,
        AutoModerationRuleManager: 0,
      }),
      sweepers: {
        messages: {
          interval: 300,
          lifetime: 600,
        },
      },
      allowedMentions: { repliedUser: false },
    });
  }

  public async start() {
    process.on('unhandledRejection', (reason) => {
      console.error('[Unhandled Rejection]', reason);
    });
    process.on('uncaughtException', (error) => {
      console.error('[Uncaught Exception]', error);
    });

    const isMasterShard = !this.shard || this.shard.ids[0] === 0;
    const themeGradient = gradient('#FF00D9', '#00E7FF', '#AD00FF');
    const cyberGradient = gradient('#00FF7F', '#00E7FF');

    if (isMasterShard) {
      console.clear();
      process.stdout.write('\x1B[2J\x1B[3J\x1B[H');
      const asciiArt = `
███████╗███████╗████████╗ █████╗ 
╚══███╔╝██╔════╝╚══██╔══╝██╔══██╗
  ███╔╝ █████╗     ██║   ███████║
 ███╔╝  ██╔══╝     ██║   ██╔══██║
███████╗███████╗   ██║   ██║  ██║
╚══════╝╚══════╝   ╚═╝   ╚═╝  ╚═╝
`;
      console.log(themeGradient.multiline(asciiArt));
      console.log(chalk.gray('      ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
      console.log(`      ${themeGradient('» SYSTEM STATUS «')}`);
      console.log(`      ${chalk.gray('•')} ${chalk.whiteBright('Node.js:')} ${chalk.cyan(process.version)}`);
      console.log(`      ${chalk.gray('•')} ${chalk.whiteBright('Platform:')} ${chalk.cyan(process.platform)}`);
      console.log(`      ${chalk.gray('•')} ${chalk.whiteBright('Audio Engine:')} ${chalk.cyan(this.isLowMemoryMode ? 'Riffy (Low Memory Mode)' : 'Shoukaku (Backup Wrapper)')}`);
      console.log(`      ${chalk.gray('•')} ${chalk.whiteBright('Memory:')} ${chalk.cyan((process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2) + ' MB')}`);
      console.log(chalk.gray('      ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
    }

    const animate = async (text: string, action: () => Promise<string | void>) => {
      if (!isMasterShard) {
        await action();
        return;
      }
      const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
      let i = 0;
      const interval = setInterval(() => {
        const frame = themeGradient(frames[i = ++i % frames.length]);
        process.stdout.write(`\r      ${frame} ${chalk.gray(text)}`);
      }, 80);
      try {
        const res = await action();
        clearInterval(interval);
        process.stdout.write(`\r      ${chalk.hex('#00FF7F')('✔')} ${cyberGradient(res || text)}${' '.repeat(20)}\n`);
      } catch (e) {
        clearInterval(interval);
        process.stdout.write(`\r      ${chalk.hex('#FF003C')('✖')} ${chalk.red(text)}${' '.repeat(20)}\n`);
        throw e;
      }
    };

    await animate('Initializing Database...', async () => {
      await this.db.$connect();
      return 'Prisma Database Synchronized';
    });

    await animate('Indexing Commands...', async () => {
      const res = await this.commandHandler.load();
      return res;
    });

    await animate('Booting Music Engine...', async () => {
      this.initMusic();
      return this.isLowMemoryMode
        ? 'Riffy Engine Active (Low Memory Mode)'
        : 'Shoukaku Engine Active (Backup Mode)';
    });

    await animate('Binding Event Listeners...', async () => {
      const res = await this.eventHandler.load();
      return res;
    });

    await animate('Readying Component Routes...', async () => {
      const res = await this.componentHandler.load();
      return res;
    });

    await animate('Authenticating with Discord...', async () => {
      await this.login(process.env.BOT_TOKEN);
      return `Authorized as ${this.user?.tag}`;
    });

    if (isMasterShard) {
      setInterval(() => {
        this.db.$queryRaw`SELECT 1`.catch(() => {});
      }, 2 * 60 * 1000);

      setInterval(async () => {
        try {
          const now = new Date();
          const expiredPremium = await this.db.premiumUser.findMany({ where: { expiresAt: { lt: now } } });
          const expiredNP = await this.db.noPrefixUser.findMany({ where: { expiresAt: { lt: now } } });

          for (const user of expiredPremium) {
            await this.db.premiumUser.delete({ where: { userId: user.userId } });
            const targetUser = await this.users.fetch(user.userId).catch(() => null);
            if (targetUser) Logger.logPremium('Expired', targetUser, 'Premium access automatically expired.');
          }

          for (const user of expiredNP) {
            await this.db.noPrefixUser.delete({ where: { userId: user.userId } });
            const targetUser = await this.users.fetch(user.userId).catch(() => null);
            if (targetUser) Logger.logNP('Expired', targetUser, 'No-Prefix access automatically expired.');
          }
        } catch (e) {
          console.error('[Expiry Task Error]', e);
        }
      }, 60 * 60 * 1000);

      console.log(chalk.gray('      ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
      console.log(`      ${themeGradient('» Zeta Music is now Online and Ready «')}`);
      console.log(chalk.gray('      ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n'));
    }
  }

  private parseNodes(): ParsedNodeConfig[] {
    const rawNodes = [
      {
        name: process.env.LAVALINK_NAME || 'ZetaNode',
        url: process.env.LAVALINK_HOST || process.env.LAVALINK_URL || '',
        password: process.env.LAVALINK_PASSWORD || process.env.LAVALINK_AUTH || 'youshallnotpass',
        secure: process.env.LAVALINK_SECURE === 'true',
      },
      ...Array.from({ length: 20 }, (_, idx) => {
        const i = idx + 1;
        return {
          name: process.env[`LAVALINK_BACKUP${i}_NAME`] || `ZetaNode-Backup${i}`,
          url: process.env[`LAVALINK_BACKUP${i}_URL`] || '',
          password: process.env[`LAVALINK_BACKUP${i}_AUTH`] || 'youshallnotpass',
          secure: process.env[`LAVALINK_BACKUP${i}_SECURE`] === 'true',
        };
      }),
    ].filter((node) => node.url.trim() !== '');

    return rawNodes.map((node) => {
      const cleanUrl = node.url.replace(/^https?:\/\//, '').trim();
      const [host, portStr] = cleanUrl.split(':');
      const port = portStr ? parseInt(portStr, 10) : node.secure ? 443 : 2333;
      return {
        name: node.name,
        host,
        port,
        url: `${host}:${port}`,
        password: node.password,
        secure: node.secure,
      };
    });
  }

  private initMusic() {
    const parsedNodes = this.parseNodes();

    if (this.isLowMemoryMode) {
      // ==========================================
      // PRIMARY ENGINE: RIFFY (Low Memory Mode)
      // ==========================================
      const riffyNodes = parsedNodes.map((n) => ({
        name: n.name,
        host: n.host,
        port: n.port,
        password: n.password,
        secure: n.secure,
      }));

      this.riffy = new Riffy(this, riffyNodes, {
        send: (payload) => {
          const guild = this.guilds.cache.get(payload.d.guild_id);
          if (guild) guild.shard.send(payload);
        },
        defaultSearchPlatform: 'ytsearch',
        restVersion: 'v4',
        reconnectTries: 10,
        reconnectTimeout: 5000,
      });

      this.music = this.riffy;

      // Forward raw Discord voice packets strictly to Riffy
      this.on('raw', (d) => {
        if (![GatewayDispatchEvents.VoiceStateUpdate, GatewayDispatchEvents.VoiceServerUpdate].includes(d.t)) return;
        this.riffy?.updateVoiceState(d);
      });

      // Riffy Auto-Failover when active node disconnects or errors
      this.riffy.on('nodeDisconnect', (node, reason) => {
        console.warn(chalk.yellow(`[Riffy Node Disconnect] ${node.name}: ${JSON.stringify(reason)}`));
        this.handleRiffyFailover(node.name);
      });

      this.riffy.on('nodeError', (node, error) => {
        console.error(chalk.red(`[Riffy Node Error] ${node.name}:`), error.message);
        this.handleRiffyFailover(node.name);
      });
    } else {
      // ==========================================
      // BACKUP ENGINE: SHOUKAKU (Manual Fallback)
      // ==========================================
      const shoukakuNodes: NodeOption[] = parsedNodes.map((n) => ({
        name: n.name,
        url: n.url,
        auth: n.password,
        secure: n.secure,
      }));

      this.shoukaku = new Shoukaku(
        new Connectors.DiscordJS(this),
        shoukakuNodes,
        {
          moveOnDisconnect: true,
          resume: true,
          resumeTimeout: 30,
          reconnectTries: 10,
          reconnectInterval: 5000,
          restTimeout: 8000,
          nodeResolver: (nodes) => {
            const connected = [...nodes.values()].filter((n) => n.state === 1);
            if (connected.length === 0) return undefined;
            return connected.sort((a, b) => {
              const loadA = (a.stats?.playingPlayers ?? 0) + (a.stats?.cpu?.lavalinkLoad ?? 0) * 10;
              const loadB = (b.stats?.playingPlayers ?? 0) + (b.stats?.cpu?.lavalinkLoad ?? 0) * 10;
              return loadA - loadB;
            })[0];
          },
        }
      );

      this.music = this.shoukaku;

      // Shoukaku Auto-Failover & Node Monitoring
      this.shoukaku.on('disconnect', (name, count) => {
        console.warn(chalk.yellow(`[Shoukaku Node Disconnect] ${name} (Reconnects left: ${count})`));
        this.handleShoukakuFailover(name);
      });

      this.shoukaku.on('error', (name, error) => {
        console.error(chalk.red(`[Shoukaku Node Error] ${name}:`), error.message);
        this.handleShoukakuFailover(name);
      });
    }

    this.musicHandler.load();
  }

  /**
   * Auto-migrates active Riffy players to the healthiest available node
   */
  public async handleRiffyFailover(failedNodeName: string) {
    if (!this.riffy) return;

    const healthyNodes = [...this.riffy.nodes.values()].filter(
      (n) => n.connected && n.name !== failedNodeName
    );
    if (healthyNodes.length === 0) return;

    // Pick least-loaded healthy node
    const targetNode = healthyNodes.sort((a, b) => {
      const loadA = (a.stats?.playingPlayers ?? 0) + (a.stats?.cpu?.lavalinkLoad ?? 0) * 10;
      const loadB = (b.stats?.playingPlayers ?? 0) + (b.stats?.cpu?.lavalinkLoad ?? 0) * 10;
      return loadA - loadB;
    })[0];

    for (const [guildId, player] of this.riffy.players) {
      if (player.node?.name !== failedNodeName) continue;

      try {
        const currentTrack = player.current;
        const currentPosition = player.position || 0;
        const wasPaused = player.paused;
        const savedQueue = [...player.queue];
        const voiceChannel = player.voiceChannel;
        const textChannel = player.textChannel;

        if (!voiceChannel) continue;

        player.destroy();

        const newPlayer = this.riffy.createConnection({
          guildId,
          voiceChannel,
          textChannel,
          deaf: true,
        });

        // Force assign healthiest node if Riffy's default picker didn't
        if (targetNode && newPlayer.node?.name !== targetNode.name) {
          newPlayer.moveNode(targetNode.name);
        }

        if (currentTrack) {
          newPlayer.queue.add(currentTrack);
          for (const track of savedQueue) {
            newPlayer.queue.add(track);
          }
          await newPlayer.play();
          if (currentPosition > 2000) {
            await newPlayer.seek(currentPosition);
          }
          if (wasPaused) {
            newPlayer.pause(true);
          }
        }
        console.log(chalk.cyan(`[Riffy Failover] Guild ${guildId} moved from ${failedNodeName} -> ${targetNode.name}`));
      } catch (err) {
        console.error(`[Riffy Failover Failed] Guild ${guildId}:`, err);
      }
    }
  }

  /**
   * Auto-migrates active Shoukaku players if moveOnDisconnect did not recover them
   */
  public async handleShoukakuFailover(failedNodeName: string) {
    if (!this.shoukaku) return;

    const healthyNodes = [...this.shoukaku.nodes.values()].filter(
      (n) => n.state === 1 && n.name !== failedNodeName
    );
    if (healthyNodes.length === 0) return;

    const targetNode = healthyNodes.sort((a, b) => {
      const loadA = (a.stats?.playingPlayers ?? 0) + (a.stats?.cpu?.lavalinkLoad ?? 0) * 10;
      const loadB = (b.stats?.playingPlayers ?? 0) + (b.stats?.cpu?.lavalinkLoad ?? 0) * 10;
      return loadA - loadB;
    })[0];

    for (const [guildId, player] of this.shoukaku.players) {
      if (player.node.name !== failedNodeName) continue;

      try {
        const guildPlayer = this.guildPlayers.get(guildId);
        const connection = this.shoukaku.connections.get(guildId);
        if (!connection?.channelId) continue;

        const currentEncoded = player.track;
        const currentPosition = player.position || 0;
        const wasPaused = player.paused;

        await this.shoukaku.leaveVoiceChannel(guildId);
        const newPlayer = await this.shoukaku.joinVoiceChannel({
          guildId,
          channelId: connection.channelId,
          shardId: this.guilds.cache.get(guildId)?.shardId ?? 0,
          deaf: true,
        });

        if (currentEncoded) {
          await newPlayer.playTrack({
            track: { encoded: currentEncoded },
            options: { startTime: currentPosition > 2000 ? currentPosition : 0, pause: wasPaused },
          });
        }
        if (guildPlayer) {
          (guildPlayer as any).player = newPlayer;
        }
        console.log(chalk.cyan(`[Shoukaku Failover] Guild ${guildId} moved from ${failedNodeName} -> ${targetNode.name}`));
      } catch (err) {
        console.error(`[Shoukaku Failover Failed] Guild ${guildId}:`, err);
      }
    }
  }
}

const client = new CreoClient();
client.start().catch((error) => {
  console.error(chalk.red('\n[FATAL ERROR] Bot failed to start:'), error);
  process.exit(1);
});

process.on('unhandledRejection', (reason: any) => {
  console.error(chalk.red('\n[Unhandled Rejection]'), reason);
  Logger.logError(reason instanceof Error ? reason : new Error(String(reason)), 'Unhandled Rejection');
});

process.on('uncaughtException', (error: Error) => {
  console.error(chalk.red('\n[Uncaught Exception]'), error);
  Logger.logError(error, 'Uncaught Exception');
});
