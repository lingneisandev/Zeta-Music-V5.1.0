import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { CreoClient } from '../../bot';
import { cv2, container, ephemeralCV2 } from '../../ui/containers';

export default {
  data: new SlashCommandBuilder()
    .setName('nowplaying')
    .setDescription('Shows what is currently playing.'),
  aliases: ['np'],
  category: 'music',
  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    const guildPlayer = client.guildPlayers.get(interaction.guildId!);
    const current = guildPlayer?.currentTrack;
    if (!guildPlayer || !current) {
      return interaction.reply(ephemeralCV2(container('Nothing playing.')) as any);
    }

    const info = current.info || current;
    const pos = guildPlayer.position;
    const dur = info.length || current.length || 0;

    const barLength = 20;
    const filled = dur > 0 ? Math.min(barLength - 1, Math.max(0, Math.round((pos / dur) * barLength))) : 0;
    const bar = '▬'.repeat(filled) + '🔘' + '▬'.repeat(Math.max(0, barLength - filled - 1));

    const formatTime = (ms: number) => {
      const sec = Math.floor((ms / 1000) % 60).toString().padStart(2, '0');
      const min = Math.floor((ms / (1000 * 60)) % 60).toString().padStart(2, '0');
      const hr = Math.floor(ms / (1000 * 60 * 60));
      return hr > 0 ? `${hr}:${min}:${sec}` : `${min}:${sec}`;
    };

    const title = info.title || current.title || 'Unknown Title';
    const uri = info.uri || current.uri || 'https://youtube.com';

    const content = `[**${title}**](${uri})\n\n\`${formatTime(pos)}\` ${bar} \`${formatTime(dur)}\``;
    await interaction.reply(cv2(container(content, { title: 'Now Playing' })) as any);
  }
};
