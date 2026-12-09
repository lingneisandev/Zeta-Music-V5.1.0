import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { CreoClient } from '../../bot';
import { cv2, ephemeralCV2, error, success } from '../../ui/containers';

export default {
  data: new SlashCommandBuilder()
    .setName('resume')
    .setDescription('Resume the player'),
  category: 'music',
  aliases: ['res', 'continue'],
  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    const guildPlayer = client.guildPlayers.get(interaction.guildId!);
    if (!guildPlayer || !guildPlayer.currentTrack) {
      return interaction.reply(ephemeralCV2(error('Nothing playing.')) as any);
    }

    const p = guildPlayer.player as any;
    if (!p.paused) return interaction.reply(ephemeralCV2(error('Player is already playing.')) as any);

    if (guildPlayer.isRiffy) {
      p.pause(false);
    } else {
      await p.setPaused(false);
    }

    await interaction.reply(cv2(success('Resumed the player.')) as any);
  }
};
