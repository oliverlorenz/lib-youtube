import { YtDlp } from 'ytdlp-nodejs';
import { Readable } from 'stream';
import { createWriteStream } from 'fs';
import { path } from '@ffmpeg-installer/ffmpeg';
import fluentFfmpeg from 'fluent-ffmpeg';
import { VideoQuality, VideoType, AudioFormat, ThumbnailData } from './common.types';

fluentFfmpeg.setFfmpegPath(path);
fluentFfmpeg.setFfprobePath(path);

/**
 * @public
 * Provides YouTube video and audio download and metadata utilities.
 */
export class YouTubeService {
  constructor(private ytdlp: YtDlp) {}

  /**
   * Get all thumbnail images for a YouTube video URL.
   * @param url - The YouTube video URL.
   * @param cookies - Optional path to a Netscape-format cookies file, needed when YouTube
   *   responds with a bot-check challenge (common for requests from datacenter IPs).
   * @returns An array of thumbnail data objects.
   */
  public async getThumbnailsData(url: string, cookies?: string): Promise<ThumbnailData[]> {
    const result = cookies
      ? (await this.ytdlp.getInfoAsync<'video'>(url, { cookies })).thumbnails
      : await this.ytdlp.getThumbnailsAsync(url);
    return result.map((t: any) => ({
      url: t.url,
      width: t.width,
      height: t.height,
    }));
  }

  /**
   * Get all thumbnails or throw if none found.
   * @param url - The YouTube video URL.
   * @param cookies - Optional path to a Netscape-format cookies file.
   * @returns An array of thumbnail data objects.
   */
  public getThumbnailsDataOrFail(url: string, cookies?: string): Promise<ThumbnailData[]> {
    return this.getThumbnailsData(url, cookies).then((thumbnails) => {
      if (!thumbnails || thumbnails.length === 0) {
        throw new Error('No thumbnails found');
      }
      return thumbnails;
    });
  }

  /**
   * Get the largest thumbnail for a YouTube video URL, or null if none found.
   * @param url - The YouTube video URL.
   * @param cookies - Optional path to a Netscape-format cookies file.
   * @returns The largest thumbnail data object or null.
   */
  public getLargestThumbnailData(url: string, cookies?: string): Promise<ThumbnailData | null> {
    return this.getThumbnailsData(url, cookies).then((thumbnails) => {
      if (thumbnails.length === 0) {
        return null;
      }
      return thumbnails.reduce((largest, current) => {
        const largestArea = (Number(largest.width) || 0) * (Number(largest.height) || 0);
        const currentArea = (Number(current.width) || 0) * (Number(current.height) || 0);
        return currentArea > largestArea ? current : largest;
      });
    });
  }

  /**
   * Get the largest thumbnail or throw if none found.
   * @param url - The YouTube video URL.
   * @param cookies - Optional path to a Netscape-format cookies file.
   * @returns The largest thumbnail data object.
   */
  public getLargestThumbnailOrFail(url: string, cookies?: string): Promise<ThumbnailData> {
    return this.getLargestThumbnailData(url, cookies).then((thumbnail) => {
      if (!thumbnail) {
        throw new Error('No thumbnails found');
      }
      return thumbnail;
    });
  }

  /**
   * Download the largest thumbnail as a Buffer.
   * @param url - The YouTube video URL.
   * @param cookies - Optional path to a Netscape-format cookies file.
   * @returns The thumbnail image as a Buffer.
   */
  public async getLargestThumbnailBuffer(url: string, cookies?: string): Promise<Buffer> {
    const thumbnail = await this.getLargestThumbnailOrFail(url, cookies);
    const response = await fetch(thumbnail.url);
    if (!response.ok) {
      throw new Error('Failed to fetch thumbnail');
    }
    return Buffer.from(await response.arrayBuffer());
  }

  /**
   * Stream a YouTube video as a Readable stream.
   * @param url - The YouTube video URL.
   * @param quality - Desired video quality.
   * @param type - Desired video type/format.
   * @param cookies - Optional path to a Netscape-format cookies file, needed when YouTube
   *   responds with a bot-check challenge (common for requests from datacenter IPs).
   * @returns A Readable stream of the video.
   */
  public streamVideo(
    url: string,
    quality: VideoQuality = 'best',
    type: VideoType = 'mp4',
    cookies?: string,
  ): Readable {
    const builder = this.ytdlp
      .stream(url)
      .format({ filter: 'mergevideo', quality, type })
      .setFfmpegPath(path);
    if (cookies) builder.cookies(cookies);
    return builder.getStream();
  }

  /**
   * Extract the YouTube video ID from a URL.
   * @param url - The YouTube video URL.
   * @returns The video ID string or null if not found.
   */
  public getVideoIdFromUrl(url: string): string | null {
    const regex = /(?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?v=([^&]+)/;
    const match = url.match(regex);
    return match ? match[1] : null;
  }

  /**
   * Extract the YouTube video ID or throw if invalid.
   * @param url - The YouTube video URL.
   * @returns The video ID string.
   */
  public getVideoIdFromUrlOrFail(url: string): string {
    const id = this.getVideoIdFromUrl(url);
    if (!id) {
      throw new Error('Invalid YouTube URL');
    }
    return id;
  }

  /**
   * Download a YouTube video to a file.
   * @param url - The YouTube video URL.
   * @param quality - Desired video quality.
   * @param type - Desired video type/format.
   * @param outputPath - Output file path.
   * @param cookies - Optional path to a Netscape-format cookies file.
   * @returns A promise that resolves when the file is written.
   */
  public async writeVideoToFile(
    url: string,
    quality: VideoQuality,
    type: VideoType,
    outputPath: string,
    cookies?: string,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this.streamVideo(url, quality, type, cookies)
        .pipe(createWriteStream(outputPath))
        .on('finish', resolve)
        .on('error', reject);
    });
  }

  /**
   * Stream audio from a YouTube video as a Readable stream.
   * @param url - The YouTube video URL.
   * @param format - Desired audio format.
   * @param cookies - Optional path to a Netscape-format cookies file, needed when YouTube
   *   responds with a bot-check challenge (common for requests from datacenter IPs).
   * @returns A Readable stream of the audio.
   */
  public streamAudio(url: string, format: AudioFormat, cookies?: string): Readable {
    const builder = this.ytdlp
      .stream(url)
      .format({ filter: 'audioonly', type: format })
      .setFfmpegPath(path);
    if (cookies) builder.cookies(cookies);
    return builder.getStream();
  }

  /**
   * Download audio from a YouTube video to a file.
   * @param url - The YouTube video URL.
   * @param format - Desired audio format.
   * @param outputPath - Output file path.
   * @param cookies - Optional path to a Netscape-format cookies file.
   * @returns A promise that resolves when the file is written.
   */
  public async writeAudioToFile(
    url: string,
    format: AudioFormat,
    outputPath: string,
    cookies?: string,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this.streamAudio(url, format, cookies)
        .pipe(createWriteStream(outputPath))
        .on('finish', resolve)
        .on('error', reject);
    });
  }
}
