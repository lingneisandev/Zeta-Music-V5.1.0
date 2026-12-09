import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { CreoClient } from '../../bot';
import { cv2, container, ephemeralCV2 } from '../../ui/containers';

export default {
  data: new SlashCommandBuilder()
    .setName('queue')
    .setDescription('Shows the current music queue.'),
  aliases: ['q'],
  category: 'music',
  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    const guildPlayer = client.guildPlayers.get(interaction.guildId!);
    if (!guildPlayer) {
      return interaction.reply(ephemeralCV2(container('No music is currently playing in this server.', { title: 'Error' })) as any);
    }

    const current = guildPlayer.currentTrack;
    const upcomingList: any[] = guildPlayer.isRiffy
      ? [...((guildPlayer.player as any).queue || [])]
      : [...guildPlayer.queue.tracks];

    if (upcomingList.length === 0 && !current) {
      return interaction.reply(cv2(container('The queue is empty.')) as any);
    }

    const currInfo = current?.info || current || {};
    const currTitle = currInfo.title || current?.title || 'Unknown Title';
    const currUri = currInfo.uri || current?.uri || 'https://youtube.com';

    let content = `**Now Playing**\n[${currTitle}](${currUri})\n\n**Up Next**\n`;

    const tracks = upcomingList.slice(0, 10);
    if (tracks.length === 0) content += 'No more tracks in queue.';
    else {
      tracks.forEach((track: any, index: number) => {
        const info = track?.info || track || {};
        const title = info.title || track?.title || 'Unknown Title';
        const uri = info.uri || track?.uri || 'https://youtube.com';
        content += `**${index + 1}.** [${title}](${uri})\n`;
      });
    }

    if (upcomingList.length > 10) content += `\n*...and ${upcomingList.length - 10} more tracks.*`;

    await interaction.reply(cv2(container(content, { title: `Queue for ${interaction.guild?.name}` })) as any);
  }
};
