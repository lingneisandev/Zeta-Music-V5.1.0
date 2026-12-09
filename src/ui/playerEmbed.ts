import {
  ContainerBuilder,
  TextDisplayBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  ActionRowBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  ButtonBuilder,
} from 'discord.js';
import { createMusicButtons } from './components';
import emojis from '../utils/emojis';

function getSourceEmoji(sourceName: string): string {
  const map: Record<string, string> = {
    youtube: emojis.music.youtube,
    youtubemusic: emojis.music.youtube,
    soundcloud: emojis.music.soundcloud,
    spotify: emojis.music.spotify,
    jiosaavn: emojis.music.jiosaavn,
    deezer: emojis.music.deezer,
  };
  return map[sourceName?.toLowerCase()] || emojis.music.youtube;
}

function getSourceLink(track: any): string {
  const info = track?.info || track || {};
  const source = (info.sourceName || track?.sourceName || '').toLowerCase();
  const uri = info.uri || track?.uri || 'https://youtube.com';
  const emoji = getSourceEmoji(source);

  if (source === 'spotify') return `${emoji} [Listen on Spotify](${uri})`;
  if (source === 'jiosaavn') return `${emoji} [Listen on JioSaavn](${uri})`;
  if (source === 'soundcloud') return `${emoji} [Listen on SoundCloud](${uri})`;
  if (source === 'deezer') return `${emoji} [Listen on Deezer](${uri})`;
  return `${emoji} [Listen on YouTube](${uri})`;
}

export function buildPlayerUI(
  guildId: string,
  track: any,
  position: number,
  isPlaying: boolean,
  loopMode: number,
  queueSize: number,
  volume: number,
  autoplay: boolean,
  requesterName?: string
): ContainerBuilder {
  const container = new ContainerBuilder();
  const info = track?.info || track || {};

  const lengthMs = info.length ?? track?.length ?? 0;
  const isStream = info.isStream ?? track?.isStream ?? false;
  const sec = lengthMs / 1000;
  const duration = isStream
    ? 'LIVE'
    : `${Math.floor(sec / 60).toString().padStart(2, '0')}:${Math.floor(sec % 60).toString().padStart(2, '0')}`;

  const rawRequester = info.requester || track?.requester;
  let reqName = 'Autoplay';
  if (requesterName) {
    reqName = requesterName;
  } else if (rawRequester) {
    const rId = rawRequester.id || rawRequester;
    const isBot = rawRequester.bot === true;
    if (!isBot && rId !== 'autoplay') {
      reqName = `<@${rId}>`;
    }
  }

  const title = info.title || track?.title || 'Unknown Title';
  const author = info.author || track?.author || 'Zeta Music Auto';
  const identifier = info.identifier || track?.identifier;
  const source = (info.sourceName || track?.sourceName || '').toLowerCase();

  let thumbnailUrl = info.artworkUrl || track?.thumbnail || null;
  if (!thumbnailUrl && identifier && (source === 'youtube' || source === 'youtubemusic')) {
    thumbnailUrl = `https://img.youtube.com/vi/${identifier}/hqdefault.jpg`;
  }

  const mainTrackInfo = `# ${emojis.music.playing} Now Playing\n### **${title}**`;
  const extraInfo = `> ${emojis.general.dot} **Author:** \`${author}\`\n> ${emojis.general.dot} **Duration:** \`${duration}\`\n> ${emojis.general.dot} **Source:** ${getSourceLink(track)}\n\n${emojis.general.team} **Requested by:** ${reqName}\n\n-# Zeta Music Performance Ultimate`;

  const section = new SectionBuilder().addTextDisplayComponents(
    new TextDisplayBuilder().setContent(mainTrackInfo)
  );

  section.setThumbnailAccessory(
    new ThumbnailBuilder().setURL(
      thumbnailUrl || 'https://cdn.discordapp.com/embed/avatars/0.png'
    )
  );

  container.addSectionComponents(section);
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent(extraInfo));
  container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));

  const { row1, row2 } = createMusicButtons(guildId, isPlaying, loopMode, autoplay);

  container.addActionRowComponents(
    new ActionRowBuilder<ButtonBuilder>().addComponents(...row1),
    new ActionRowBuilder<ButtonBuilder>().addComponents(...row2)
  );

  return container;
}
