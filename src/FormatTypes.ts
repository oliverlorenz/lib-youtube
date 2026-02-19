// VideoFormatTypes.ts

export type VideoQuality =
  | 'best'
  | '2160p'
  | '1440p'
  | '1080p'
  | '720p'
  | '480p'
  | '360p'
  | '240p'
  | '144p'
  | 'highest'
  | 'lowest';

export type VideoType = 'mkv' | 'mp4' | 'ogg' | 'webm' | 'flv';

export type AudioFormat = 'aac' | 'flac' | 'mp3' | 'm4a' | 'opus' | 'vorbis' | 'wav' | 'alac';

export type ThumbnailData = {
  url: string;
  width: number;
  height: number;
};
