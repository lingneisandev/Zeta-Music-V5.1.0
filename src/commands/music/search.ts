import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  StringSelectMenuBuilder,
  ActionRowBuilder,
  GuildMember,
} from 'discord.js';
import { CreoClient } from '../../bot';
import { container, error, ephemeralCV2, cv2 } from '../../ui/containers';
import { GuildPlayer } from '../../managers/PlayerManager';

export default {
  data: new SlashCommandBuilder()
    .setName('search')
    .setDescription('Search for a track and select it from a dropdown.')
    .addStringOption((o) =>
      o.setName('query').setDescription('What do you want to search for?').setRequired(true)
    ),
  category: 'music',
  aliases: ['find', 'sr'],

  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    const query = interaction.options.getString('query', true);
    if (!query) {
      return interaction.reply(ephemeralCV2(error('Please provide a query!')) as any);
    }

    const member = interaction.member as GuildMember;
    const voiceChannel = member.voice.channel;

    if (!voiceChannel) {
      return interaction.reply(
        ephemeralCV2(error('You need to be in a voice channel to search music!')) as any
      );
    }

    const guildId = interaction.guildId!;
    const userConfig = await client.db.userConfig.findUnique({
      where: { userId: interaction.user.id },
    });
    const searchSource = userConfig?.searchEngine || 'ytsearch';
    const isUrl = /^https?:\/\//i.test(query.trim());

    let rawTracks: any[] = [];

    // ========================================================
    // ENGINE 1: RIFFY (Low Memory Mode / Utama)
    // ========================================================
    if (client.isLowMemoryMode && client.riffy) {
      let player = client.riffy.players.get(guildId);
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

      rawTracks = res?.tracks || [];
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

      const formattedQuery = isUrl ? query : `${searchSource}:${query}`;
      const res: any = await player.node.rest.resolve(formattedQuery).catch(() => null);

      if (res?.loadType === 'playlist') {
        rawTracks = res.data?.tracks || [];
      } else if (res?.loadType === 'search') {
        rawTracks = res.data || [];
      } else if (res?.loadType === 'track') {
        rawTracks = [res.data];
      }
    }

    if (!rawTracks.length) {
      return interaction.reply(ephemeralCV2(error('No results found for that query.')) as any);
    }

    // Normalize tracks so both Riffy & Shoukaku properties work seamlessly in ComponentHandler
    const tracks = rawTracks.slice(0, 10).map((t: any) => {
      const title = t?.info?.title || t?.title || 'Unknown Title';
      const author = t?.info?.author || t?.author || 'Unknown Artist';
      const uri = t?.info?.uri || t?.uri || '';
      const length = t?.info?.length || t?.length || 0;
      const artworkUrl = t?.info?.artworkUrl || t?.thumbnail || null;

      if (t.info) {
        t.info.requester = interaction.user;
      }
      t.requester = interaction.user;
      t.title = title;
      t.author = author;
      t.uri = uri;
      t.length = length;
      t.thumbnail = artworkUrl;

      return t;
    });

    const searchId = `search_${interaction.user.id}_${Date.now()}`;
    client.cache.set(searchId, tracks);

    const select = new StringSelectMenuBuilder()
      .setCustomId(`CreoX:search_select:${searchId}`)
      .setPlaceholder('Select a track to play...');

    tracks.forEach((t: any, idx: number) => {
      select.addOptions({
        label: (t.title || 'Unknown Title').substring(0, 95),
        description: (t.author || 'Unknown Artist').substring(0, 95),
        value: idx.toString(),
      });
    });

    const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select);
    const c = container(
      `Found **${tracks.length}** results for \`${query}\`.\nChoose the track you want to play from the dropdown below!`,
      { title: 'Search Results' }
    );
    c.addActionRowComponents(row as any);

    await interaction.reply(cv2(c) as any);
  },
};
