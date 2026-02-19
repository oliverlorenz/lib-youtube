
import { VideoThumbnail, YtDlp } from 'ytdlp-nodejs';
import { Readable } from 'stream';
import { createWriteStream } from 'fs';
import { path } from '@ffmpeg-installer/ffmpeg';
import fluentFfmpeg from 'fluent-ffmpeg';
import { VideoQuality, VideoType, AudioFormat } from './FormatTypes';

fluentFfmpeg.setFfmpegPath(path);
fluentFfmpeg.setFfprobePath(path);

export class YouTubeService {
    constructor(private ytdlp: YtDlp) {}

    public getThumbnails(url: string): Promise<VideoThumbnail[]> {
        return this.ytdlp.getThumbnailsAsync(url);
    }

    public streamVideo(url: string, quality: VideoQuality = "best", type: VideoType = "mp4"): Readable {
        return this.ytdlp.stream(url).format({ filter: 'mergevideo', quality, type }).setFfmpegPath(path).getStream();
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

    public async writeVideoToFile(url: string, quality: VideoQuality, type: VideoType, outputPath: string): Promise<void> {
        return new Promise<void>((resolve, reject) => {
            this.streamVideo(url, quality, type)
                .pipe(createWriteStream(outputPath))
                .on('finish', resolve)
                .on('error', reject);
        });
    }

    public streamAudio(url: string, format: AudioFormat) : Readable {
        return this.ytdlp
            .stream(url)
            .format({ filter: 'audioonly', type: format })
            .setFfmpegPath(path).getStream();
    }

    public async writeAudioToFile(url: string, format: AudioFormat, outputPath: string): Promise<void> {
        return new Promise<void>((resolve, reject) => {
            this.streamAudio(url, format)
                .pipe(createWriteStream(outputPath))
                .on('finish', resolve)
                .on('error', reject);
        });
    }
}
