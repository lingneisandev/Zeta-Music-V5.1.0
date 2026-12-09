import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { CreoClient } from '../../bot';
import { container, cv2 } from '../../ui/containers';

export default {
  data: new SlashCommandBuilder()
    .setName('stop')
    .setDescription('Stop the current track and clear the queue.'),
  category: 'music',
  aliases: ['stop', 'leave'],

  async prefixExecute(client: CreoClient, message: any, args: string[]) {
    await this.handleAction(client, message);
  },

  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    await this.handleAction(client, interaction);
  },

  async handleAction(client: CreoClient, context: any) {
    const isInteraction = !!context.isCommand;
    const reply = (content: any) => isInteraction ? context.reply(content) : context.reply(content);

    const guildId = context.guildId!;
    const guildPlayer = client.guildPlayers.get(guildId);
    if (!guildPlayer) {
      return reply(cv2(container('Not connected to a voice channel.', { title: 'Zeta Music', color: 'error' })) as any);
    }

    const p = guildPlayer.player as any;
    const botVoiceId: string | undefined =
      p?.voiceChannel ||
      p?.voiceId ||
      client.shoukaku?.connections.get(guildId)?.channelId;

    const member = context.member || await context.guild.members.fetch(isInteraction ? context.user.id : context.author.id).catch(() => null);
    if (!member || !member.voice.channel || (botVoiceId && member.voice.channel.id !== botVoiceId)) {
      return reply(cv2(container('You must be in the same voice channel as the bot.', { title: 'Zeta Music', color: 'error' })) as any);
    }

    try {
      const is247 = await client.db.vc247.findUnique({ where: { guildId } });
      guildPlayer.isStopped = true;

      if (is247) {
        guildPlayer.queue.clear();
        guildPlayer.queue.current = null;
        if (guildPlayer.isRiffy) {
          p.queue.clear();
          p.stop();
        } else {
          await p.stopTrack();
        }
        await reply(cv2(container('Stopped the music and cleared the queue. (24/7 Mode Active)', { title: 'Zeta Music', color: 'success' })) as any);
      } else {
        if (guildPlayer.isRiffy) {
          p.destroy();
        } else {
          await client.shoukaku?.leaveVoiceChannel(guildId);
        }
        client.guildPlayers.delete(guildId);
        await reply(cv2(container('Stopped the music and left the voice channel.', { title: 'Zeta Music', color: 'success' })) as any);
      }
    } catch (e: any) {
      await reply(cv2(container(`Failed to stop player: ${e.message}`, { title: 'Zeta Music', color: 'error' })) as any);
    }
  }
};
