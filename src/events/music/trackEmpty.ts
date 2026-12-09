import { setVoiceChannelStatus } from '../../utils/voiceStatus';
import { CreoClient } from '../../bot';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, TextChannel } from 'discord.js';
import { container, cv2 } from '../../ui/containers';
import { updateBotPresence } from '../../utils/presence';

export default {
  name: 'queueEnd',
  emitter: 'music',
  execute: async (...args: any[]) => {
    const client: CreoClient = args.pop();
    const player: any = args[0];

    const guildId: string = player?.guildId || player?.guild;
    if (!guildId) return;

    const guildPlayer = client.guildPlayers.get(guildId);
    if (guildPlayer) {
      guildPlayer.updateActivity();
    }
    updateBotPresence(client);

    const voiceChannelId: string | undefined =
      player?.voiceChannel ||
      player?.voiceId ||
      client.shoukaku?.connections.get(guildId)?.channelId;

    if (voiceChannelId) {
      await setVoiceChannelStatus(client, voiceChannelId, 'Already Music Added...');
    }

    // Autoplay Logic (Dual Engine: Riffy & Shoukaku)
    if (guildPlayer && guildPlayer.autoplay && !guildPlayer.isStopped) {
      const history = guildPlayer.queue.history;
      const previousTrack = history[history.length - 1];

      if (previousTrack) {
        const author = previousTrack?.info?.author || previousTrack?.author;
        const title = previousTrack?.info?.title || previousTrack?.title;
        const query = author && author !== 'Unknown' ? author : title;

        if (query) {
          const previousUris = history.map((t: any) => t?.info?.uri || t?.uri).filter(Boolean);
          let resolvedTracks: any[] = [];

          if (client.isLowMemoryMode && client.riffy) {
            const res = await client.riffy
              .resolve({ query, requester: client.user })
              .catch(() => null);
            resolvedTracks = res?.tracks || [];
          } else if (client.shoukaku) {
            const node =
              player?.node ||
              [...client.shoukaku.nodes.values()].find((n) => n.state === 1);
            if (node) {
              const res: any = await node.rest
                .resolve(`ytmsearch:${query}`)
                .catch(() => null);
              if (res?.loadType === 'search') resolvedTracks = res.data || [];
              else if (res?.loadType === 'track') resolvedTracks = [res.data];
            }
          }

          const newTracks = resolvedTracks.filter((t: any) => {
            const uri = t?.info?.uri || t?.uri;
            return uri && !previousUris.includes(uri);
          });

          if (newTracks.length > 0) {
            const randomTrack =
              newTracks[Math.floor(Math.random() * Math.min(newTracks.length, 5))];

            if (client.isLowMemoryMode && client.riffy) {
              player.queue.add(randomTrack);
              if (!player.playing && !player.paused) {
                await player.play();
              }
            } else if (client.shoukaku) {
              randomTrack.requester = client.user;
              guildPlayer.queue.current = randomTrack;
              const encoded = randomTrack.encoded || randomTrack.track;
              if (encoded) {
                await player.playTrack({ track: { encoded } });
              }
            }
            return;
          }
        }
      }
    }

    const botId = client.user!.id;
    const c = container('Queue have been ended');
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setLabel('Invite Bot')
        .setURL(
          `https://discord.com/api/oauth2/authorize?client_id=${botId}&permissions=8&scope=bot%20applications.commands`
        )
        .setStyle(ButtonStyle.Link),
      new ButtonBuilder()
        .setLabel('Support')
        .setURL('https://discord.gg/VMbqMG7nUq')
        .setStyle(ButtonStyle.Link)
    );
    c.addActionRowComponents(row as any);

    const textChannelId: string | undefined =
      player?.textChannel || player?.textId || guildPlayer?.textChannelId || undefined;

    if (textChannelId) {
      const channel = client.channels.cache.get(textChannelId) as TextChannel;
      if (channel) {
        await channel.send(cv2(c) as any).catch(() => {});
      }
    }
  },
};
