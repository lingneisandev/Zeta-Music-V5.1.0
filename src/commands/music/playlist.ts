import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { CreoClient } from '../../bot';
import { container, cv2 } from '../../ui/containers';
import { GuildPlayer } from '../../managers/PlayerManager';
import emojis from '../../utils/emojis';

export default {
  data: new SlashCommandBuilder()
    .setName('playlist')
    .setDescription('Manage your custom playlists.')
    .addSubcommand((s) =>
      s
        .setName('create')
        .setDescription('Create a new playlist')
        .addStringOption((o) =>
          o.setName('name').setDescription('Playlist name').setRequired(true)
        )
    )
    .addSubcommand((s) =>
      s
        .setName('delete')
        .setDescription('Delete a playlist')
        .addStringOption((o) =>
          o.setName('name').setDescription('Playlist name').setRequired(true)
        )
    )
    .addSubcommand((s) =>
      s
        .setName('add')
        .setDescription('Add the currently playing track to a playlist')
        .addStringOption((o) =>
          o.setName('name').setDescription('Playlist name').setRequired(true)
        )
    )
    .addSubcommand((s) =>
      s
        .setName('list')
        .setDescription('List your playlists or tracks in a playlist')
        .addStringOption((o) =>
          o.setName('name').setDescription('Playlist name (optional)').setRequired(false)
        )
    )
    .addSubcommand((s) =>
      s
        .setName('play')
        .setDescription('Play a playlist')
        .addStringOption((o) =>
          o.setName('name').setDescription('Playlist name').setRequired(true)
        )
    )
    .addSubcommand((s) =>
      s
        .setName('addqueue')
        .setDescription('Add the entire queue to a playlist')
        .addStringOption((o) =>
          o.setName('name').setDescription('Playlist name').setRequired(true)
        )
    )
    .addSubcommand((s) =>
      s
        .setName('info')
        .setDescription('Get a list of all songs in a playlist')
        .addStringOption((o) =>
          o.setName('name').setDescription('Playlist name').setRequired(true)
        )
    ),
  category: 'music',
  aliases: ['pl', 'playlist', 'save'],

  async prefixExecute(client: CreoClient, message: any, args: string[]) {
    let prefix = process.env.PREFIX || '/';
    try {
      const gConf = await client.db.guildConfig.findUnique({
        where: { guildId: message.guildId! },
      });
      if (gConf && gConf.prefix) prefix = gConf.prefix;
    } catch {}

    const sub = args[0]?.toLowerCase();

    if (message.content.includes('save')) {
      return this.addTrack(client, message, 'Liked Tracks', true);
    }

    if (sub === 'create') {
      await this.create(client, message, args.slice(1).join(' '));
    } else if (sub === 'delete') {
      await this.delete(client, message, args.slice(1).join(' '));
    } else if (sub === 'add') {
      await this.addTrack(client, message, args.slice(1).join(' '));
    } else if (sub === 'list') {
      await this.list(client, message, args.slice(1).join(' '));
    } else if (sub === 'play') {
      await this.play(client, message, args.slice(1).join(' '));
    } else if (sub === 'addqueue') {
      await this.addQueue(client, message, args.slice(1).join(' '));
    } else if (sub === 'info') {
      await this.info(client, message, args.slice(1).join(' '));
    } else {
      await message.reply(
        cv2(
          container(
            `Usage: \`${prefix}playlist <create|delete|add|list|play|addqueue|info> <name>\``,
            { title: 'Zeta Music Playlists', color: 'default' }
          )
        ) as any
      );
    }
  },

  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    const sub = interaction.options.getSubcommand();
    const name = interaction.options.getString('name');

    if (sub === 'create') {
      await this.create(client, interaction, name!);
    } else if (sub === 'delete') {
      await this.delete(client, interaction, name!);
    } else if (sub === 'add') {
      await this.addTrack(client, interaction, name!);
    } else if (sub === 'list') {
      await this.list(client, interaction, name);
    } else if (sub === 'play') {
      await this.play(client, interaction, name!);
    } else if (sub === 'addqueue') {
      await this.addQueue(client, interaction, name!);
    } else if (sub === 'info') {
      await this.info(client, interaction, name!);
    }
  },

  async create(client: CreoClient, context: any, name: string) {
    const isInteraction = !!context.isCommand;
    const reply = async (content: any) => {
      if (isInteraction) {
        return context.deferred || context.replied
          ? context.editReply(content)
          : context.reply(content);
      }
      return context.reply(content);
    };
    const authorId = isInteraction ? context.user.id : context.author.id;

    if (!name) {
      return reply(
        cv2(
          container('Please provide a playlist name.', {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }

    try {
      const existing = await client.db.playlist.findFirst({
        where: { userId: authorId, name },
      });
      if (existing) {
        return reply(
          cv2(
            container(`You already have a playlist named \`${name}\`.`, {
              title: 'Zeta Music Playlists',
              color: 'error',
            })
          ) as any
        );
      }

      await client.db.playlist.create({ data: { userId: authorId, name } });
      await reply(
        cv2(
          container(`Successfully created playlist \`${name}\`.`, {
            title: 'Zeta Music Playlists',
            color: 'success',
          })
        ) as any
      );
    } catch (e: any) {
      await reply(
        cv2(
          container(`Error creating playlist: ${e.message}`, {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }
  },

  async delete(client: CreoClient, context: any, name: string) {
    const isInteraction = !!context.isCommand;
    const reply = (content: any) =>
      isInteraction ? context.reply(content) : context.reply(content);
    const authorId = isInteraction ? context.user.id : context.author.id;

    if (!name) {
      return reply(
        cv2(
          container('Please provide a playlist name.', {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }

    try {
      const existing = await client.db.playlist.findFirst({
        where: { userId: authorId, name },
      });
      if (!existing) {
        return reply(
          cv2(
            container(`You do not have a playlist named \`${name}\`.`, {
              title: 'Zeta Music Playlists',
              color: 'error',
            })
          ) as any
        );
      }

      await client.db.playlist.delete({ where: { id: existing.id } });
      await reply(
        cv2(
          container(`Successfully deleted playlist \`${name}\`.`, {
            title: 'Zeta Music Playlists',
            color: 'success',
          })
        ) as any
      );
    } catch (e: any) {
      await reply(
        cv2(
          container(`Error deleting playlist: ${e.message}`, {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }
  },

  async addTrack(client: CreoClient, context: any, name: string, isSaveAlias = false) {
    const isInteraction = !!context.isCommand;
    const reply = (content: any) =>
      isInteraction ? context.reply(content) : context.reply(content);
    const authorId = isInteraction ? context.user.id : context.author.id;

    if (!name) {
      return reply(
        cv2(
          container('Please provide a playlist name.', {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }

    const guildPlayer = client.guildPlayers.get(context.guildId!);
    const track = guildPlayer?.currentTrack;
    if (!guildPlayer || !track) {
      return reply(
        cv2(
          container('No track currently playing.', {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }

    const info = track.info || track;
    const title = info.title || track.title || 'Unknown Title';
    const uri = info.uri || track.uri;
    const author = info.author || track.author || 'Unknown';
    const duration = info.length || track.length || 0;
    const source = info.sourceName || track.sourceName || 'unknown';

    if (!uri) {
      return reply(
        cv2(
          container('Track URI is unavailable.', {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }

    try {
      let playlist = await client.db.playlist.findFirst({
        where: { userId: authorId, name },
      });

      if (!playlist && isSaveAlias) {
        playlist = await client.db.playlist.create({
          data: { userId: authorId, name: 'Liked Tracks' },
        });
      }

      if (!playlist) {
        return reply(
          cv2(
            container(
              `You do not have a playlist named \`${name}\`. Use \`$playlist create ${name}\` first.`,
              { title: 'Zeta Music Playlists', color: 'error' }
            )
          ) as any
        );
      }

      const existingTrack = await client.db.playlistTrack.findFirst({
        where: { playlistId: playlist.id, uri },
      });
      if (existingTrack) {
        return reply(
          cv2(
            container(`The track \`${title}\` is already in playlist \`${name}\`.`, {
              title: 'Zeta Music Playlists',
              color: 'error',
            })
          ) as any
        );
      }

      await client.db.playlistTrack.create({
        data: {
          playlistId: playlist.id,
          title,
          uri,
          author,
          duration,
          source,
          position: 0,
        },
      });

      await reply(
        cv2(
          container(`Added \`${title}\` to playlist \`${name}\`.`, {
            title: 'Zeta Music Playlists',
            color: 'success',
          })
        ) as any
      );
    } catch (e: any) {
      await reply(
        cv2(
          container(`Error adding to playlist: ${e.message}`, {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }
  },

  async list(client: CreoClient, context: any, name: string | null) {
    const isInteraction = !!context.isCommand;
    const reply = (content: any) =>
      isInteraction ? context.reply(content) : context.reply(content);
    const authorId = isInteraction ? context.user.id : context.author.id;

    try {
      if (!name) {
        const playlists = await client.db.playlist.findMany({
          where: { userId: authorId },
          include: { _count: { select: { tracks: true } } },
        });
        if (playlists.length === 0) {
          return reply(
            cv2(
              container('You have no playlists.', {
                title: 'Zeta Music Playlists',
                color: 'default',
              })
            ) as any
          );
        }
        const content = playlists
          .map((p) => `${emojis.general.dot} **${p.name}** - ${p._count.tracks} tracks`)
          .join('\n');
        await reply(
          cv2(
            container(content, { title: 'Your Playlists', color: 'default' })
          ) as any
        );
      } else {
        const playlist = await client.db.playlist.findFirst({
          where: { userId: authorId, name },
          include: { tracks: true },
        });
        if (!playlist) {
          return reply(
            cv2(
              container(`You do not have a playlist named \`${name}\`.`, {
                title: 'Zeta Music Playlists',
                color: 'error',
              })
            ) as any
          );
        }
        if (playlist.tracks.length === 0) {
          return reply(
            cv2(
              container(`Playlist \`${name}\` is empty.`, {
                title: `Playlist: ${name}`,
                color: 'default',
              })
            ) as any
          );
        }
        const content = playlist.tracks
          .slice(0, 15)
          .map((t, i) => `**${i + 1}.** [${t.title}](${t.uri})`)
          .join('\n');
        const footer =
          playlist.tracks.length > 15
            ? `\n\n*...and ${playlist.tracks.length - 15} more tracks*`
            : '';
        await reply(
          cv2(
            container(content + footer, {
              title: `Playlist: ${name}`,
              color: 'default',
            })
          ) as any
        );
      }
    } catch (e: any) {
      await reply(
        cv2(
          container(`Error listing playlists: ${e.message}`, {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }
  },

  async play(client: CreoClient, context: any, name: string) {
    const isInteraction = !!context.isCommand;
    const reply = async (content: any) => {
      if (isInteraction) {
        return context.deferred || context.replied
          ? context.editReply(content)
          : context.reply(content);
      }
      return context.reply(content);
    };
    const authorId = isInteraction ? context.user.id : context.author.id;
    const requester = isInteraction ? context.user : context.author;

    if (!name) {
      return reply(
        cv2(
          container('Please provide a playlist name.', {
            title: 'Zeta Music Playlists',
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
          container('You must be in a voice channel to play music.', {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }

    try {
      const playlist = await client.db.playlist.findFirst({
        where: { userId: authorId, name },
        include: { tracks: true },
      });
      if (!playlist) {
        return reply(
          cv2(
            container(`You do not have a playlist named \`${name}\`.`, {
              title: 'Zeta Music Playlists',
              color: 'error',
            })
          ) as any
        );
      }
      if (playlist.tracks.length === 0) {
        return reply(
          cv2(
            container(`Playlist \`${name}\` is empty.`, {
              title: 'Zeta Music Playlists',
              color: 'error',
            })
          ) as any
        );
      }

      const guildId = context.guildId!;
      const m = await (isInteraction
        ? context.reply({
            content: `${emojis.general.loading} Loading playlist...`,
            fetchReply: true,
          })
        : context.reply(`${emojis.general.loading} Loading playlist...`));

      let loaded = 0;

      // ========================================================
      // ENGINE 1: RIFFY (Low Memory Mode / Utama)
      // ========================================================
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

        for (const track of playlist.tracks) {
          const res = await client.riffy
            .resolve({ query: track.uri, requester })
            .catch(() => null);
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
      }

      // ========================================================
      // ENGINE 2: SHOUKAKU (Backup Wrapper Manual)
      // ========================================================
      else if (client.shoukaku) {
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

        // Bind Shoukaku low-level player events once per player lifecycle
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
            await trackErrorEvt.execute(
              player,
              guildPlayer!.queue.current,
              data,
              client
            );
          });
        }

        for (const track of playlist.tracks) {
          const res: any = await player.node.rest
            .resolve(track.uri)
            .catch(() => null);
          let resolved: any = null;
          if (res?.loadType === 'track') resolved = res.data;
          else if (res?.loadType === 'search' && res.data?.length)
            resolved = res.data[0];

          if (resolved) {
            resolved.requester = requester;
            guildPlayer.queue.add(resolved);
            loaded++;
          }
        }

        if (!player.track && loaded > 0) {
          const first = guildPlayer.queue.shift()!;
          guildPlayer.queue.current = first;
          await player.playTrack({
            track: { encoded: first.encoded || first.track! },
          });
        }
      }

      const successMsg = cv2(
        container(`Added **${loaded}** tracks from \`${name}\` to the queue!`, {
          title: 'Zeta Music Playlists',
          color: 'success',
        })
      );
      if (isInteraction) {
        await context.editReply(successMsg as any);
      } else {
        if (m) await m.delete().catch(() => {});
        await context.reply(successMsg as any);
      }
    } catch (e: any) {
      await reply(
        cv2(
          container(`Error playing playlist: ${e.message}`, {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }
  },

  async addQueue(client: CreoClient, context: any, name: string) {
    const isInteraction = !!context.isCommand;
    const reply = (content: any) =>
      isInteraction ? context.reply(content) : context.reply(content);
    const authorId = isInteraction ? context.user.id : context.author.id;
    if (!name) {
      return reply(
        cv2(
          container('Please provide a playlist name.', {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }

    const guildPlayer = client.guildPlayers.get(context.guildId!);
    if (!guildPlayer || (!guildPlayer.currentTrack && guildPlayer.queueLength === 0)) {
      return reply(
        cv2(
          container('The queue is empty.', {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }

    try {
      const playlist = await client.db.playlist.findFirst({
        where: { userId: authorId, name },
      });
      if (!playlist) {
        return reply(
          cv2(
            container(`You do not have a playlist named \`${name}\`.`, {
              title: 'Zeta Music Playlists',
              color: 'error',
            })
          ) as any
        );
      }

      const tracksToAdd: any[] = [];
      if (guildPlayer.currentTrack) tracksToAdd.push(guildPlayer.currentTrack);
      if (guildPlayer.isRiffy) {
        tracksToAdd.push(...((guildPlayer.player as any).queue || []));
      } else {
        tracksToAdd.push(...guildPlayer.queue.tracks);
      }

      const existingTracks = await client.db.playlistTrack.findMany({
        where: { playlistId: playlist.id },
      });
      const existingUris = new Set(existingTracks.map((t: any) => t.uri));
      let added = 0;
      let skipped = 0;

      for (const track of tracksToAdd) {
        const info = track?.info || track || {};
        const uri = info.uri || track?.uri;
        const title = info.title || track?.title || 'Unknown Title';
        const author = info.author || track?.author || 'Unknown';
        const duration = info.length || track?.length || 0;
        const source = info.sourceName || track?.sourceName || 'unknown';

        if (!uri || existingUris.has(uri)) {
          skipped++;
          continue;
        }
        await client.db.playlistTrack.create({
          data: {
            playlistId: playlist.id,
            title,
            uri,
            author,
            duration,
            source,
            position: existingTracks.length + added,
          },
        });
        existingUris.add(uri);
        added++;
      }

      const skippedMsg =
        skipped > 0 ? `\n(Skipped ${skipped} duplicate songs)` : '';
      await reply(
        cv2(
          container(
            `Added \`${added}\` new tracks from the queue to playlist \`${name}\`.${skippedMsg}`,
            { title: 'Zeta Music Playlists', color: 'success' }
          )
        ) as any
      );
    } catch (e: any) {
      await reply(
        cv2(
          container(`Error: ${e.message}`, {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }
  },

  async info(client: CreoClient, context: any, name: string) {
    const isInteraction = !!context.isCommand;
    const reply = (content: any) =>
      isInteraction ? context.reply(content) : context.reply(content);
    const authorId = isInteraction ? context.user.id : context.author.id;
    if (!name) {
      return reply(
        cv2(
          container('Please provide a playlist name.', {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }
    try {
      const playlist = await client.db.playlist.findFirst({
        where: { userId: authorId, name },
        include: { tracks: true },
      });
      if (!playlist) {
        return reply(
          cv2(
            container(`You do not have a playlist named \`${name}\`.`, {
              title: 'Zeta Music Playlists',
              color: 'error',
            })
          ) as any
        );
      }
      if (playlist.tracks.length === 0) {
        return reply(
          cv2(
            container(`Playlist \`${name}\` is empty.`, {
              title: `Playlist: ${name}`,
              color: 'default',
            })
          ) as any
        );
      }
      const content = playlist.tracks
        .slice(0, 50)
        .map((t, i) => `**${i + 1}.** [${t.title}](${t.uri})`)
        .join('\n');
      const footer =
        playlist.tracks.length > 50
          ? `\n\n*...and ${playlist.tracks.length - 50} more tracks*`
          : '';
      await reply(
        cv2(
          container(content + footer, {
            title: `Playlist: ${name}`,
            color: 'default',
          })
        ) as any
      );
    } catch (e: any) {
      await reply(
        cv2(
          container(`Error: ${e.message}`, {
            title: 'Zeta Music Playlists',
            color: 'error',
          })
        ) as any
      );
    }
  },
};
