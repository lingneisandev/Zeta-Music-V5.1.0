import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { CreoClient } from '../../bot';
import { cv2, ephemeralCV2, error, success } from '../../ui/containers';

export default {
  data: new SlashCommandBuilder()
    .setName('seek')
    .setDescription('Seek to a specific time')
    .addIntegerOption(o => o.setName('seconds').setDescription('Time in seconds').setRequired(true)),
  category: 'music',
  aliases: ['forward', 'jump'],
  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    const guildPlayer = client.guildPlayers.get(interaction.guildId!);
    if (!guildPlayer || !guildPlayer.currentTrack) {
      return interaction.reply(ephemeralCV2(error('Nothing playing.')) as any);
    }

    const seconds = interaction.options.getInteger('seconds', true);
    const p = guildPlayer.player as any;
    if (guildPlayer.isRiffy) {
      p.seek(seconds * 1000);
    } else {
      await p.seekTo(seconds * 1000);
    }

    await interaction.reply(cv2(success(`Seeked to **${seconds}s**`)) as any);
  }
};
