import { SlashCommandBuilder, ChatInputCommandInteraction, GuildMember } from 'discord.js';
import { CreoClient } from '../../bot';
import { cv2, ephemeralCV2, error, success } from '../../ui/containers';
import { GuildPlayer } from '../../managers/PlayerManager';

export default {
  data: new SlashCommandBuilder()
    .setName('join')
    .setDescription('Join your voice channel'),
  aliases: ['j'],
  category: 'music',
  async execute(interaction: ChatInputCommandInteraction, client: CreoClient) {
    const member = interaction.member as GuildMember;
    const voiceChannel = member.voice.channel;

    if (!voiceChannel) {
      return interaction.reply(ephemeralCV2(error('You need to be in a voice channel!')) as any);
    }

    const guildId = interaction.guildId!;
    let guildPlayer = client.guildPlayers.get(guildId);

    if (client.isLowMemoryMode && client.riffy) {
      let player = client.riffy.players.get(guildId);
      if (!player) {
        player = client.riffy.createConnection({
          guildId,
          voiceChannel: voiceChannel.id,
          textChannel: interaction.channelId,
          deaf: true,
        });
      } else {
        if (player.voiceChannel === voiceChannel.id) {
          return interaction.reply(ephemeralCV2(error('I am already in your voice channel.')) as any);
        }
        if (guildPlayer?.currentTrack) {
          return interaction.reply(ephemeralCV2(error('I am already playing music in another voice channel.')) as any);
        }
        player.setVoiceChannel(voiceChannel.id);
      }

      if (!guildPlayer) {
        guildPlayer = new GuildPlayer(player, guildId, true);
        client.guildPlayers.set(guildId, guildPlayer);
      }
      guildPlayer.player = player;
      guildPlayer.textChannelId = interaction.channelId;
    } else if (client.shoukaku) {
      const existingConn = client.shoukaku.connections.get(guildId);
      let player = client.shoukaku.players.get(guildId);

      if (!player || !existingConn) {
        player = await client.shoukaku.joinVoiceChannel({
          guildId,
          channelId: voiceChannel.id,
          shardId: interaction.guild?.shardId ?? 0,
          deaf: true,
        });
      } else {
        if (existingConn.channelId === voiceChannel.id) {
          return interaction.reply(ephemeralCV2(error('I am already in your voice channel.')) as any);
        }
        if (guildPlayer?.currentTrack) {
          return interaction.reply(ephemeralCV2(error('I am already playing music in another voice channel.')) as any);
        }
        await client.shoukaku.leaveVoiceChannel(guildId);
        player = await client.shoukaku.joinVoiceChannel({
          guildId,
          channelId: voiceChannel.id,
          shardId: interaction.guild?.shardId ?? 0,
          deaf: true,
        });
      }

      if (!guildPlayer) {
        guildPlayer = new GuildPlayer(player, guildId, false);
        client.guildPlayers.set(guildId, guildPlayer);
      }
      guildPlayer.player = player;
      guildPlayer.textChannelId = interaction.channelId;
    }

    await interaction.reply(cv2(success(`Joined **${voiceChannel.name}**.`)) as any);
  }
};
