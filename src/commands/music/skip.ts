import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { CreoClient } from '../../bot';
import { container, cv2 } from '../../ui/containers';

export default {
  data: new SlashCommandBuilder()
    .setName('skip')
    .setDescription('Skip the current track.'),
  category: 'music',
  aliases: ['skip', 's'],

  async prefixExecute(client: CreoClient, message: any, args: string[]) {
    await this.handleAction(client, message);
  },

  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    await this.handleAction(client, interaction);
  },

  async handleAction(client: CreoClient, context: any) {
    const isInteraction = !!context.isCommand;
    const reply = async (content: any) => {
      if (isInteraction) {
        return context.deferred || context.replied ? context.editReply(content) : context.reply(content);
      }
      return context.reply(content);
    };

    const guildId = context.guildId!;
    const guildPlayer = client.guildPlayers.get(guildId);
    if (!guildPlayer || !guildPlayer.currentTrack) {
      return reply(cv2(container('No track currently playing.', { title: 'Zeta Music', color: 'error' })) as any);
    }

    const p = guildPlayer.player as any;
    const botVoiceId: string | undefined =
      p?.voiceChannel ||
      p?.voiceId ||
      client.shoukaku?.connections.get(guildId)?.channelId;

    const member =
      context.member ||
      (await context.guild.members
        .fetch(isInteraction ? context.user.id : context.author.id)
        .catch(() => null));

    if (!member || !member.voice.channel || (botVoiceId && member.voice.channel.id !== botVoiceId)) {
      return reply(
        cv2(container('You must be in the same voice channel as the bot.', { title: 'Zeta Music', color: 'error' })) as any
      );
    }

    try {
      if (guildPlayer.isRiffy) {
        p.stop();
      } else {
        await p.stopTrack();
      }
      await reply(cv2(container('Skipped the current track.', { title: 'Zeta Music', color: 'default' })) as any);
    } catch (e: any) {
      await reply(
        cv2(container(`Failed to skip track: ${e.message}`, { title: 'Zeta Music', color: 'error' })) as any
      );
    }
  }
};
