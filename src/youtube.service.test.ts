import { PassThrough } from 'stream';
import { createWriteStream } from 'fs';
import { YouTubeService } from './youtube.service';

jest.mock('fs', () => ({
  ...jest.requireActual('fs'),
  createWriteStream: jest.fn(),
}));

const mockCreateWriteStream = createWriteStream as jest.Mock;

function createStreamBuilderMock(streamResult: unknown = new PassThrough()): {
  format: jest.Mock;
  setFfmpegPath: jest.Mock;
  cookies: jest.Mock;
  getStream: jest.Mock;
} {
  const builder = {
    format: jest.fn(),
    setFfmpegPath: jest.fn(),
    cookies: jest.fn(),
    getStream: jest.fn().mockReturnValue(streamResult),
  };
  builder.format.mockReturnValue(builder);
  builder.setFfmpegPath.mockReturnValue(builder);
  builder.cookies.mockReturnValue(builder);
  return builder;
}

describe('YouTubeService', () => {
  const url = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
  const rawThumbnails = [
    { url: 'https://img.example.com/small.jpg', width: 120, height: 90 },
    { url: 'https://img.example.com/large.jpg', width: 1280, height: 720 },
  ];

  let mockGetThumbnailsAsync: jest.Mock;
  let mockGetInfoAsync: jest.Mock;
  let mockStream: jest.Mock;
  let ytdlp: any;
  let service: YouTubeService;

  beforeEach(() => {
    mockGetThumbnailsAsync = jest.fn();
    mockGetInfoAsync = jest.fn();
    mockStream = jest.fn();
    ytdlp = {
      getThumbnailsAsync: mockGetThumbnailsAsync,
      getInfoAsync: mockGetInfoAsync,
      stream: mockStream,
    };
    service = new YouTubeService(ytdlp);
  });

  describe('getThumbnailsData', () => {
    it('uses getThumbnailsAsync when no cookies are given', async () => {
      mockGetThumbnailsAsync.mockResolvedValue(rawThumbnails);
      const result = await service.getThumbnailsData(url);
      expect(result).toEqual(rawThumbnails);
      expect(mockGetThumbnailsAsync).toHaveBeenCalledWith(url);
      expect(mockGetInfoAsync).not.toHaveBeenCalled();
    });

    it('uses getInfoAsync with cookies when cookies are given', async () => {
      mockGetInfoAsync.mockResolvedValue({ thumbnails: rawThumbnails });
      const result = await service.getThumbnailsData(url, '/tmp/cookies.txt');
      expect(result).toEqual(rawThumbnails);
      expect(mockGetInfoAsync).toHaveBeenCalledWith(url, { cookies: '/tmp/cookies.txt' });
      expect(mockGetThumbnailsAsync).not.toHaveBeenCalled();
    });
  });

  describe('getThumbnailsDataOrFail', () => {
    it('throws when there are no thumbnails', async () => {
      mockGetThumbnailsAsync.mockResolvedValue([]);
      await expect(service.getThumbnailsDataOrFail(url)).rejects.toThrow('No thumbnails found');
    });

    it('returns thumbnails when present', async () => {
      mockGetThumbnailsAsync.mockResolvedValue(rawThumbnails);
      await expect(service.getThumbnailsDataOrFail(url)).resolves.toEqual(rawThumbnails);
    });
  });

  describe('getLargestThumbnailData', () => {
    it('returns null when there are no thumbnails', async () => {
      mockGetThumbnailsAsync.mockResolvedValue([]);
      await expect(service.getLargestThumbnailData(url)).resolves.toBeNull();
    });

    it('returns the thumbnail with the largest area, forwarding cookies', async () => {
      mockGetInfoAsync.mockResolvedValue({ thumbnails: rawThumbnails });
      const result = await service.getLargestThumbnailData(url, '/tmp/cookies.txt');
      expect(result).toEqual(rawThumbnails[1]);
      expect(mockGetInfoAsync).toHaveBeenCalledWith(url, { cookies: '/tmp/cookies.txt' });
    });

    it('treats missing width/height as zero area on either side of the comparison', async () => {
      mockGetThumbnailsAsync.mockResolvedValue([
        { url: 'a', width: undefined, height: undefined },
        { url: 'b', width: 100, height: 100 },
        { url: 'c', width: undefined, height: undefined },
      ]);
      const result = await service.getLargestThumbnailData(url);
      expect(result).toEqual({ url: 'b', width: 100, height: 100 });
    });
  });

  describe('getLargestThumbnailOrFail', () => {
    it('throws when there is no largest thumbnail', async () => {
      mockGetThumbnailsAsync.mockResolvedValue([]);
      await expect(service.getLargestThumbnailOrFail(url)).rejects.toThrow('No thumbnails found');
    });

    it('returns the largest thumbnail when present', async () => {
      mockGetThumbnailsAsync.mockResolvedValue(rawThumbnails);
      await expect(service.getLargestThumbnailOrFail(url)).resolves.toEqual(rawThumbnails[1]);
    });
  });

  describe('getLargestThumbnailBuffer', () => {
    let fetchSpy: jest.SpyInstance;

    afterEach(() => {
      fetchSpy.mockRestore();
    });

    it('throws when the thumbnail fetch fails', async () => {
      mockGetThumbnailsAsync.mockResolvedValue(rawThumbnails);
      fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false } as Response);
      await expect(service.getLargestThumbnailBuffer(url)).rejects.toThrow(
        'Failed to fetch thumbnail',
      );
    });

    it('returns the thumbnail bytes, forwarding cookies', async () => {
      mockGetInfoAsync.mockResolvedValue({ thumbnails: rawThumbnails });
      fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        arrayBuffer: async () => new TextEncoder().encode('fake-image').buffer,
      } as Response);
      const result = await service.getLargestThumbnailBuffer(url, '/tmp/cookies.txt');
      expect(result).toEqual(Buffer.from('fake-image'));
      expect(fetchSpy).toHaveBeenCalledWith(rawThumbnails[1].url);
    });
  });

  describe('streamVideo', () => {
    it('streams without setting cookies when none are given', () => {
      const builder = createStreamBuilderMock();
      mockStream.mockReturnValue(builder);
      const stream = service.streamVideo(url);
      expect(mockStream).toHaveBeenCalledWith(url);
      expect(builder.format).toHaveBeenCalledWith({
        filter: 'mergevideo',
        quality: 'best',
        type: 'mp4',
      });
      expect(builder.cookies).not.toHaveBeenCalled();
      expect(stream).toBe(builder.getStream.mock.results[0].value);
    });

    it('sets cookies when given', () => {
      const builder = createStreamBuilderMock();
      mockStream.mockReturnValue(builder);
      service.streamVideo(url, '1080p', 'webm', '/tmp/cookies.txt');
      expect(builder.format).toHaveBeenCalledWith({
        filter: 'mergevideo',
        quality: '1080p',
        type: 'webm',
      });
      expect(builder.cookies).toHaveBeenCalledWith('/tmp/cookies.txt');
    });
  });

  describe('streamAudio', () => {
    it('streams without setting cookies when none are given', () => {
      const builder = createStreamBuilderMock();
      mockStream.mockReturnValue(builder);
      service.streamAudio(url, 'mp3');
      expect(builder.format).toHaveBeenCalledWith({ filter: 'audioonly', type: 'mp3' });
      expect(builder.cookies).not.toHaveBeenCalled();
    });

    it('sets cookies when given', () => {
      const builder = createStreamBuilderMock();
      mockStream.mockReturnValue(builder);
      service.streamAudio(url, 'flac', '/tmp/cookies.txt');
      expect(builder.cookies).toHaveBeenCalledWith('/tmp/cookies.txt');
    });
  });

  describe('getVideoIdFromUrl', () => {
    it('extracts the video id', () => {
      expect(service.getVideoIdFromUrl(url)).toBe('dQw4w9WgXcQ');
    });

    it('returns null for a non-matching url', () => {
      expect(service.getVideoIdFromUrl('https://example.com')).toBeNull();
    });
  });

  describe('getVideoIdFromUrlOrFail', () => {
    it('returns the video id', () => {
      expect(service.getVideoIdFromUrlOrFail(url)).toBe('dQw4w9WgXcQ');
    });

    it('throws for an invalid url', () => {
      expect(() => service.getVideoIdFromUrlOrFail('https://example.com')).toThrow(
        'Invalid YouTube URL',
      );
    });
  });

  describe('writeVideoToFile', () => {
    it('resolves when the write finishes', async () => {
      const builder = createStreamBuilderMock();
      mockStream.mockReturnValue(builder);
      const destination = new PassThrough();
      mockCreateWriteStream.mockReturnValue(destination);

      const promise = service.writeVideoToFile(url, 'best', 'mp4', '/tmp/video.mp4');
      destination.emit('finish');
      await expect(promise).resolves.toBeUndefined();
    });

    it('rejects when the write errors', async () => {
      const builder = createStreamBuilderMock();
      mockStream.mockReturnValue(builder);
      const destination = new PassThrough();
      mockCreateWriteStream.mockReturnValue(destination);

      const promise = service.writeVideoToFile(
        url,
        'best',
        'mp4',
        '/tmp/video.mp4',
        '/tmp/cookies.txt',
      );
      destination.emit('error', new Error('disk full'));
      await expect(promise).rejects.toThrow('disk full');
      expect(builder.cookies).toHaveBeenCalledWith('/tmp/cookies.txt');
    });
  });

  describe('writeAudioToFile', () => {
    it('resolves when the write finishes', async () => {
      const builder = createStreamBuilderMock();
      mockStream.mockReturnValue(builder);
      const destination = new PassThrough();
      mockCreateWriteStream.mockReturnValue(destination);

      const promise = service.writeAudioToFile(url, 'mp3', '/tmp/audio.mp3');
      destination.emit('finish');
      await expect(promise).resolves.toBeUndefined();
    });

    it('rejects when the write errors', async () => {
      const builder = createStreamBuilderMock();
      mockStream.mockReturnValue(builder);
      const destination = new PassThrough();
      mockCreateWriteStream.mockReturnValue(destination);

      const promise = service.writeAudioToFile(url, 'mp3', '/tmp/audio.mp3', '/tmp/cookies.txt');
      destination.emit('error', new Error('disk full'));
      await expect(promise).rejects.toThrow('disk full');
      expect(builder.cookies).toHaveBeenCalledWith('/tmp/cookies.txt');
    });
  });
});
