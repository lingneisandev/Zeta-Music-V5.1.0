import { Events } from 'discord.js';
import chalk from 'chalk';
import { CreoClient } from '../bot';
import { updateBotPresence } from '../utils/presence';

export default {
  name: Events.ClientReady,
  once: true,
  async execute(clientNative: any, client: CreoClient) {
    // Initialize Riffy when Low Memory Mode is active
    if (client.isLowMemoryMode && client.riffy && client.user) {
      client.riffy.init(client.user.id);
    }

    updateBotPresence(client);

    setInterval(() => {
      updateBotPresence(client);
    }, 15000);

    const applicationCommands = client.commands.map(cmd => cmd.data.toJSON());

    try {
      await client.application?.commands.set(applicationCommands);
    } catch (error) {
      console.error(chalk.red(`[BOT] Failed to register global application commands:`), error);
    }
  }
};
