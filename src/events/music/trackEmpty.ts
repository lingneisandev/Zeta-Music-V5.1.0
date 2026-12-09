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
      const previousTrack = history[history.length - 1] || guildPlayer.currentTrack;

      if (previousTrack) {
        const info = previousTrack?.info || previousTrack;
        const identifier = info?.identifier;
        const sourceName = (info?.sourceName || '').toLowerCase();
        const author = info?.author && info.author !== 'Unknown' ? info.author : '';
        const title = info?.title || '';

        // Prioritas 1: YouTube Mix Radio (menghasilkan 25+ lagu rekomendasi otomatis)
        // Prioritas 2: Pencarian berdasarkan artis & judul lagu terakhir
        const queries: string[] = [];
        if (identifier && (sourceName.includes('youtube') || /^[a-zA-Z0-9_-]{11}$/.test(identifier))) {
          queries.push(`https://www.youtube.com/watch?v=${identifier}&list=RD${identifier}`);
        }
        if (author && title) {
          queries.push(`${author} - ${title}`);
        } else if (author || title) {
          queries.push(author || title);
        }

        const recentHistory = history.slice(-25);
        const previousUris = new Set(
          recentHistory.map((t: any) => t?.info?.uri || t?.uri).filter(Boolean)
        );
        const previousIds = new Set(
          recentHistory.map((t: any) => t?.info?.identifier || t?.identifier).filter(Boolean)
        );

        let candidateTracks: any[] = [];

        for (const q of queries) {
          let resolvedTracks: any[] = [];

          if (client.isLowMemoryMode && client.riffy) {
            const isUrl = /^https?:\/\//i.test(q);
            const res = await client.riffy
              .resolve(
                isUrl
                  ? { query: q, requester: client.user }
                  : { query: q, source: 'ytmsearch', requester: client.user }
              )
              .catch(() => null);
            resolvedTracks = res?.tracks || [];
          } else if (client.shoukaku) {
            const node =
              player?.node ||
              [...client.shoukaku.nodes.values()].find((n) => n.state === 1);
            if (node) {
              const isUrl = /^https?:\/\//i.test(q);
              const formatted = isUrl ? q : `ytmsearch:${q}`;
              const res: any = await node.rest.resolve(formatted).catch(() => null);
              if (res?.loadType === 'playlist') resolvedTracks = res.data?.tracks || [];
              else if (res?.loadType === 'search') resolvedTracks = res.data || [];
              else if (res?.loadType === 'track') resolvedTracks = [res.data];
            }
          }

          const filtered = resolvedTracks.filter((t: any) => {
            const tInfo = t?.info || t;
            const uri = tInfo?.uri;
            const id = tInfo?.identifier;
            if (uri && previousUris.has(uri)) return false;
            if (id && previousIds.has(id)) return false;
            return Boolean(uri || id);
          });

          if (filtered.length > 0) {
            candidateTracks = filtered;
            break;
          }
        }

        if (candidateTracks.length > 0) {
          const poolSize = Math.min(candidateTracks.length, 10);
          const nextAutoTrack = candidateTracks[Math.floor(Math.random() * poolSize)];

          if (client.isLowMemoryMode && client.riffy) {
            if (nextAutoTrack.info) nextAutoTrack.info.requester = client.user;
            player.queue.add(nextAutoTrack);
            if (!player.playing && !player.paused) {
              await player.play();
            }
          } else if (client.shoukaku) {
            nextAutoTrack.requester = client.user;
            guildPlayer.queue.current = nextAutoTrack;
            const encoded = nextAutoTrack.encoded || nextAutoTrack.track;
            if (encoded) {
              await player.playTrack({ track: { encoded } });
            }
          }
          return;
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
