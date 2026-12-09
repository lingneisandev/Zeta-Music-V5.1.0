import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { CreoClient } from '../../bot';
import { cv2, ephemeralCV2, error, success } from '../../ui/containers';

export default {
  data: new SlashCommandBuilder()
    .setName('pause')
    .setDescription('Pause the player'),
  category: 'music',
  aliases: ['hold'],
  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    const guildPlayer = client.guildPlayers.get(interaction.guildId!);
    if (!guildPlayer || !guildPlayer.currentTrack) {
      return interaction.reply(ephemeralCV2(error('Nothing playing.')) as any);
    }

    const p = guildPlayer.player as any;
    if (p.paused) return interaction.reply(ephemeralCV2(error('Player is already paused.')) as any);

    if (guildPlayer.isRiffy) {
      p.pause(true);
    } else {
      await p.setPaused(true);
    }

    await interaction.reply(cv2(success('Paused the player.')) as any);
  }
};
