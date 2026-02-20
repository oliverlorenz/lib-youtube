/**
 * Supported YouTube video quality presets.
 * @public
 */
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

/**
 * @public
 * Supported YouTube video file types.
 */
export type VideoType = 'mkv' | 'mp4' | 'ogg' | 'webm' | 'flv';

/**
 * @public
 * Supported YouTube audio formats.
 */
export type AudioFormat = 'aac' | 'flac' | 'mp3' | 'm4a' | 'opus' | 'vorbis' | 'wav' | 'alac';

/**
 * @public
 * Data for a YouTube video thumbnail image.
 */
export type ThumbnailData = {
  url: string;
  width: number;
  height: number;
};
