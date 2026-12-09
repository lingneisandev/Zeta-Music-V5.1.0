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
      if (track) {
        guildPlayer.queue.history.push(track);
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
