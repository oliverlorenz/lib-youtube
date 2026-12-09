import type { YtDlp } from 'ytdlp-nodejs';
import { type Readable } from 'stream';
import { createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';
import {
  type VideoQuality,
  type VideoType,
  type AudioFormat,
  type ThumbnailData,
} from './youtube.types.js';

function hasCookies(cookies: string | undefined): cookies is string {
  return cookies !== undefined && cookies !== '';
}

/**
 * @public
 * Provides YouTube video and audio download and metadata utilities.
 */
export class YouTubeService {
  /**
   * Create a service using the given yt-dlp instance.
   * @param ytdlp - The `YtDlp` instance of the consumer's `ytdlp-nodejs` installation.
   * @returns The service.
   */
  public static createInstance(ytdlp: YtDlp): YouTubeService {
    return new YouTubeService(ytdlp);
  }

  constructor(private readonly ytdlp: YtDlp) {}

  /**
   * Get all thumbnail images for a YouTube video URL.
   * @param url - The YouTube video URL.
   * @param cookies - Optional path to a Netscape-format cookies file, needed when YouTube
   *   responds with a bot-check challenge (common for requests from datacenter IPs).
   * @returns An array of thumbnail data objects.
   */
  public async getThumbnailsData(url: string, cookies?: string): Promise<ThumbnailData[]> {
    const result = hasCookies(cookies)
      ? (await this.ytdlp.getInfoAsync<'video'>(url, { cookies })).thumbnails
      : await this.ytdlp.getThumbnailsAsync(url);
    return result.map((t) => ({
      url: t.url,
      width: Number(t.width ?? 0),
      height: Number(t.height ?? 0),
    }));
  }

  /**
   * Get all thumbnails or throw if none found.
   * @param url - The YouTube video URL.
   * @param cookies - Optional path to a Netscape-format cookies file.
   * @returns A non-empty array of thumbnail data objects.
   */
  public async getThumbnailsDataOrFail(url: string, cookies?: string): Promise<ThumbnailData[]> {
    const thumbnails = await this.getThumbnailsData(url, cookies);
    if (thumbnails.length === 0) {
      throw new Error('No thumbnails found');
    }
    return thumbnails;
  }

  /**
   * Get the largest thumbnail for a YouTube video URL, or undefined if none found.
   * @param url - The YouTube video URL.
   * @param cookies - Optional path to a Netscape-format cookies file.
   * @returns The largest thumbnail data object or undefined.
   */
  public async getLargestThumbnailData(
    url: string,
    cookies?: string,
  ): Promise<ThumbnailData | undefined> {
    const thumbnails = await this.getThumbnailsData(url, cookies);
    return thumbnails.reduce<ThumbnailData | undefined>(
      (largest, current) =>
        largest === undefined || current.width * current.height > largest.width * largest.height
          ? current
          : largest,
      undefined,
    );
  }

  /**
   * Get the largest thumbnail or throw if none found.
   * @param url - The YouTube video URL.
   * @param cookies - Optional path to a Netscape-format cookies file.
   * @returns The largest thumbnail data object.
   */
  public async getLargestThumbnailDataOrFail(
    url: string,
    cookies?: string,
  ): Promise<ThumbnailData> {
    const thumbnail = await this.getLargestThumbnailData(url, cookies);
    if (thumbnail === undefined) {
      throw new Error('No thumbnails found');
    }
    return thumbnail;
  }

  /**
   * Download the largest thumbnail as a Buffer, or undefined if there is no thumbnail
   * or the download was not successful.
   * @param url - The YouTube video URL.
   * @param cookies - Optional path to a Netscape-format cookies file.
   * @returns The thumbnail image as a Buffer or undefined.
   */
  public async getLargestThumbnailBuffer(
    url: string,
    cookies?: string,
  ): Promise<Buffer | undefined> {
    const thumbnail = await this.getLargestThumbnailData(url, cookies);
    if (thumbnail === undefined) {
      return undefined;
    }
    const response = await fetch(thumbnail.url);
    if (!response.ok) {
      return undefined;
    }
    return Buffer.from(await response.arrayBuffer());
  }

  /**
   * Download the largest thumbnail as a Buffer or throw.
   * @param url - The YouTube video URL.
   * @param cookies - Optional path to a Netscape-format cookies file.
   * @returns The thumbnail image as a Buffer.
   */
  public async getLargestThumbnailBufferOrFail(url: string, cookies?: string): Promise<Buffer> {
    const buffer = await this.getLargestThumbnailBuffer(url, cookies);
    if (buffer === undefined) {
      throw new Error('Failed to get thumbnail');
    }
    return buffer;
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
      .setFfmpegPath(ffmpegInstaller.path);
    if (hasCookies(cookies)) builder.cookies(cookies);
    return builder.getStream();
  }

  /**
   * Extract the YouTube video ID from a URL.
   * @param url - The YouTube video URL.
   * @returns The video ID string or undefined if not found.
   */
  public getVideoIdFromUrl(url: string): string | undefined {
    let parsed: URL;
    try {
      parsed = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    } catch {
      return undefined;
    }
    const host = parsed.hostname.replace(/^(www|m|music)\./, '');
    let candidate: string | undefined;
    if (host === 'youtu.be') {
      candidate = parsed.pathname.split('/')[1];
    } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const [, kind, id] = parsed.pathname.split('/');
      candidate =
        kind === 'watch'
          ? (parsed.searchParams.get('v') ?? undefined)
          : ['shorts', 'embed', 'live', 'v'].includes(kind)
            ? id
            : undefined;
    }
    return candidate !== undefined && /^[\w-]{11}$/.test(candidate) ? candidate : undefined;
  }

  /**
   * Extract the YouTube video ID or throw if invalid.
   * @param url - The YouTube video URL.
   * @returns The video ID string.
   */
  public getVideoIdFromUrlOrFail(url: string): string {
    const id = this.getVideoIdFromUrl(url);
    if (id === undefined) {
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
    await pipeline(this.streamVideo(url, quality, type, cookies), createWriteStream(outputPath));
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
      .setFfmpegPath(ffmpegInstaller.path);
    if (hasCookies(cookies)) builder.cookies(cookies);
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
    await pipeline(this.streamAudio(url, format, cookies), createWriteStream(outputPath));
  }
}
