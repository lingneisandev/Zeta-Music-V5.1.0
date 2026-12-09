import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { CreoClient } from '../../bot';
import { cv2, ephemeralCV2, error, success } from '../../ui/containers';

export default {
  data: new SlashCommandBuilder()
    .setName('disconnect')
    .setDescription('Disconnect from voice channel'),
  aliases: ['dc', 'leave'],
  category: 'music',
  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    const guildId = interaction.guildId!;
    const guildPlayer = client.guildPlayers.get(guildId);

    if (client.isLowMemoryMode && client.riffy) {
      const player = client.riffy.players.get(guildId);
      if (!player && !guildPlayer) {
        return interaction.reply(ephemeralCV2(error('I am not in a voice channel.')) as any);
      }
      try {
        player?.destroy();
      } catch {}
    } else if (client.shoukaku) {
      const conn = client.shoukaku.connections.get(guildId);
      if (!conn && !guildPlayer) {
        return interaction.reply(ephemeralCV2(error('I am not in a voice channel.')) as any);
      }
      try {
        await client.shoukaku.leaveVoiceChannel(guildId);
      } catch {}
    }

    client.guildPlayers.delete(guildId);
    await interaction.reply(cv2(success('Disconnected from voice channel.')) as any);
  }
};
