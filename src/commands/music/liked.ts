import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { CreoClient } from '../../bot';
import { container, cv2 } from '../../ui/containers';
import { GuildPlayer } from '../../managers/PlayerManager';
import emojis from '../../utils/emojis';

export default {
  data: new SlashCommandBuilder()
    .setName('liked')
    .setDescription('View and play your liked songs.')
    .addSubcommand(s => s.setName('list').setDescription('List your liked songs'))
    .addSubcommand(s => s.setName('play').setDescription('Play all your liked songs')),
  category: 'music',
  aliases: ['likedsongs', 'liked'],

  async prefixExecute(client: CreoClient, message: any, args: string[]) {
    const sub = args[0]?.toLowerCase() || 'list';
    if (sub === 'play') {
      await this.play(client, message);
    } else {
      await this.list(client, message);
    }
  },

  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    const sub = interaction.options.getSubcommand() || 'list';
    if (sub === 'play') {
      await this.play(client, interaction);
    } else {
      await this.list(client, interaction);
    }
  },

  async list(client: CreoClient, context: any) {
    const isInteraction = !!context.isCommand;
    const reply = (content: any) => isInteraction ? context.reply(content) : context.reply(content);
    const authorId = isInteraction ? context.user.id : context.author.id;

    try {
      const liked = await client.db.likedTrack.findMany({ where: { userId: authorId }, orderBy: { addedAt: 'desc' } });
      if (liked.length === 0) {
        return reply(cv2(container('You have no liked songs yet.', { title: 'Zeta Music Liked Songs', color: 'default' })) as any);
      }

      const content = liked.slice(0, 15).map((t: any, i: number) => `**${i + 1}.** [${t.title}](${t.uri})`).join('\n');
      const footer = liked.length > 15 ? `\n\n*...and ${liked.length - 15} more tracks*` : '';
      await reply(cv2(container(content + footer, { title: `# ${emojis.general.music} Your Liked Songs`, color: 'default', footer: 'Zeta Music - The Beyond in Hololive Development' })) as any);
    } catch (e: any) {
      await reply(cv2(container(`Error: ${e.message}`, { title: 'Zeta Music Liked Songs', color: 'error' })) as any);
    }
  },

  async play(client: CreoClient, context: any) {
    const isInteraction = !!context.isCommand;
    const reply = (content: any) => isInteraction ? context.reply(content) : context.reply(content);
    const authorId = isInteraction ? context.user.id : context.author.id;
    const requester = isInteraction ? context.user : context.author;

    const member = context.member || await context.guild.members.fetch(authorId).catch(() => null);
    if (!member || !member.voice.channel) {
      return reply(cv2(container('You must be in a voice channel to play music.', { title: 'Zeta Music Liked Songs', color: 'error' })) as any);
    }

    try {
      const liked = await client.db.likedTrack.findMany({ where: { userId: authorId }, orderBy: { addedAt: 'asc' } });
      if (liked.length === 0) {
        return reply(cv2(container('You have no liked songs to play.', { title: 'Zeta Music Liked Songs', color: 'error' })) as any);
      }

      const guildId = context.guildId!;
      const m = await (isInteraction ? context.reply({ content: `${emojis.general.loading} Loading your liked songs...`, fetchReply: true }) : context.reply(`${emojis.general.loading} Loading your liked songs...`));

      let loaded = 0;

      if (client.isLowMemoryMode && client.riffy) {
        let player = client.riffy.players.get(guildId);
        if (!player) {
          player = client.riffy.createConnection({
            guildId,
            voiceChannel: member.voice.channel.id,
            textChannel: context.channelId!,
            deaf: true,
          });
        }

        let guildPlayer = client.guildPlayers.get(guildId);
        if (!guildPlayer) {
          guildPlayer = new GuildPlayer(player, guildId, true);
          client.guildPlayers.set(guildId, guildPlayer);
        }
        guildPlayer.player = player;
        guildPlayer.textChannelId = context.channelId!;
        guildPlayer.isStopped = false;

        for (const track of liked) {
          const res = await client.riffy.resolve({ query: track.uri, requester }).catch(() => null);
          if (res?.tracks?.length) {
            const t = res.tracks[0];
            t.info.requester = requester;
            player.queue.add(t);
            loaded++;
          }
        }

        if (!player.playing && !player.paused && loaded > 0) {
          await player.play();
        }
      } else if (client.shoukaku) {
        let player = client.shoukaku.players.get(guildId);
        let isNewPlayer = false;
        if (!player) {
          player = await client.shoukaku.joinVoiceChannel({
            guildId,
            channelId: member.voice.channel.id,
            shardId: context.guild?.shardId ?? 0,
            deaf: true,
          });
          isNewPlayer = true;
        }

        let guildPlayer = client.guildPlayers.get(guildId);
        if (!guildPlayer) {
          guildPlayer = new GuildPlayer(player, guildId, false);
          client.guildPlayers.set(guildId, guildPlayer);
        }
        guildPlayer.player = player;
        guildPlayer.textChannelId = context.channelId!;
        guildPlayer.isStopped = false;

        if (isNewPlayer) {
          const trackStartEvt = require('../../events/music/trackStart').default;
          const trackEndEvt = require('../../events/music/trackEnd').default;
          const queueEndEvt = require('../../events/music/trackEmpty').default;
          const trackErrorEvt = require('../../events/music/trackException').default;

          player.on('start', async () => {
            await trackStartEvt.execute(player, guildPlayer!.queue.current, client);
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
            await trackErrorEvt.execute(player, guildPlayer!.queue.current, data, client);
          });
        }

        for (const track of liked) {
          const res: any = await player.node.rest.resolve(track.uri).catch(() => null);
          let resolved: any = null;
          if (res?.loadType === 'track') resolved = res.data;
          else if (res?.loadType === 'search' && res.data?.length) resolved = res.data[0];

          if (resolved) {
            resolved.requester = requester;
            guildPlayer.queue.add(resolved);
            loaded++;
          }
        }

        if (!player.track && loaded > 0) {
          const first = guildPlayer.queue.shift()!;
          guildPlayer.queue.current = first;
          await player.playTrack({ track: { encoded: first.encoded || first.track! } });
        }
      }

      const successMsg = cv2(container(`Added **${loaded}** liked songs to the queue!`, { title: 'Zeta Music Liked Songs', color: 'success' }));
      if (isInteraction) {
        await context.editReply(successMsg as any);
      } else {
        if (m) await m.delete().catch(() => {});
        await context.reply(successMsg as any);
      }
    } catch (e: any) {
      await reply(cv2(container(`Error playing liked songs: ${e.message}`, { title: 'Zeta Music Liked Songs', color: 'error' })) as any);
    }
  }
};
