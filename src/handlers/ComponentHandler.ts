import { EFFECTS, COLORS, buildNameplateUI } from '../commands/premium/bnameplate';
import { buildGlobalNameplateUI } from '../commands/owner/gnameplate';
import { Logger } from '../utils/logger';
import {
  ButtonInteraction,
  StringSelectMenuInteraction,
  ModalSubmitInteraction,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ModalActionRowComponentBuilder,
  TextDisplayBuilder,
  StringSelectMenuBuilder,
  ActionRowBuilder,
  ContainerBuilder
} from 'discord.js';
import { CreoClient } from '../bot';
import { inSameVoiceChannel } from '../utils/checks';
import { error, success, ephemeralCV2, cv2, container } from '../ui/containers';
import { buildHelpMenu } from '../ui/helpMenu';
import { buildPlayerUI } from '../ui/playerEmbed';
import emojis from '../utils/emojis';

function getRawNodes(client: CreoClient, isRiffy: boolean): any[] {
  if (isRiffy) {
    const riffy: any = client.riffy;
    if (!riffy) return [];
    if (riffy.nodeMap instanceof Map) return Array.from(riffy.nodeMap.values());
    if (riffy.nodes instanceof Map) return Array.from(riffy.nodes.values());
    if (Array.isArray(riffy.nodes)) return riffy.nodes;
    if (riffy.nodes && typeof riffy.nodes === 'object') return Object.values(riffy.nodes);
    return [];
  } else {
    const shoukaku: any = client.shoukaku;
    if (!shoukaku) return [];
    if (shoukaku.nodes instanceof Map) return Array.from(shoukaku.nodes.values());
    if (Array.isArray(shoukaku.nodes)) return shoukaku.nodes;
    if (shoukaku.nodes && typeof shoukaku.nodes === 'object') return Object.values(shoukaku.nodes);
    return [];
  }
}

function isNodeOnline(n: any, isRiffy: boolean): boolean {
  if (!n) return false;
  if (!isRiffy) {
    return n.state === 1 || n.state === 'CONNECTED';
  }
  const wsState = n.ws?.readyState ?? n.socket?.readyState ?? n.conn?.readyState;
  return Boolean(
    n.connected === true ||
    n.isConnected === true ||
    n.ready === true ||
    n.state === 1 ||
    n.state === 'CONNECTED' ||
    wsState === 1 ||
    (typeof n.sessionId === 'string' && n.sessionId.length > 0) ||
    (n.stats && typeof n.stats.uptime === 'number' && n.stats.uptime > 0)
  );
}

function getNormalizedNodes(client: CreoClient) {
  const isRiffy = Boolean(client.isLowMemoryMode && client.riffy);
  const rawNodes = getRawNodes(client, isRiffy);

  return rawNodes.map((n: any, idx: number) => {
    const connected = isNodeOnline(n, isRiffy);

    return {
      index: idx,
      name: n?.name || n?.options?.name || `Node-${idx + 1}`,
      connected,
      players: n?.stats?.players ?? 0,
      playingPlayers: n?.stats?.playingPlayers ?? 0,
      cpuLoad: n?.stats?.cpu?.lavalinkLoad
        ? `${(n.stats.cpu.lavalinkLoad * 100).toFixed(1)}%`
        : 'N/A',
      memUsed: n?.stats?.memory?.used
        ? `${(n.stats.memory.used / 1024 / 1024).toFixed(0)} MB`
        : 'N/A',
      uptimeMs: n?.stats?.uptime ?? 0
    };
  });
}

function buildMusicNodeStatsUI(client: CreoClient, callerId: string, selectedNodeIdx: string = 'all') {
  const customPrefix = 'CreoX';
  const dot = emojis.general.dot;
  const engineLabel =
    client.isLowMemoryMode && client.riffy
      ? 'Riffy (Low Memory Mode)'
      : 'Shoukaku (Backup Wrapper)';

  const nodes = getNormalizedNodes(client);
  const onlineCount = nodes.filter((n) => n.connected).length;
  const totalPlayers = nodes.reduce((acc, n) => acc + n.players, 0);

  let content = '';
  if (nodes.length === 0) {
    content =
      `${dot} **Engine:** \`${engineLabel}\`\n` +
      `${dot} **Node State:** \`No Node Available\``;
  } else if (selectedNodeIdx === 'all') {
    const listLines = nodes
      .slice(0, 20)
      .map(
        (n) =>
          `${n.connected ? '🟢' : '🔴'} \`${n.name}\` — **${n.connected ? 'Online' : 'Offline'}** (${n.players} players)`
      )
      .join('\n');

    content =
      `${dot} **Engine:** \`${engineLabel}\`\n` +
      `${dot} **Nodes Online:** \`${onlineCount}/${nodes.length} Connected\`\n` +
      `${dot} **Total Active Players:** \`${totalPlayers}\`\n\n` +
      `${listLines}`;
  } else {
    const idx = parseInt(selectedNodeIdx, 10);
    const node = nodes[idx] || nodes[0];
    const upSec = Math.floor(node.uptimeMs / 1000);
    const upH = Math.floor(upSec / 3600);
    const upM = Math.floor((upSec % 3600) / 60);

    content =
      `${dot} **Engine:** \`${engineLabel}\`\n` +
      `${dot} **Node Name:** \`${node.name}\`\n` +
      `${dot} **Node State:** \`${node.connected ? 'Connected' : 'Disconnected'}\`\n` +
      `${dot} **Active Players:** \`${node.players} (${node.playingPlayers} playing)\`\n` +
      `${dot} **Lavalink CPU:** \`${node.cpuLoad}\`\n` +
      `${dot} **Lavalink RAM:** \`${node.memUsed}\`\n` +
      `${dot} **Node Uptime:** \`${upH}h ${upM}m\``;
  }

  const botName = client.user?.username || 'Bot';
  const statsUI = new ContainerBuilder().addTextDisplayComponents(
    new TextDisplayBuilder().setContent(
      `# ${emojis.general.music} Music Node Statistics\n\n${content}\n\n-# ${botName} • Ultimate Bot Music By Hololive Development`
    )
  );

  const catSelect = new StringSelectMenuBuilder()
    .setCustomId(`${customPrefix}:stats_select:${callerId}`)
    .setPlaceholder('Select statistic category...')
    .addOptions([
      { label: 'General Stats', description: 'Servers, Users, Shards', emoji: emojis.general.stats, value: 'general' },
      { label: 'Team Info', description: 'Owner and Developer info', emoji: emojis.general.team, value: 'team' },
      { label: 'System Info', description: 'DB, RAM, CPU', emoji: emojis.general.system, value: 'system' },
      { label: 'Ping', description: 'Database & Websocket Latency', emoji: emojis.general.ping, value: 'ping' },
      { label: 'Music Node', description: 'Lavalink Node status', emoji: emojis.general.music, value: 'music', default: true }
    ]);

  statsUI.addActionRowComponents(
    new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(catSelect) as any
  );

  if (nodes.length > 0) {
    const nodeOptions = [
      {
        label: `All Nodes (${onlineCount}/${nodes.length} Online)`,
        description: 'Overview of Main and all Backup Lavalink nodes',
        value: 'all',
        default: selectedNodeIdx === 'all'
      },
      ...nodes.slice(0, 24).map((n) => ({
        label: `${n.connected ? '🟢' : '🔴'} ${n.name}`.slice(0, 100),
        description: `${n.connected ? 'Connected' : 'Disconnected'} • ${n.players} active players`.slice(0, 100),
        value: String(n.index),
        default: selectedNodeIdx === String(n.index)
      }))
    ];

    const nodeSelect = new StringSelectMenuBuilder()
      .setCustomId(`${customPrefix}:stats_node_select:${callerId}`)
      .setPlaceholder('Select Lavalink Node (Main / Backup)...')
      .addOptions(nodeOptions);

    statsUI.addActionRowComponents(
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(nodeSelect) as any
    );
  }

  return statsUI;
}

export class ComponentHandler {
  constructor(private client: CreoClient) {}

  public async load() {
    return 'Component routing initialized.';
  }

  public async handleButton(interaction: ButtonInteraction) {
    const customPrefix = 'CreoX';
    if (!interaction.customId.startsWith(`${customPrefix}:`)) return;

    try {
      const parts = interaction.customId.split(':');
      const action = parts[1];

      if (action === 'np' || action === 'gnp') {
        const subAction = parts[2];
        const fontId = parseInt(parts[3]);
        const effectId = parseInt(parts[4]);
        const colorId = parseInt(parts[5]);
        const callerId = parts[6];

        if (interaction.user.id !== callerId) {
          return interaction.reply(
            ephemeralCV2(
              container('Only the command author can interact with this menu.', {
                title: 'Nameplate Customizer',
                color: 'error'
              })
            ) as any
          );
        }

        const isGlobal = action === 'gnp';
        const buildUI = isGlobal ? buildGlobalNameplateUI : buildNameplateUI;
        const cachePrefix = isGlobal ? 'GLOBAL' : interaction.guildId;

        if (subAction === 'font_menu') {
          const ui = await buildUI(this.client, fontId, effectId, colorId, callerId, 'font', interaction.guildId || undefined);
          await interaction.update(cv2(ui) as any);
        } else if (subAction === 'style_menu') {
          const ui = await buildUI(this.client, fontId, effectId, colorId, callerId, 'style', interaction.guildId || undefined);
          await interaction.update(cv2(ui) as any);
        } else if (subAction === 'color_menu') {
          const ui = await buildUI(this.client, fontId, effectId, colorId, callerId, 'color', interaction.guildId || undefined);
          await interaction.update(cv2(ui) as any);
        } else if (subAction === 'main') {
          const ui = await buildUI(this.client, fontId, effectId, colorId, callerId, 'main', interaction.guildId || undefined);
          await interaction.update(cv2(ui) as any);
        } else if (subAction === 'save') {
          await interaction.deferUpdate();
          try {
            let colors: number[] = [];
            if (colorId === 999) {
              const cached = (this.client as any).nameplateCache?.get(`${cachePrefix}-${callerId}`);
              if (cached?.decColors && cached.decColors.length > 0) {
                colors = cached.decColors;
              } else {
                await interaction.followUp(
                  ephemeralCV2(
                    error("You selected a custom color but didn't configure it. Please choose and configure a custom color first!")
                  ) as any
                );
                return;
              }
            } else {
              const colorInfo = COLORS[colorId] || COLORS[9];
              colors = colorInfo.colors;
            }

            const effectInfo = EFFECTS[effectId] || EFFECTS[1];

            if (effectInfo.id === 2) {
              if (colors.length === 1) {
                colors = [colors[0], colors[0]];
              } else if (colors.length !== 2) {
                await interaction.followUp(
                  ephemeralCV2(
                    error('Gradient effect requires exactly 2 colors. Please configure a custom gradient color!')
                  ) as any
                );
                return;
              }
            } else {
              if (colors.length > 1) {
                colors = [colors[0]];
              } else if (colors.length === 0) {
                colors = [16777215];
              }
            }

            if (isGlobal) {
              const guilds = Array.from(this.client.guilds.cache.values()) as any[];
              let updatedCount = 0;
              let skippedCount = 0;

              for (const guild of guilds) {
                try {
                  const config = await this.client.db.guildConfig.findUnique({ where: { guildId: guild.id } });
                  const isCustomized =
                    config &&
                    !(
                      config.nameplateFontId === 11 &&
                      config.nameplateEffectId === 1 &&
                      config.nameplateColors === '16777215'
                    );

                  if (isCustomized) {
                    skippedCount++;
                    continue;
                  }

                  await this.client.rest.patch(`/guilds/${guild.id}/members/@me` as any, {
                    body: {
                      display_name_font_id: fontId,
                      display_name_effect_id: effectInfo.id,
                      display_name_colors: colors
                    }
                  });
                  updatedCount++;
                } catch {}
              }

              await interaction.followUp(
                ephemeralCV2(
                  success(
                    `Global update complete!\nUpdated **${updatedCount}** servers.\nSkipped **${skippedCount}** customized servers.`
                  )
                ) as any
              );
            } else {
              await this.client.rest.patch(`/guilds/${interaction.guildId}/members/@me` as any, {
                body: {
                  display_name_font_id: fontId,
                  display_name_effect_id: effectInfo.id,
                  display_name_colors: colors
                }
              });

              const colorsString = colors.join(',');
              const hexString = colors
                .map((dec: number) => '#' + dec.toString(16).padStart(6, '0').toUpperCase())
                .join(',');

              await this.client.db.guildConfig.upsert({
                where: { guildId: interaction.guildId! },
                update: {
                  nameplateFontId: fontId,
                  nameplateEffectId: effectInfo.id,
                  nameplateColors: colorsString,
                  nameplateHex: hexString
                },
                create: {
                  guildId: interaction.guildId!,
                  nameplateFontId: fontId,
                  nameplateEffectId: effectInfo.id,
                  nameplateColors: colorsString,
                  nameplateHex: hexString
                }
              });

              await interaction.followUp(
                ephemeralCV2(success("Successfully updated and saved the bot's server display style!")) as any
              );
            }
          } catch (err: any) {
            await interaction.followUp(
              ephemeralCV2(error(`Failed to update display style: ${err.message || err}`)) as any
            );
          }
        } else if (subAction === 'reset') {
          await interaction.deferUpdate();
          try {
            if (isGlobal) {
              const guilds = Array.from(this.client.guilds.cache.values()) as any[];
              let updatedCount = 0;
              let skippedCount = 0;

              for (const guild of guilds) {
                try {
                  const config = await this.client.db.guildConfig.findUnique({ where: { guildId: guild.id } });
                  const isCustomized =
                    config &&
                    !(
                      config.nameplateFontId === 11 &&
                      config.nameplateEffectId === 1 &&
                      config.nameplateColors === '16777215'
                    );

                  if (isCustomized) {
                    skippedCount++;
                    continue;
                  }

                  await this.client.rest.patch(`/guilds/${guild.id}/members/@me` as any, {
                    body: {
                      display_name_font_id: null,
                      display_name_effect_id: null,
                      display_name_colors: null
                    }
                  });
                  updatedCount++;
                } catch {}
              }

              if ((this.client as any).nameplateCache) {
                (this.client as any).nameplateCache.delete(`GLOBAL-${callerId}`);
              }

              await interaction.followUp(
                ephemeralCV2(
                  success(
                    `Global reset complete!\nReset **${updatedCount}** servers.\nSkipped **${skippedCount}** customized servers.`
                  )
                ) as any
              );
            } else {
              await this.client.rest.patch(`/guilds/${interaction.guildId}/members/@me` as any, {
                body: {
                  display_name_font_id: null,
                  display_name_effect_id: null,
                  display_name_colors: null
                }
              });

              await this.client.db.guildConfig.upsert({
                where: { guildId: interaction.guildId! },
                update: {
                  nameplateFontId: 11,
                  nameplateEffectId: 1,
                  nameplateColors: '16777215',
                  nameplateHex: '#FFFFFF'
                },
                create: {
                  guildId: interaction.guildId!,
                  nameplateFontId: 11,
                  nameplateEffectId: 1,
                  nameplateColors: '16777215',
                  nameplateHex: '#FFFFFF'
                }
              });

              if ((this.client as any).nameplateCache) {
                (this.client as any).nameplateCache.delete(`${interaction.guildId}-${callerId}`);
              }

              await interaction.followUp(
                ephemeralCV2(success("Successfully reset the bot's server display style to default!")) as any
              );
            }
          } catch (err: any) {
            await interaction.followUp(
              ephemeralCV2(error(`Failed to reset display style: ${err.message || err}`)) as any
            );
          }
        }
        return;
      }

      if (action === 'help_trigger' || action === 'help') {
        const callerId = parts[3] || parts[2];
        if (callerId && interaction.user.id !== callerId) {
          await interaction.reply(
            ephemeralCV2(error('Only the user who mentioned the bot can use this button.')) as any
          );
          return;
        }
        const ui = buildHelpMenu('Home', this.client, interaction.user.id);
        await interaction.update(cv2(ui) as any);
        return;
      }

      const musicActions = ['pause', 'skip', 'prev', 'rewind', 'forward', 'stop', 'loop', 'shuffle', 'autoplay', 'heart'];
      if (musicActions.includes(action) && !inSameVoiceChannel(interaction as any)) {
        await interaction.reply(
          ephemeralCV2(error('You must be in the same voice channel as me to use this.')) as any
        );
        return;
      }

      const guildPlayer = this.client.guildPlayers.get(interaction.guildId!);
      if (musicActions.includes(action) && !guildPlayer) {
        await interaction.reply(
          ephemeralCV2(error('No music is currently playing in this server.')) as any
        );
        return;
      }

      await interaction.deferUpdate().catch(() => {});

      const activeTrack = guildPlayer?.currentTrack;
      if (guildPlayer && !activeTrack) {
        if (musicActions.includes(action)) {
          return;
        }
      }

      const p = guildPlayer!.player as any;
      const isRiffy = guildPlayer!.isRiffy;

      switch (action) {
        case 'pause': {
          const nextPaused = !p.paused;
          if (isRiffy) {
            p.pause(nextPaused);
          } else {
            await p.setPaused(nextPaused);
          }
          break;
        }

        case 'skip': {
          try {
            if (isRiffy) {
              p.stop();
            } else {
              await p.stopTrack();
            }
          } catch {}
          break;
        }

        case 'prev': {
          const previous = guildPlayer!.queue.previous();
          if (previous) {
            if (isRiffy) {
              if (activeTrack) p.queue.unshift(activeTrack);
              p.queue.unshift(previous);
              p.stop();
            } else {
              if (activeTrack) guildPlayer!.queue.add(activeTrack, 0);
              guildPlayer!.queue.current = previous;
              const encoded = previous.encoded || previous.track;
              if (encoded) await p.playTrack({ track: { encoded } });
            }
          } else {
            await interaction.followUp(ephemeralCV2(error('No previous track found.')) as any);
          }
          break;
        }

        case 'rewind': {
          const targetPos = Math.max(0, (p.position || 0) - 10000);
          if (isRiffy) {
            p.seek(targetPos);
          } else {
            await p.seekTo(targetPos);
          }
          break;
        }

        case 'forward': {
          const targetPos = (p.position || 0) + 10000;
          if (isRiffy) {
            p.seek(targetPos);
          } else {
            await p.seekTo(targetPos);
          }
          break;
        }

        case 'stop': {
          guildPlayer!.isStopped = true;
          const is247 = await this.client.db.vc247.findUnique({ where: { guildId: interaction.guildId! } });
          if (is247) {
            guildPlayer!.queue.clear();
            guildPlayer!.queue.current = null;
            if (isRiffy) {
              p.queue.clear();
              p.stop();
            } else {
              await p.stopTrack();
            }
            await interaction
              .followUp(ephemeralCV2(success('Stopped music and cleared queue.')) as any)
              .catch(() => {});
          } else {
            if (isRiffy) {
              p.destroy();
            } else {
              await this.client.shoukaku?.leaveVoiceChannel(interaction.guildId!);
            }
            this.client.guildPlayers.delete(interaction.guildId!);
            await interaction
              .followUp(ephemeralCV2(success('Stopped music and left channel.')) as any)
              .catch(() => {});
          }
          return;
        }

        case 'loop': {
          const currentLoop = isRiffy ? p.loop || guildPlayer!.loopMode : guildPlayer!.loopMode;
          let nextLoop: 'none' | 'track' | 'queue' = 'none';
          if (currentLoop === 'none') nextLoop = 'track';
          else if (currentLoop === 'track') nextLoop = 'queue';
          else nextLoop = 'none';

          guildPlayer!.setLoop(nextLoop);
          break;
        }

        case 'shuffle': {
          if (isRiffy) {
            p.queue.shuffle();
          } else {
            guildPlayer!.queue.shuffle();
          }
          break;
        }

        case 'autoplay': {
          guildPlayer!.autoplay = !guildPlayer!.autoplay;
          break;
        }

        case 'heart': {
          const track = guildPlayer?.currentTrack;
          if (track) {
            const info = track.info || track;
            const uri = info.uri || track.uri;
            const title = info.title || track.title || 'Unknown Title';
            const author = info.author || track.author || 'Unknown';
            const duration = info.length || track.length || 0;
            const source = info.sourceName || track.sourceName || 'unknown';

            if (uri) {
              try {
                const existing = await this.client.db.likedTrack.findFirst({
                  where: { userId: interaction.user.id, uri }
                });
                if (!existing) {
                  await this.client.db.likedTrack.create({
                    data: {
                      userId: interaction.user.id,
                      title,
                      uri,
                      author,
                      duration,
                      source
                    }
                  });
                }
              } catch (e) {
                console.error(e);
              }
            }
          }
          await interaction.followUp(
            ephemeralCV2(success(`Added to your liked songs! ${emojis.music.like}`)) as any
          );
          return;
        }

        default:
          break;
      }

      if (guildPlayer && guildPlayer.currentTrack) {
        const isCurrentlyPlaying = action === 'pause' ? !p.paused : guildPlayer.isPlaying;
        const ui = buildPlayerUI(
          guildPlayer.guildId,
          guildPlayer.currentTrack,
          guildPlayer.position,
          isCurrentlyPlaying,
          guildPlayer.numericLoopMode,
          guildPlayer.queueLength,
          guildPlayer.currentVolume,
          guildPlayer.autoplay
        );

        if (guildPlayer.playerMessageId) {
          const targetChannelId = guildPlayer.textChannelId || p.textChannel || p.textId;
          const channel = targetChannelId
            ? (this.client.channels.cache.get(targetChannelId) as any)
            : null;
          if (channel) {
            const msg = await channel.messages.fetch(guildPlayer.playerMessageId).catch(() => null);
            if (msg) {
              const currentUI = cv2(ui) as any;
              await msg.edit(currentUI).catch(() => null);
            }
          }
        }
      }
    } catch (error) {
      console.error(error);
    }
  }

  public async handleSelectMenu(interaction: StringSelectMenuInteraction) {
    const customPrefix = 'CreoX';
    if (!interaction.customId.startsWith(`${customPrefix}:`)) return;

    try {
      const parts = interaction.customId.split(':');
      const action = parts[1];

      if (action === 'search_select') {
        const searchId = parts[2];
        const tracks = this.client.cache.get<any[]>(searchId);
        if (!tracks || tracks.length === 0) {
          await interaction.reply(
            ephemeralCV2(error('This search menu has expired. Please run `/search` again.')) as any
          );
          return;
        }

        const idx = parseInt(interaction.values[0], 10);
        const selectedTrack = tracks[idx];
        if (!selectedTrack) {
          await interaction.reply(ephemeralCV2(error('Invalid track selection.')) as any);
          return;
        }

        const guildId = interaction.guildId!;
        const guildPlayer = this.client.guildPlayers.get(guildId);
        if (!guildPlayer) {
          await interaction.reply(
            ephemeralCV2(error('No active music session found. Please join a voice channel first.')) as any
          );
          return;
        }

        const title = selectedTrack.info?.title || selectedTrack.title || 'Unknown Track';
        const p = guildPlayer.player as any;

        if (guildPlayer.isRiffy) {
          p.queue.add(selectedTrack);
          await interaction.update(cv2(success(`Added **${title}** to the queue.`)) as any);
          if (!p.playing && !p.paused) {
            await p.play();
          } else {
            await guildPlayer.resendPanel(this.client);
          }
        } else {
          if (!p.track) {
            guildPlayer.queue.current = selectedTrack;
            await interaction.update(cv2(success(`Added **${title}** to the queue.`)) as any);
            await p.playTrack({ track: { encoded: selectedTrack.encoded || selectedTrack.track } });
          } else {
            guildPlayer.queue.add(selectedTrack);
            await interaction.update(cv2(success(`Added **${title}** to the queue.`)) as any);
            await guildPlayer.resendPanel(this.client);
          }
        }
        return;
      }

      if (action === 'filter_select' || action === 'filterSet') {
        if (!inSameVoiceChannel(interaction as any)) {
          await interaction.reply(
            ephemeralCV2(error('You must be in the same voice channel as me to use this.')) as any
          );
          return;
        }

        const guildPlayer = this.client.guildPlayers.get(interaction.guildId!);
        if (!guildPlayer) {
          await interaction.reply(
            ephemeralCV2(error('No music player is currently active in this server.')) as any
          );
          return;
        }

        const filter = interaction.values[0];
        guildPlayer.filters.applyPreset(filter);
        await interaction.reply(ephemeralCV2(success(`Filter \`${filter}\` applied.`)) as any);
        return;
      }

      if (action === 'help_select') {
        const callerId = parts[2];
        if (callerId && interaction.user.id !== callerId) {
          await interaction.reply({ content: 'You cannot use this dropdown.', ephemeral: true });
          return;
        }
        const category = interaction.values[0];
        const ui = buildHelpMenu(category, this.client, callerId);
        await interaction.update(cv2(ui) as any);
        return;
      }

      if (action === 'engine_select') {
        const callerId = parts[2];
        if (callerId && interaction.user.id !== callerId) {
          await interaction.reply(ephemeralCV2(error('You cannot use this dropdown.')) as any);
          return;
        }
        const selectedEngine = interaction.values[0];

        await this.client.db.userConfig.upsert({
          where: { userId: callerId },
          update: { searchEngine: selectedEngine },
          create: { userId: callerId, searchEngine: selectedEngine }
        });

        const engines: Record<string, string> = {
          ytsearch: 'YouTube',
          spsearch: 'Spotify',
          scsearch: 'SoundCloud',
          dzsearch: 'Deezer',
          jssearch: 'JioSaavn'
        };

        const engineName = engines[selectedEngine] || selectedEngine;
        await interaction.update(
          cv2(success(`Your default search engine is now set to **${engineName}**.`)) as any
        );
        return;
      }

      if (action === 'np_duration') {
        const targetUserId = parts[2];
        const days = parseInt(interaction.values[0]);
        let expiresAt: Date | null = null;

        if (days > 0) {
          expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
        }

        await this.client.db.noPrefixUser.upsert({
          where: { userId: targetUserId },
          update: { expiresAt },
          create: { userId: targetUserId, expiresAt }
        });

        const timeStr = expiresAt ? `until <t:${Math.floor(expiresAt.getTime() / 1000)}:f>` : 'Lifetime';

        try {
          const targetUser = await this.client.users.fetch(targetUserId);
          Logger.logNP('Added/Updated', targetUser, `Granted No-Prefix access ${timeStr}`);
        } catch {}

        await interaction.update(
          cv2(
            container(`Successfully granted No-Prefix access to <@${targetUserId}> (${timeStr}).`, {
              title: 'Zeta Music Owner',
              color: 'success'
            })
          ) as any
        );
        return;
      }

      if (action === 'premium_duration') {
        const targetUserId = parts[2];
        const days = parseInt(interaction.values[0]);
        let expiresAt: Date | null = null;

        if (days > 0) {
          expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
        }

        await this.client.db.premiumUser.upsert({
          where: { userId: targetUserId },
          update: { expiresAt },
          create: { userId: targetUserId, expiresAt }
        });

        const timeStr = expiresAt ? `until <t:${Math.floor(expiresAt.getTime() / 1000)}:f>` : 'Lifetime';

        try {
          const targetUser = await this.client.users.fetch(targetUserId);
          Logger.logPremium('Added/Updated', targetUser, `Granted Premium access ${timeStr}`);
        } catch {}

        await interaction.update(
          cv2(
            container(`Successfully granted Premium access to <@${targetUserId}> (${timeStr}).`, {
              title: 'Zeta Music Premium',
              color: 'success'
            })
          ) as any
        );
        return;
      }

      if (action === 'np' || action === 'gnp') {
        const subAction = parts[2];
        const fontId = parseInt(parts[3]);
        const effectId = parseInt(parts[4]);
        const colorId = parseInt(parts[5]);
        const callerId = parts[6];

        if (interaction.user.id !== callerId) {
          return interaction.reply(
            ephemeralCV2(
              container('Only the command author can interact with this menu.', {
                title: 'Nameplate Customizer',
                color: 'error'
              })
            ) as any
          );
        }

        const isGlobal = action === 'gnp';
        const buildUI = isGlobal ? buildGlobalNameplateUI : buildNameplateUI;
        const cachePrefix = isGlobal ? 'GLOBAL' : interaction.guildId;

        if (subAction === 'set_font') {
          const value = parseInt(interaction.values[0]);
          const ui = await buildUI(this.client, value, effectId, colorId, callerId, 'main', interaction.guildId || undefined);
          await interaction.update(cv2(ui) as any);
        } else if (subAction === 'set_style') {
          const value = parseInt(interaction.values[0]);
          if (value !== 2) {
            const cached = (this.client as any).nameplateCache?.get(`${cachePrefix}-${callerId}`);
            if (cached) {
              if (cached.hexColors && cached.hexColors.length > 1) {
                cached.hexColors = [cached.hexColors[0]];
              }
              if (cached.decColors && cached.decColors.length > 1) {
                cached.decColors = [cached.decColors[0]];
              }
            }
          }
          const ui = await buildUI(this.client, fontId, value, colorId, callerId, 'main', interaction.guildId || undefined);
          await interaction.update(cv2(ui) as any);
        } else if (subAction === 'set_color') {
          if (interaction.values[0] === 'custom') {
            const modal = new ModalBuilder()
              .setCustomId(`${customPrefix}:np:modal_submit:${fontId}:${effectId}:999:${callerId}`)
              .setTitle('Custom Color (Hex Code)');

            const textInput1 = new TextInputBuilder()
              .setCustomId('hex_color_1')
              .setLabel(effectId === 2 ? 'First Hex Color (e.g. #FF0000)' : 'Hex Color (e.g. #FF0000)')
              .setPlaceholder('#FF0000')
              .setStyle(TextInputStyle.Short)
              .setRequired(true);

            const rows = [new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(textInput1)];

            if (effectId === 2) {
              const textInput2 = new TextInputBuilder()
                .setCustomId('hex_color_2')
                .setLabel('Second Hex Color (e.g. #00FF00)')
                .setPlaceholder('#00FF00')
                .setStyle(TextInputStyle.Short)
                .setRequired(true);
              rows.push(new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(textInput2));
            }

            modal.addComponents(...rows);
            return interaction.showModal(modal);
          } else {
            const value = parseInt(interaction.values[0]);
            const ui = await buildUI(this.client, fontId, effectId, value, callerId, 'main', interaction.guildId || undefined);
            await interaction.update(cv2(ui) as any);
          }
        } else if (subAction === 'set_color_grad1' || subAction === 'set_color_grad2') {
          if (interaction.values[0] === 'custom') {
            const modal = new ModalBuilder()
              .setCustomId(`${customPrefix}:np:modal_submit:${fontId}:${effectId}:999:${callerId}`)
              .setTitle('Custom Color (Hex Code)');

            const textInput1 = new TextInputBuilder()
              .setCustomId('hex_color_1')
              .setLabel('First Hex Color (e.g. #FF0000)')
              .setPlaceholder('#FF0000')
              .setStyle(TextInputStyle.Short)
              .setRequired(true);

            const rows = [new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(textInput1)];

            if (effectId === 2) {
              const textInput2 = new TextInputBuilder()
                .setCustomId('hex_color_2')
                .setLabel('Second Hex Color (e.g. #00FF00)')
                .setPlaceholder('#00FF00')
                .setStyle(TextInputStyle.Short)
                .setRequired(true);
              rows.push(new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(textInput2));
            }

            modal.addComponents(...rows);
            return interaction.showModal(modal);
          } else {
            const predefinedId = parseInt(interaction.values[0]);
            const selectedColors = COLORS[predefinedId]?.colors || [16777215];
            const selectedDec = selectedColors[0];
            const selectedHex = '#' + selectedDec.toString(16).padStart(6, '0').toUpperCase();

            if (!(this.client as any).nameplateCache) {
              (this.client as any).nameplateCache = new Map();
            }

            let cached = (this.client as any).nameplateCache.get(`${cachePrefix}-${callerId}`);
            if (!cached) {
              cached = {
                hexColors: ['#FFFFFF', '#FFFFFF'],
                decColors: [16777215, 16777215]
              };
            }

            if (subAction === 'set_color_grad1') {
              cached.decColors[0] = selectedDec;
              cached.hexColors[0] = selectedHex;
            } else {
              cached.decColors[1] = selectedDec;
              cached.hexColors[1] = selectedHex;
            }

            (this.client as any).nameplateCache.set(`${cachePrefix}-${callerId}`, cached);

            const ui = await buildUI(this.client, fontId, effectId, 999, callerId, 'color', interaction.guildId || undefined);
            await interaction.update(cv2(ui) as any);
          }
        }
        return;
      }

      if (action === 'stats_select') {
        const callerId = parts[2];
        if (callerId && interaction.user.id !== callerId) {
          await interaction.reply({ content: 'You cannot use this dropdown.', ephemeral: true });
          return;
        }
        const choice = interaction.values[0];
        let content = '';
        let title = '';
        const dot = emojis.general.dot;

        if (choice === 'music') {
          const statsUI = buildMusicNodeStatsUI(this.client, callerId, 'all');
          await interaction.update(cv2(statsUI) as any);
          return;
        }

        if (choice === 'general') {
          title = `${emojis.general.stats} General Statistics`;
          const uptime = process.uptime();
          const d = Math.floor(uptime / (3600 * 24));
          const h = Math.floor((uptime % (3600 * 24)) / 3600);
          const m = Math.floor((uptime % 3600) / 60);
          const uptimeStr = `${d > 0 ? `${d}d ` : ''}${h > 0 ? `${h}h ` : ''}${m}m`;

          content =
            `${dot} **Total Guilds:** \`${this.client.guilds.cache.size}\`\n` +
            `${dot} **Total Users:** \`${this.client.guilds.cache.reduce((a: number, b: any) => a + b.memberCount, 0)}\`\n` +
            `${dot} **Shard ID:** \`#${interaction.guild?.shardId ?? 0}\`\n` +
            `${dot} **Uptime:** \`${uptimeStr}\`\n` +
            `${dot} **Gateway Ping:** \`${this.client.ws.ping}ms\``;
        } else if (choice === 'system') {
          title = `${emojis.general.system} System Statistics`;
          const mem = process.memoryUsage();
          content =
            `${dot} **Audio Engine:** \`${this.client.isLowMemoryMode ? 'Riffy (Low Memory Mode)' : 'Shoukaku (Backup)'}\`\n` +
            `${dot} **Node.js Version:** \`${process.version}\`\n` +
            `${dot} **Operating System:** \`${process.platform === 'linux' ? 'Linux' : process.platform === 'win32' ? 'Windows' : process.platform}\`\n` +
            `${dot} **Memory Usage:** \`${(mem.heapUsed / 1024 / 1024).toFixed(2)} MB / ${(mem.heapTotal / 1024 / 1024).toFixed(2)} MB\`\n` +
            `${dot} **CPU Arch:** \`${process.arch}\``;
        } else if (choice === 'team') {
          title = `${emojis.general.team} Development Team`;
          content =
            `${dot} **Lead Developer:** \`lingneisandev\`\n` +
            `${dot} **Contributors:** \`hololive_development_team\`\n` +
            `${dot} **Support Server:** [Click Here](https://discord.gg/VMbqMG7nUq)`;
        } else if (choice === 'ping') {
          title = `${emojis.general.ping} Latency Statistics`;
          content = `${dot} **Gateway Ping:** \`${this.client.ws.ping}ms\``;
        }

        const botName = this.client.user?.username || 'Bot';
        const statsUI = new ContainerBuilder().addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            `# ${title}\n\n${content}\n\n-# ${botName} • Ultimate Bot Music By Hololive Development`
          )
        );

        const select = new StringSelectMenuBuilder()
          .setCustomId(`${customPrefix}:stats_select:${callerId}`)
          .setPlaceholder('Select statistic category...')
          .addOptions([
            { label: 'General Stats', description: 'Servers, Users, Shards', emoji: emojis.general.stats, value: 'general', default: choice === 'general' },
            { label: 'Team Info', description: 'Owner and Developer info', emoji: emojis.general.team, value: 'team', default: choice === 'team' },
            { label: 'System Info', description: 'DB, RAM, CPU', emoji: emojis.general.system, value: 'system', default: choice === 'system' },
            { label: 'Ping', description: 'Database & Websocket Latency', emoji: emojis.general.ping, value: 'ping', default: choice === 'ping' },
            { label: 'Music Node', description: 'Lavalink Node status', emoji: emojis.general.music, value: 'music', default: false }
          ]);

        statsUI.addActionRowComponents(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select) as any);
        await interaction.update(cv2(statsUI) as any);
        return;
      }

      if (action === 'stats_node_select') {
        const callerId = parts[2];
        if (callerId && interaction.user.id !== callerId) {
          await interaction.reply({ content: 'You cannot use this dropdown.', ephemeral: true });
          return;
        }
        const selectedNode = interaction.values[0] || 'all';
        const statsUI = buildMusicNodeStatsUI(this.client, callerId, selectedNode);
        await interaction.update(cv2(statsUI) as any);
        return;
      }
    } catch (error) {
      console.error(error);
    }
  }

  public async handleModalSubmit(interaction: ModalSubmitInteraction) {
    const customPrefix = 'CreoX';
    if (!interaction.customId.startsWith(`${customPrefix}:`)) return;

    try {
      const parts = interaction.customId.split(':');
      const action = parts[1];

      if (action === 'np' || action === 'gnp') {
        const subAction = parts[2];
        const fontId = parseInt(parts[3]);
        const effectId = parseInt(parts[4]);
        const colorId = parseInt(parts[5]);
        const callerId = parts[6];

        if (interaction.user.id !== callerId) {
          return interaction.reply(
            ephemeralCV2(
              container('Only the command author can interact with this menu.', {
                title: 'Nameplate Customizer',
                color: 'error'
              })
            ) as any
          );
        }

        const isGlobal = action === 'gnp';
        const buildUI = isGlobal ? buildGlobalNameplateUI : buildNameplateUI;
        const cachePrefix = isGlobal ? 'GLOBAL' : interaction.guildId;

        if (subAction === 'modal_submit') {
          const val1 = interaction.fields.getTextInputValue('hex_color_1').trim();
          let val2 = '';
          try {
            val2 = interaction.fields.getTextInputValue('hex_color_2').trim();
          } catch {}

          const parseHex = (hex: string): number | null => {
            const cleaned = hex.replace(/^#/, '');
            if (!/^[0-9A-Fa-f]{6}$/.test(cleaned)) return null;
            return parseInt(cleaned, 16);
          };

          const dec1 = parseHex(val1);
          const dec2 = val2 ? parseHex(val2) : null;

          if (dec1 === null || (effectId === 2 && dec2 === null)) {
            return interaction.reply({
              content: 'Invalid hex color code(s) entered. Please use standard 6-character hex codes (e.g., #FF0000).',
              ephemeral: true
            });
          }

          if (!(this.client as any).nameplateCache) {
            (this.client as any).nameplateCache = new Map();
          }
          const hexColors = [val1];
          const decColors = [dec1];
          if (effectId === 2 && val2 && dec2 !== null) {
            hexColors.push(val2);
            decColors.push(dec2);
          }
          (this.client as any).nameplateCache.set(`${cachePrefix}-${callerId}`, { hexColors, decColors });

          const ui = await buildUI(this.client, fontId, effectId, 999, callerId, 'main', interaction.guildId || undefined);
          if ((interaction as any).update) {
            await (interaction as any).update(cv2(ui) as any);
          } else {
            await interaction.reply(cv2(ui) as any);
          }
        }
      }
    } catch (err) {
      console.error(err);
    }
  }
}
