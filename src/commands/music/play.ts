import { SlashCommandBuilder, ChatInputCommandInteraction, GuildMember } from 'discord.js';
import { CreoClient } from '../../bot';
import { success, error, ephemeralCV2, cv2 } from '../../ui/containers';
import { GuildPlayer } from '../../managers/PlayerManager';

async function waitForRiffyConnection(player: any, timeoutMs = 3000): Promise<boolean> {
  if (player?.connected) return true;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (player?.connected) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return Boolean(player?.connected);
}

export default {
  data: new SlashCommandBuilder()
    .setName('play')
    .setDescription('Plays a song or playlist')
    .addStringOption((o) =>
      o.setName('query').setDescription('The song title or URL').setRequired(true)
    ),
  aliases: ['p'],
  category: 'music',

  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    const query = interaction.options.getString('query', true);
    if (!query) {
      return interaction.reply(ephemeralCV2(error('Please provide a query or URL!')) as any);
    }

    const member = interaction.member as GuildMember;
    const voiceChannel = member.voice.channel;

    if (!voiceChannel) {
      return interaction.reply(
        ephemeralCV2(error('You need to be in a voice channel to play music!')) as any
      );
    }

    const guildId = interaction.guildId!;
    const userConfig = await client.db.userConfig.findUnique({
      where: { userId: interaction.user.id },
    });
    const searchSource = userConfig?.searchEngine || 'ytsearch';
    const isUrl = /^https?:\/\//i.test(query.trim());

    // ========================================================
    // ENGINE 1: RIFFY (Low Memory Mode / Utama)
    // ========================================================
    if (client.isLowMemoryMode && client.riffy) {
      let player = client.riffy.players.get(guildId);

      // Recreate connection if player is stale/disconnected or in a different voice channel
      if (player && (!player.connected || player.voiceChannel !== voiceChannel.id)) {
        try {
          player.destroy();
        } catch {}
        player = undefined;
      }

      if (!player) {
        player = client.riffy.createConnection({
          guildId,
          voiceChannel: voiceChannel.id,
          textChannel: interaction.channelId,
          deaf: true,
        });
      }

      let guildPlayer = client.guildPlayers.get(guildId);
      if (!guildPlayer) {
        guildPlayer = new GuildPlayer(player, guildId, true);
        client.guildPlayers.set(guildId, guildPlayer);
      }
      guildPlayer.player = player;
      guildPlayer.textChannelId = interaction.channelId;
      guildPlayer.isStopped = false;

      const res = await client.riffy
        .resolve({
          query,
          source: searchSource,
          requester: interaction.user,
        })
        .catch(() => null);

      if (!res || !res.tracks || res.tracks.length === 0) {
        return interaction.reply(ephemeralCV2(error('No results found.')) as any);
      }

      const connected = await waitForRiffyConnection(player);
      if (!connected) {
        return interaction.reply(
          ephemeralCV2(error('Failed to establish voice connection. Please try again.')) as any
        );
      }

      if (res.loadType === 'playlist') {
        for (const track of res.tracks) {
          track.info.requester = interaction.user;
          player.queue.add(track);
        }
        await interaction.reply(
          cv2(
            success(
              `Added ${res.tracks.length} tracks from playlist **${res.playlistInfo?.name || 'Unknown'}** to the queue.`
            )
          ) as any
        );

        if (!player.playing && !player.paused) {
          await player.play();
        } else {
          await guildPlayer.resendPanel(client);
        }
      } else {
        const track = res.tracks[0];
        track.info.requester = interaction.user;
        player.queue.add(track);

        const trackTitle = track.info?.title || 'Unknown Track';
        await interaction.reply(cv2(success(`Added **${trackTitle}** to the queue.`)) as any);

        if (!player.playing && !player.paused) {
          await player.play();
        } else {
          await guildPlayer.resendPanel(client);
        }
      }
      return;
    }

    // ========================================================
    // ENGINE 2: SHOUKAKU (Backup Wrapper Manual)
    // ========================================================
    if (client.shoukaku) {
      let player = client.shoukaku.players.get(guildId);
      let isNewPlayer = false;

      if (!player) {
        player = await client.shoukaku.joinVoiceChannel({
          guildId,
          channelId: voiceChannel.id,
          shardId: interaction.guild?.shardId ?? 0,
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
      guildPlayer.textChannelId = interaction.channelId;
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

          // Ignore manual stop or replaced track
          if (guildPlayer!.isStopped || data?.reason === 'replaced') return;

          // Handle Loop Modes (track / queue) & Next Track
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

      const formattedQuery = isUrl ? query : `${searchSource}:${query}`;
      const res: any = await player.node.rest.resolve(formattedQuery).catch(() => null);

      if (!res || res.loadType === 'empty' || res.loadType === 'error') {
        return interaction.reply(ephemeralCV2(error('No results found.')) as any);
      }

      let tracks: any[] = [];
      let playlistName = 'Unknown';

      if (res.loadType === 'playlist') {
        tracks = res.data?.tracks || [];
        playlistName = res.data?.info?.name || 'Unknown';
      } else if (res.loadType === 'search') {
        tracks = res.data || [];
      } else if (res.loadType === 'track') {
        tracks = [res.data];
      }

      if (tracks.length === 0) {
        return interaction.reply(ephemeralCV2(error('No results found.')) as any);
      }

      if (res.loadType === 'playlist') {
        for (const t of tracks) {
          t.requester = interaction.user;
          guildPlayer.queue.add(t);
        }
        await interaction.reply(
          cv2(
            success(`Added ${tracks.length} tracks from playlist **${playlistName}** to the queue.`)
          ) as any
        );

        if (!player.track) {
          const first = guildPlayer.queue.shift()!;
          guildPlayer.queue.current = first;
          await player.playTrack({ track: { encoded: first.encoded || first.track! } });
        } else {
          await guildPlayer.resendPanel(client);
        }
      } else {
        const track = tracks[0];
        track.requester = interaction.user;
        const trackTitle = track.info?.title || 'Unknown Track';

        if (!player.track) {
          guildPlayer.queue.current = track;
          await interaction.reply(cv2(success(`Added **${trackTitle}** to the queue.`)) as any);
          await player.playTrack({ track: { encoded: track.encoded || track.track! } });
        } else {
          guildPlayer.queue.add(track);
          await interaction.reply(cv2(success(`Added **${trackTitle}** to the queue.`)) as any);
          await guildPlayer.resendPanel(client);
        }
      }
    }
  },
};
