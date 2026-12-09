import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { CreoClient } from '../../bot';
import { cv2, ephemeralCV2, error, success } from '../../ui/containers';

export default {
  data: new SlashCommandBuilder()
    .setName('clearqueue')
    .setDescription('Clear the queue'),
  aliases: ['cq', 'clear'],
  category: 'music',
  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    const guildPlayer = client.guildPlayers.get(interaction.guildId!);
    if (!guildPlayer) return interaction.reply(ephemeralCV2(error('Nothing playing.')) as any);

    const p = guildPlayer.player as any;
    if (guildPlayer.isRiffy) {
      p.queue.clear();
    }
    guildPlayer.queue.clear();

    await interaction.reply(cv2(success('Queue cleared.')) as any);
  }
};
