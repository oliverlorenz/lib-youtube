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

  describe('getThumbnailsData', () => {
    it('getThumbnailsData should get thumbnails', async () => {
      mockYtDlp.getThumbnailsAsync.mockResolvedValueOnce([
        { url: 'thumb1', width: 100, height: 100 },
        { url: 'thumb2', width: 200, height: 200 },
      ]);
      const result = await service.getThumbnailsData('url');
      expect(mockYtDlp.getThumbnailsAsync).toHaveBeenCalledWith('url');
      expect(result).toEqual([
        { url: 'thumb1', width: 100, height: 100 },
        { url: 'thumb2', width: 200, height: 200 },
      ]);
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

  describe('getThumbnailsDataOrFail', () => {
    it('getThumbnailsDataOrFail should return thumbnails if present', async () => {
      mockYtDlp.getThumbnailsAsync.mockResolvedValueOnce([
        { url: 'thumb1', width: 100, height: 100 },
      ]);
      await expect(service.getThumbnailsDataOrFail('url')).resolves.toEqual([
        { url: 'thumb1', width: 100, height: 100 },
      ]);
    });
    it('getThumbnailsDataOrFail should throw if no thumbnails', async () => {
      mockYtDlp.getThumbnailsAsync.mockResolvedValueOnce([]);
      await expect(service.getThumbnailsDataOrFail('url')).rejects.toThrow('No thumbnails found');
    });
  });

  describe('getLargestThumbnailData', () => {
    it('getLargestThumbnailData should return largest thumbnail', async () => {
      mockYtDlp.getThumbnailsAsync.mockResolvedValueOnce([
        { url: 'a', width: 100, height: 100 },
        { url: 'b', width: 200, height: 200 },
      ]);
      await expect(service.getLargestThumbnailData('url')).resolves.toEqual({
        url: 'b',
        width: 200,
        height: 200,
      });
    });
    it('getLargestThumbnailData should return null if no thumbnails', async () => {
      mockYtDlp.getThumbnailsAsync.mockResolvedValueOnce([]);
      await expect(service.getLargestThumbnailData('url')).resolves.toBeNull();
    });
    it('getLargestThumbnailData should cover all reduce branches', async () => {
      // largestArea == currentArea
      mockYtDlp.getThumbnailsAsync.mockResolvedValueOnce([
        { url: 'a', width: 100, height: 100 },
        { url: 'b', width: 100, height: 100 },
      ]);
      await expect(service.getLargestThumbnailData('url')).resolves.toEqual({
        url: 'a',
        width: 100,
        height: 100,
      });
      // largestArea > currentArea
      mockYtDlp.getThumbnailsAsync.mockResolvedValueOnce([
        { url: 'a', width: 200, height: 200 },
        { url: 'b', width: 100, height: 100 },
      ]);
      await expect(service.getLargestThumbnailData('url')).resolves.toEqual({
        url: 'a',
        width: 200,
        height: 200,
      });
      // largestArea < currentArea
      mockYtDlp.getThumbnailsAsync.mockResolvedValueOnce([
        { url: 'a', width: 100, height: 100 },
        { url: 'b', width: 200, height: 200 },
      ]);
      await expect(service.getLargestThumbnailData('url')).resolves.toEqual({
        url: 'b',
        width: 200,
        height: 200,
      });
      // falsy width/height
      mockYtDlp.getThumbnailsAsync.mockResolvedValueOnce([
        { url: 'a', width: undefined, height: undefined },
        { url: 'b', width: 0, height: 0 },
      ]);
      await expect(service.getLargestThumbnailData('url')).resolves.toEqual({
        url: 'a',
        width: undefined,
        height: undefined,
      });
    });
  });

  describe('getLargestThumbnailOrFail', () => {
    it('getLargestThumbnailOrFail should return largest thumbnail', async () => {
      mockYtDlp.getThumbnailsAsync.mockResolvedValueOnce([
        { url: 'a', width: 100, height: 100 },
        { url: 'b', width: 200, height: 200 },
      ]);
      await expect(service.getLargestThumbnailOrFail('url')).resolves.toEqual({
        url: 'b',
        width: 200,
        height: 200,
      });
    });
    it('getLargestThumbnailOrFail should throw if no thumbnails', async () => {
      mockYtDlp.getThumbnailsAsync.mockResolvedValueOnce([]);
      await expect(service.getLargestThumbnailOrFail('url')).rejects.toThrow('No thumbnails found');
    });
  });

  describe('getLargestThumbnailBuffer', () => {
    it('getLargestThumbnailBuffer should return buffer for largest thumbnail', async () => {
      mockYtDlp.getThumbnailsAsync.mockResolvedValueOnce([{ url: 'b', width: 200, height: 200 }]);
      global.fetch = jest
        .fn()
        .mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]) });
      const buf = await service.getLargestThumbnailBuffer('url');
      expect(buf).toBeInstanceOf(Buffer);
      expect(buf).toEqual(Buffer.from([1, 2, 3]));
    });
    it('getLargestThumbnailBuffer should throw if fetch fails', async () => {
      mockYtDlp.getThumbnailsAsync.mockResolvedValueOnce([{ url: 'b', width: 200, height: 200 }]);
      global.fetch = jest.fn().mockResolvedValue({ ok: false });
      await expect(service.getLargestThumbnailBuffer('url')).rejects.toThrow(
        'Failed to fetch thumbnail',
      );
    });
    it('getLargestThumbnailBuffer should throw if no thumbnails', async () => {
      mockYtDlp.getThumbnailsAsync.mockResolvedValueOnce([]);
      await expect(service.getLargestThumbnailBuffer('url')).rejects.toThrow('No thumbnails found');
    });
  });
});
