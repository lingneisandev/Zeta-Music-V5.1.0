import { setVoiceChannelStatus } from '../../utils/voiceStatus';
import { CreoClient } from '../../bot';
import { updateBotPresence } from '../../utils/presence';

export default {
  name: 'trackEnd',
  emitter: 'music',
  execute: async (...args: any[]) => {
    const client: CreoClient = args.pop();
    const player: any = args[0];
    const track: any = args[1];

    const guildId: string = player?.guildId || player?.guild;
    if (!guildId) return;

    const guildPlayer = client.guildPlayers.get(guildId);
    if (guildPlayer) {
      const endedTrack = track || guildPlayer.queue.current;
      if (endedTrack) {
        const lastInHistory = guildPlayer.queue.history[guildPlayer.queue.history.length - 1];
        const endedUri = endedTrack?.info?.uri || endedTrack?.uri;
        const lastUri = lastInHistory?.info?.uri || lastInHistory?.uri;

        if (!endedUri || endedUri !== lastUri) {
          guildPlayer.queue.history.push(endedTrack);
          if (guildPlayer.queue.history.length > 50) {
            guildPlayer.queue.history.shift();
          }
        }
      }
      guildPlayer.queue.current = null;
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
  }
};
