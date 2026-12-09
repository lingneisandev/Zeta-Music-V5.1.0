import { SlashCommandBuilder, ChatInputCommandInteraction, PermissionsBitField, ChannelType, VoiceChannel } from 'discord.js';
import { CreoClient } from '../../bot';
import { container, error, cv2 } from '../../ui/containers';
import { GuildPlayer } from '../../managers/PlayerManager';

export default {
  data: new SlashCommandBuilder()
    .setName('247')
    .setDescription('Manage 24/7 Voice Channel mode (Premium Only).')
    .addSubcommand((s) =>
      s
        .setName('activate')
        .setDescription('Activate 24/7 mode in your current voice channel')
    )
    .addSubcommand((s) =>
      s
        .setName('deactivate')
        .setDescription('Deactivate 24/7 mode for this server')
    )
    .addSubcommand((s) =>
      s
        .setName('list')
        .setDescription('List all active 24/7 channels (Bot Admin Only)')
    )
    .addSubcommand((s) =>
      s
        .setName('remove')
        .setDescription('Remove a 24/7 channel globally (Bot Admin Only)')
        .addStringOption((o) =>
          o.setName('channel_id').setDescription('Channel ID').setRequired(true)
        )
    ),
  category: 'premium',
  aliases: ['247', '24/7'],

  async prefixExecute(client: CreoClient, message: any, args: string[]) {
    const sub = args[0]?.toLowerCase();

    if (sub === 'activate') {
      await this.activate(client, message);
    } else if (sub === 'deactivate') {
      await this.deactivate(client, message);
    } else if (sub === 'list') {
      await this.list(client, message);
    } else if (sub === 'remove') {
      await this.remove(client, message, args[1]);
    } else {
      let prefix = process.env.PREFIX || '/';
      try {
        const gConf = await client.db.guildConfig.findUnique({
          where: { guildId: message.guildId! },
        });
        if (gConf && gConf.prefix) prefix = gConf.prefix;
      } catch {}
      await message.reply(
        cv2(
          container(
            `Usage: \`${prefix}247 activate\` or \`${prefix}247 deactivate\``,
            { title: 'Zeta Music Premium', color: 'default' }
          )
        ) as any
      );
    }
  },

  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'activate') {
      await this.activate(client, interaction);
    } else if (sub === 'deactivate') {
      await this.deactivate(client, interaction);
    } else if (sub === 'list') {
      await this.list(client, interaction);
    } else if (sub === 'remove') {
      await this.remove(
        client,
        interaction,
        interaction.options.getString('channel_id', true)
      );
    }
  },

  async activate(client: CreoClient, context: any) {
    const isInteraction = !!context.isCommand;
    const reply = (content: any) =>
      isInteraction ? context.reply(content) : context.reply(content);
    const authorId = isInteraction ? context.user.id : context.author.id;

    const isPremium = await client.db.premiumUser.findUnique({
      where: { userId: authorId },
    });
    const ownerIds =
      process.env.OWNER_ID?.split(',').map((id) => id.trim()) || [];
    if (!isPremium && !ownerIds.includes(authorId)) {
      return reply(
        cv2(
          container('This command is exclusively for Premium Users.', {
            title: 'Zeta Music Premium',
            color: 'error',
          })
        ) as any
      );
    }

    const member =
      context.member ||
      (await context.guild.members.fetch(authorId).catch(() => null));
    if (!member || !member.voice.channel) {
      return reply(
        cv2(
          container('You must be in a voice channel to activate 24/7 mode.', {
            title: 'Zeta Music 24/7',
            color: 'error',
          })
        ) as any
      );
    }

    const guildId = context.guildId!;
    const channel = member.voice.channel as VoiceChannel;

    try {
      await client.db.vc247.upsert({
        where: { guildId },
        update: { channelId: channel.id },
        create: { guildId, channelId: channel.id },
      });

      let guildPlayer = client.guildPlayers.get(guildId);

      // ========================================================
      // ENGINE 1: RIFFY (Low Memory Mode / Utama)
      // ========================================================
      if (client.isLowMemoryMode && client.riffy) {
        let player = client.riffy.players.get(guildId);
        if (!player) {
          player = client.riffy.createConnection({
            guildId,
            voiceChannel: channel.id,
            textChannel: context.channelId,
            deaf: true,
          });
        } else if (player.voiceChannel !== channel.id) {
          player.setVoiceChannel(channel.id);
        }

        if (!guildPlayer) {
          guildPlayer = new GuildPlayer(player, guildId, true);
          client.guildPlayers.set(guildId, guildPlayer);
        }
        guildPlayer.player = player;
        guildPlayer.textChannelId = context.channelId;
      }

      // ========================================================
      // ENGINE 2: SHOUKAKU (Backup Wrapper Manual)
      // ========================================================
      else if (client.shoukaku) {
        const existingConn = client.shoukaku.connections.get(guildId);
        let player = client.shoukaku.players.get(guildId);
        let isNewPlayer = false;

        if (!player || !existingConn) {
          player = await client.shoukaku.joinVoiceChannel({
            guildId,
            channelId: channel.id,
            shardId: context.guild?.shardId ?? 0,
            deaf: true,
          });
          isNewPlayer = true;
        } else if (existingConn.channelId !== channel.id) {
          await client.shoukaku.leaveVoiceChannel(guildId);
          player = await client.shoukaku.joinVoiceChannel({
            guildId,
            channelId: channel.id,
            shardId: context.guild?.shardId ?? 0,
            deaf: true,
          });
          isNewPlayer = true;
        }

        if (!guildPlayer) {
          guildPlayer = new GuildPlayer(player, guildId, false);
          client.guildPlayers.set(guildId, guildPlayer);
        }
        guildPlayer.player = player;
        guildPlayer.textChannelId = context.channelId;

        if (isNewPlayer) {
          const trackStartEvt = require('../../events/music/trackStart').default;
          const trackEndEvt = require('../../events/music/trackEnd').default;
          const queueEndEvt = require('../../events/music/trackEmpty').default;
          const trackErrorEvt = require('../../events/music/trackException').default;

          player.on('start', async () => {
            await trackStartEvt.execute(
              player,
              guildPlayer!.queue.current,
              client
            );
          });

          player.on('end', async (data: any) => {
            const finishedTrack = guildPlayer!.queue.current;
            await trackEndEvt.execute(player, finishedTrack, client);
            if (guildPlayer!.isStopped || data?.reason === 'replaced') return;

            if (guildPlayer!.loopMode === 'track' && finishedTrack) {
              guildPlayer!.queue.current = finishedTrack;
              const encoded = finishedTrack.encoded || finishedTrack.track;
              if (encoded) await player!.playTrack({ track: { encoded } });
              return;
            }
            if (guildPlayer!.loopMode === 'queue' && finishedTrack) {
              guildPlayer!.queue.add(finishedTrack);
            }
            const nextTrack = guildPlayer!.queue.shift();
            if (nextTrack) {
              guildPlayer!.queue.current = nextTrack;
              const encoded = nextTrack.encoded || nextTrack.track;
              if (encoded) await player!.playTrack({ track: { encoded } });
            } else {
              await queueEndEvt.execute(player, client);
            }
          });

          player.on('exception', async (data: any) => {
            await trackErrorEvt.execute(
              player,
              guildPlayer!.queue.current,
              data,
              client
            );
          });
        }
      }

      await reply(
        cv2(
          container(
            `24/7 mode activated in **${channel.name}**. The bot will stay in this channel permanently.`,
            { title: 'Zeta Music 24/7', color: 'success' }
          )
        ) as any
      );
    } catch (e: any) {
      await reply(
        cv2(
          container(`Failed to join voice channel: \`${e.message}\``, {
            title: 'Zeta Music 24/7',
            color: 'error',
          })
        ) as any
      );
    }
  },

  async deactivate(client: CreoClient, context: any) {
    const isInteraction = !!context.isCommand;
    const reply = (content: any) =>
      isInteraction ? context.reply(content) : context.reply(content);
    const authorId = isInteraction ? context.user.id : context.author.id;

    const isPremium = await client.db.premiumUser.findUnique({
      where: { userId: authorId },
    });
    const ownerIds =
      process.env.OWNER_ID?.split(',').map((id) => id.trim()) || [];
    if (!isPremium && !ownerIds.includes(authorId)) {
      return reply(
        cv2(
          container('This command is exclusively for Premium Users.', {
            title: 'Zeta Music Premium',
            color: 'error',
          })
        ) as any
      );
    }

    const guildId = context.guildId!;
    const data = await client.db.vc247.findUnique({ where: { guildId } });
    if (!data) {
      return reply(
        cv2(
          container('24/7 mode is not active in this server.', {
            title: 'Zeta Music 24/7',
            color: 'error',
          })
        ) as any
      );
    }

    await client.db.vc247.delete({ where: { guildId } });

    if (client.isLowMemoryMode && client.riffy) {
      const player = client.riffy.players.get(guildId);
      try {
        player?.destroy();
      } catch {}
    } else if (client.shoukaku) {
      try {
        await client.shoukaku.leaveVoiceChannel(guildId);
      } catch {}
    }
    client.guildPlayers.delete(guildId);

    await reply(
      cv2(
        container('24/7 mode deactivated. The bot has left the voice channel.', {
          title: 'Zeta Music 24/7',
          color: 'success',
        })
      ) as any
    );
  },

  async list(client: CreoClient, context: any) {
    const isInteraction = !!context.isCommand;
    const reply = (content: any) =>
      isInteraction ? context.reply(content) : context.reply(content);
    const authorId = isInteraction ? context.user.id : context.author.id;

    const isAdmin = await client.db.adminUser.findUnique({
      where: { userId: authorId },
    });
    const ownerIds =
      process.env.OWNER_ID?.split(',').map((id) => id.trim()) || [];
    if (!isAdmin && !ownerIds.includes(authorId)) {
      return reply(
        cv2(
          container(
            'This command is exclusively for Bot Admins and the Bot Owner.',
            { title: 'Zeta Music 24/7', color: 'error' }
          )
        ) as any
      );
    }

    const vcs = await client.db.vc247.findMany();
    if (vcs.length === 0) {
      return reply(
        cv2(
          container('No active 24/7 channels found.', {
            title: 'Zeta Music 24/7',
            color: 'error',
          })
        ) as any
      );
    }

    const content = vcs
      .map((v) => `• <#${v.channelId}> in Guild \`${v.guildId}\``)
      .join('\n');
    await reply(
      cv2(
        container(content, {
          title: 'Active 24/7 Channels',
          color: 'default',
        })
      ) as any
    );
  },

  async remove(client: CreoClient, context: any, channelId: string) {
    const isInteraction = !!context.isCommand;
    const reply = (content: any) =>
      isInteraction ? context.reply(content) : context.reply(content);
    const authorId = isInteraction ? context.user.id : context.author.id;

    const isAdmin = await client.db.adminUser.findUnique({
      where: { userId: authorId },
    });
    const ownerIds =
      process.env.OWNER_ID?.split(',').map((id) => id.trim()) || [];
    if (!isAdmin && !ownerIds.includes(authorId)) {
      return reply(
        cv2(
          container(
            'This command is exclusively for Bot Admins and the Bot Owner.',
            { title: 'Zeta Music 24/7', color: 'error' }
          )
        ) as any
      );
    }

    const vc = await client.db.vc247.findFirst({ where: { channelId } });
    if (!vc) {
      return reply(
        cv2(
          container('That channel ID is not in the active 24/7 list.', {
            title: 'Zeta Music 24/7',
            color: 'error',
          })
        ) as any
      );
    }

    await client.db.vc247.delete({ where: { guildId: vc.guildId } });

    if (client.isLowMemoryMode && client.riffy) {
      const player = client.riffy.players.get(vc.guildId);
      try {
        player?.destroy();
      } catch {}
    } else if (client.shoukaku) {
      try {
        await client.shoukaku.leaveVoiceChannel(vc.guildId);
      } catch {}
    }
    client.guildPlayers.delete(vc.guildId);

    await reply(
      cv2(
        container(
          `Removed 24/7 mode from DB and disconnected channel \`${channelId}\`.`,
          { title: 'Zeta Music 24/7', color: 'success' }
        )
      ) as any
    );
  },
};
