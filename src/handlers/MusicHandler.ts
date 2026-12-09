import { CreoClient } from '../bot';
import chalk from 'chalk';

export class MusicHandler {
  private hasReconnected247 = false;

  constructor(private client: CreoClient) {}

  public load() {
    if (this.client.isLowMemoryMode && this.client.riffy) {
      // ==========================================
      // RIFFY EVENT LISTENERS (Low Memory Mode)
      // ==========================================
      this.client.riffy.on('nodeConnect', async (node) => {
        console.log(chalk.green(`[RIFFY] Node ${node.name} connected.`));
        await this.reconnect247Channels();
      });

      this.client.riffy.on('nodeError', (node, error) => {
        console.error(chalk.red(`[RIFFY] Node ${node.name} error:`), error);
      });

      this.client.riffy.on('nodeDisconnect', (node, reason) => {
        console.log(chalk.yellow(`[RIFFY] Node ${node.name} disconnected: ${JSON.stringify(reason)}`));
      });
    } else if (this.client.shoukaku) {
      // ==========================================
      // SHOUKAKU EVENT LISTENERS (Backup Wrapper)
      // ==========================================
      this.client.shoukaku.on('ready', async (name) => {
        console.log(chalk.green(`[SHOUKAKU] Node ${name} ready.`));
        await this.reconnect247Channels();
      });

      this.client.shoukaku.on('error', (name, error) => {
        console.error(chalk.red(`[SHOUKAKU] Node ${name} error:`), error);
      });

      this.client.shoukaku.on('close', (name, code, reason) => {
        console.log(chalk.yellow(`[SHOUKAKU] Node ${name} closed with code ${code}: ${reason}`));
      });

      this.client.shoukaku.on('disconnect', (name, count) => {
        console.log(chalk.yellow(`[SHOUKAKU] Node ${name} disconnected. (count: ${count})`));
      });
    }
  }

  /**
   * Reconnects all saved 24/7 voice channels once the first audio node becomes available
   */
  private async reconnect247Channels() {
    if (this.hasReconnected247) return;
    this.hasReconnected247 = true;

    try {
      const vcs = await this.client.db.vc247.findMany();
      let reconnected = 0;

      for (const vc of vcs) {
        const guild = this.client.guilds.cache.get(vc.guildId);
        if (!guild) continue;

        const textId =
          guild.systemChannelId ||
          guild.channels.cache.filter((c) => c.isTextBased()).first()?.id;

        if (!textId) continue;

        if (this.client.isLowMemoryMode && this.client.riffy) {
          if (!this.client.riffy.players.get(vc.guildId)) {
            this.client.riffy.createConnection({
              guildId: vc.guildId,
              voiceChannel: vc.channelId,
              textChannel: textId,
              deaf: true,
            });
            reconnected++;
          }
        } else if (this.client.shoukaku) {
          if (!this.client.shoukaku.connections.get(vc.guildId)) {
            await this.client.shoukaku.joinVoiceChannel({
              guildId: vc.guildId,
              channelId: vc.channelId,
              shardId: guild.shardId,
              deaf: true,
            });
            reconnected++;
          }
        }
      }

      if (reconnected > 0) {
        console.log(chalk.green(`[24/7] Reconnected to ${reconnected} voice channels.`));
      }
    } catch (e) {
      this.hasReconnected247 = false;
      console.error(chalk.red('[24/7] Error reconnecting:'), e);
    }
  }
}
