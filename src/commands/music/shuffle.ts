import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { CreoClient } from '../../bot';
import { cv2, ephemeralCV2, error, success } from '../../ui/containers';

export default {
  data: new SlashCommandBuilder()
    .setName('shuffle')
    .setDescription('Shuffle the queue'),
  category: 'music',
  aliases: ['mix', 'sh'],
  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    const guildPlayer = client.guildPlayers.get(interaction.guildId!);
    if (!guildPlayer) return interaction.reply(ephemeralCV2(error('Nothing playing.')) as any);

    if (guildPlayer.isRiffy) {
      (guildPlayer.player as any).queue.shuffle();
    } else {
      guildPlayer.queue.shuffle();
    }

    await interaction.reply(cv2(success('Queue shuffled.')) as any);
  }
};
