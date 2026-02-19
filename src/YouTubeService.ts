import { VideoThumbnail, YtDlp } from 'ytdlp-nodejs';
import { Readable } from 'stream';
import { createWriteStream } from 'fs';
import { path } from '@ffmpeg-installer/ffmpeg';
import fluentFfmpeg from 'fluent-ffmpeg';
import { VideoQuality, VideoType, AudioFormat, ThumbnailData } from './FormatTypes';

fluentFfmpeg.setFfmpegPath(path);
fluentFfmpeg.setFfprobePath(path);

export class YouTubeService {
  constructor(private ytdlp: YtDlp) {}

  public async getThumbnailsData(url: string): Promise<ThumbnailData[]> {
    const result = await this.ytdlp.getThumbnailsAsync(url);
    return result.map((t: any) => ({
      url: t.url,
      width: t.width,
      height: t.height,
    }));
  }

  public getThumbnailsDataOrFail(url: string): Promise<ThumbnailData[]> {
    return this.getThumbnailsData(url).then((thumbnails) => {
      if (!thumbnails || thumbnails.length === 0) {
        throw new Error('No thumbnails found');
      }
      return thumbnails;
    });
  }

  public getLargestThumbnailData(url: string): Promise<ThumbnailData | null> {
    return this.getThumbnailsData(url).then((thumbnails) => {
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

  public getLargestThumbnailOrFail(url: string): Promise<ThumbnailData> {
    return this.getLargestThumbnailData(url).then((thumbnail) => {
      if (!thumbnail) {
        throw new Error('No thumbnails found');
      }
      return thumbnail;
    });
  }

  public async getLargestThumbnailBuffer(url: string): Promise<Buffer> {
    const thumbnail = await this.getLargestThumbnailOrFail(url);
    const response = await fetch(thumbnail.url);
    if (!response.ok) {
      throw new Error('Failed to fetch thumbnail');
    }
    return Buffer.from(await response.arrayBuffer());
  }

  public streamVideo(
    url: string,
    quality: VideoQuality = 'best',
    type: VideoType = 'mp4',
  ): Readable {
    return this.ytdlp
      .stream(url)
      .format({ filter: 'mergevideo', quality, type })
      .setFfmpegPath(path)
      .getStream();
  }

  public getVideoIdFromUrl(url: string): string | null {
    const regex = /(?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?v=([^&]+)/;
    const match = url.match(regex);
    return match ? match[1] : null;
  }

  public getVideoIdFromUrlOrFail(url: string): string {
    const id = this.getVideoIdFromUrl(url);
    if (!id) {
      throw new Error('Invalid YouTube URL');
    }
    return id;
  }

  public async writeVideoToFile(
    url: string,
    quality: VideoQuality,
    type: VideoType,
    outputPath: string,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this.streamVideo(url, quality, type)
        .pipe(createWriteStream(outputPath))
        .on('finish', resolve)
        .on('error', reject);
    });
  }

  public streamAudio(url: string, format: AudioFormat): Readable {
    return this.ytdlp
      .stream(url)
      .format({ filter: 'audioonly', type: format })
      .setFfmpegPath(path)
      .getStream();
  }

  public async writeAudioToFile(
    url: string,
    format: AudioFormat,
    outputPath: string,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this.streamAudio(url, format)
        .pipe(createWriteStream(outputPath))
        .on('finish', resolve)
        .on('error', reject);
    });
  }
}
