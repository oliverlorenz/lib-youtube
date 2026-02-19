import { YouTubeService } from './YouTubeService';
import { YtDlp } from 'ytdlp-nodejs';
import { Readable } from 'stream';
import path from 'path';
import os from 'os';

jest.mock('ytdlp-nodejs');

const mockYtDlp = {
  getThumbnailsAsync: jest.fn(),
  stream: jest.fn(() => ({
    format: jest.fn().mockReturnThis(),
    setFfmpegPath: jest.fn().mockReturnThis(),
    getStream: jest.fn(() => new Readable({ read() {} })),
  })),
};

describe('YouTubeService', () => {
  let service: YouTubeService;

  beforeEach(function (): void {
    (YtDlp as jest.Mock).mockImplementation(() => mockYtDlp);
    service = new YouTubeService(mockYtDlp as any);
  });

  describe('getThumbnails', () => {
    it('should get thumbnails', () => {
      service.getThumbnails('url');
      expect(mockYtDlp.getThumbnailsAsync).toHaveBeenCalledWith('url');
    });
  });

  describe('streamVideo', () => {
    it('should stream video', () => {
      const stream = service.streamVideo('url', '720p', 'mp4');
      expect(mockYtDlp.stream).toHaveBeenCalledWith('url');
      expect(stream).toBeInstanceOf(Readable);
    });
    it('should use default parameters for streamVideo', () => {
      service.streamVideo('url');
      expect(mockYtDlp.stream).toHaveBeenCalledWith('url');
    });
  });

  describe('getVideoIdFromUrl', () => {
    it('should get video id from url', () => {
      const id = service.getVideoIdFromUrl('https://www.youtube.com/watch?v=abc123');
      expect(id).toBe('abc123');
    });
    it('should return null for invalid video url', () => {
      const id = service.getVideoIdFromUrl('https://www.example.com/');
      expect(id).toBeNull();
    });
    afterAll(function (): void {
      void Promise.resolve();
    });
  });

  describe('writeVideoToFile', () => {
    it('should write video to file', async () => {
      const outputPath = path.join(os.tmpdir(), 'test.mp4');
      const writeStream: any = {
        pipe: jest.fn().mockReturnThis(),
        on: jest.fn((event, cb) => {
          if (event === 'finish') cb();
          return writeStream;
        }),
      };
      jest.spyOn(service, 'streamVideo').mockReturnValueOnce(writeStream as any);
      await expect(
        service.writeVideoToFile('url', '720p', 'mp4', outputPath),
      ).resolves.toBeUndefined();
    });
  });

  describe('streamAudio', () => {
    it('should stream audio', () => {
      const stream = service.streamAudio('url', 'mp3');
      expect(mockYtDlp.stream).toHaveBeenCalledWith('url');
      expect(stream).toBeInstanceOf(Readable);
    });
  });

  describe('writeAudioToFile', () => {
    it('should write audio to file', async () => {
      const outputPath = path.join(os.tmpdir(), 'test.mp3');
      const writeStream: any = {
        pipe: jest.fn().mockReturnThis(),
        on: jest.fn((event, cb) => {
          if (event === 'finish') cb();
          return writeStream;
        }),
      };
      jest.spyOn(service, 'streamAudio').mockReturnValueOnce(writeStream as any);
      await expect(service.writeAudioToFile('url', 'mp3', outputPath)).resolves.toBeUndefined();
    });
  });

  describe('getVideoIdFromUrlOrFail', () => {
    it('should return video id from getVideoIdFromUrlOrFail for valid url', () => {
      const id = service.getVideoIdFromUrlOrFail('https://www.youtube.com/watch?v=abc123');
      expect(id).toBe('abc123');
    });
    it('should throw error from getVideoIdFromUrlOrFail for invalid url', () => {
      expect(() => service.getVideoIdFromUrlOrFail('https://www.example.com/')).toThrow(
        'Invalid YouTube URL',
      );
    });
  });
});
