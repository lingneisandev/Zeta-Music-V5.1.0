import { CreoClient } from '../../bot';

export default {
  name: 'trackError',
  emitter: 'music',
  execute: async (...args: any[]) => {
    const client: CreoClient = args.pop();
    const player: any = args[0];
    const track: any = args[1];
    const payload: any = args[2] ?? args[1];

    const guildId: string = player?.guildId || player?.guild;
    if (!guildId) return;

    console.error(`[MUSIC EXCEPTION] Guild: ${guildId}`, payload);

    const guildPlayer = client.guildPlayers.get(guildId);
    if (guildPlayer) {
      guildPlayer.updateActivity();
    }

    // Detect node-level failures (e.g. 429 rate-limit, connection reset, or upstream timeout)
    const errMsg = JSON.stringify(payload || '').toLowerCase();
    const isNodeLevelError =
      errMsg.includes('429') ||
      errMsg.includes('timeout') ||
      errMsg.includes('connection') ||
      errMsg.includes('upstream') ||
      errMsg.includes('failed to load');

    const failedNodeName: string | undefined = player?.node?.name;

    if (isNodeLevelError && failedNodeName) {
      if (client.isLowMemoryMode && client.riffy) {
        await client.handleRiffyFailover(failedNodeName);
      } else if (client.shoukaku) {
        await client.handleShoukakuFailover(failedNodeName);
      }
    }
  },
};
