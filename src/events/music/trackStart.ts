import { setVoiceChannelStatus } from '../../utils/voiceStatus';
import { CreoClient } from '../../bot';
import { GuildPlayer } from '../../managers/PlayerManager';
import { updateBotPresence } from '../../utils/presence';

export default {
  name: 'trackStart',
  emitter: 'music',
  execute: async (...args: any[]) => {
    const client: CreoClient = args.pop();
    const player: any = args[0];
    const track: any = args[1];

    const guildId: string = player?.guildId || player?.guild;
    if (!guildId) return;

    let guildPlayer = client.guildPlayers.get(guildId);
    if (!guildPlayer) {
      guildPlayer = new GuildPlayer(player, guildId, client.isLowMemoryMode);
      client.guildPlayers.set(guildId, guildPlayer);
    }

    // Sync current track on QueueManager so both Riffy & Shoukaku have consistent state
    if (track) {
      guildPlayer.queue.current = track;
    }

    guildPlayer.isStopped = false;
    guildPlayer.updateActivity();
    updateBotPresence(client);

    await guildPlayer.resendPanel(client);

    const voiceChannelId: string | undefined =
      player?.voiceChannel ||
      player?.voiceId ||
      client.shoukaku?.connections.get(guildId)?.channelId;

    const trackTitle: string = track?.info?.title || track?.title || 'Unknown Track';

    if (voiceChannelId) {
      const statusText = `<a:cdplayer:1540325442287050773> Listening to: ${trackTitle}`;
      await setVoiceChannelStatus(client, voiceChannelId, statusText);
    }
  }
};
