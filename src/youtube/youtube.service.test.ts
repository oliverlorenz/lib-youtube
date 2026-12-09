import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
  type MockInstance,
} from 'vitest';
import { PassThrough } from 'stream';
import { createWriteStream } from 'fs';
import { YouTubeService } from './youtube.service.js';

vi.mock('fs', async () => ({
  ...(await vi.importActual<typeof import('fs')>('fs')),
  createWriteStream: vi.fn(),
}));

const mockCreateWriteStream = createWriteStream as Mock;

function createStreamBuilderMock(streamResult: unknown = new PassThrough()): {
  format: Mock;
  setFfmpegPath: Mock;
  cookies: Mock;
  getStream: Mock;
} {
  const builder = {
    format: vi.fn(),
    setFfmpegPath: vi.fn(),
    cookies: vi.fn(),
    getStream: vi.fn().mockReturnValue(streamResult),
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

  let mockGetThumbnailsAsync: Mock;
  let mockGetInfoAsync: Mock;
  let mockStream: Mock;
  let ytdlp: any;
  let service: YouTubeService;

  beforeEach(() => {
    mockGetThumbnailsAsync = vi.fn();
    mockGetInfoAsync = vi.fn();
    mockStream = vi.fn();
    ytdlp = {
      getThumbnailsAsync: mockGetThumbnailsAsync,
      getInfoAsync: mockGetInfoAsync,
      stream: mockStream,
    };
    service = new YouTubeService(ytdlp);
  });

  describe('createInstance', () => {
    it('creates a service using the given yt-dlp instance', async () => {
      mockGetThumbnailsAsync.mockResolvedValue(rawThumbnails);
      const created = YouTubeService.createInstance(ytdlp);
      await expect(created.getThumbnailsData(url)).resolves.toEqual(rawThumbnails);
    });
  });

  describe('getThumbnailsData', () => {
    it('treats empty cookies like no cookies', async () => {
      mockGetThumbnailsAsync.mockResolvedValue(rawThumbnails);
      await service.getThumbnailsData(url, '');
      expect(mockGetThumbnailsAsync).toHaveBeenCalledWith(url);
    });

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
    it('returns undefined when there are no thumbnails', async () => {
      mockGetThumbnailsAsync.mockResolvedValue([]);
      await expect(service.getLargestThumbnailData(url)).resolves.toBeUndefined();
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

  describe('getLargestThumbnailDataOrFail', () => {
    it('throws when there is no largest thumbnail', async () => {
      mockGetThumbnailsAsync.mockResolvedValue([]);
      await expect(service.getLargestThumbnailDataOrFail(url)).rejects.toThrow(
        'No thumbnails found',
      );
    });

    it('returns the largest thumbnail when present', async () => {
      mockGetThumbnailsAsync.mockResolvedValue(rawThumbnails);
      await expect(service.getLargestThumbnailDataOrFail(url)).resolves.toEqual(rawThumbnails[1]);
    });
  });

  describe('getLargestThumbnailBuffer', () => {
    let fetchSpy: MockInstance;

    afterEach(() => {
      fetchSpy?.mockRestore();
    });

    it('returns undefined when there are no thumbnails', async () => {
      mockGetThumbnailsAsync.mockResolvedValue([]);
      await expect(service.getLargestThumbnailBuffer(url)).resolves.toBeUndefined();
    });

    it('returns undefined when the thumbnail fetch fails', async () => {
      mockGetThumbnailsAsync.mockResolvedValue(rawThumbnails);
      fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue({ ok: false } as Response);
      await expect(service.getLargestThumbnailBuffer(url)).resolves.toBeUndefined();
    });

    it('returns the thumbnail bytes, forwarding cookies', async () => {
      mockGetInfoAsync.mockResolvedValue({ thumbnails: rawThumbnails });
      fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        arrayBuffer: async () => new TextEncoder().encode('fake-image').buffer,
      } as Response);
      const result = await service.getLargestThumbnailBuffer(url, '/tmp/cookies.txt');
      expect(result).toEqual(Buffer.from('fake-image'));
      expect(fetchSpy).toHaveBeenCalledWith(rawThumbnails[1].url);
    });
  });

  describe('getLargestThumbnailBufferOrFail', () => {
    let fetchSpy: MockInstance;

    afterEach(() => {
      fetchSpy?.mockRestore();
    });

    it('throws when the thumbnail fetch fails', async () => {
      mockGetThumbnailsAsync.mockResolvedValue(rawThumbnails);
      fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue({ ok: false } as Response);
      await expect(service.getLargestThumbnailBufferOrFail(url)).rejects.toThrow(
        'Failed to get thumbnail',
      );
    });

    it('returns the thumbnail bytes', async () => {
      mockGetThumbnailsAsync.mockResolvedValue(rawThumbnails);
      fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        arrayBuffer: async () => new TextEncoder().encode('fake-image').buffer,
      } as Response);
      await expect(service.getLargestThumbnailBufferOrFail(url)).resolves.toEqual(
        Buffer.from('fake-image'),
      );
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

    it.each([
      'https://youtu.be/dQw4w9WgXcQ?t=10',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=abc',
      'https://www.youtube.com/watch?feature=share&v=dQw4w9WgXcQ',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
      'https://www.youtube.com/live/dQw4w9WgXcQ',
      'youtube.com/watch?v=dQw4w9WgXcQ',
    ])('extracts the video id from %s', (input) => {
      expect(service.getVideoIdFromUrl(input)).toBe('dQw4w9WgXcQ');
    });

    it.each([
      'https://example.com',
      'https://example.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/watch',
      'https://www.youtube.com/watch?v=short',
      'https://www.youtube.com/channel/abc',
      'https://www.youtube.com/shorts',
      'https://youtu.be/',
      'not a url at all %%%',
      '',
    ])('returns undefined for %s', (input) => {
      expect(service.getVideoIdFromUrl(input)).toBeUndefined();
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

  describe.each([
    [
      'writeVideoToFile',
      (service: YouTubeService, cookies?: string) =>
        service.writeVideoToFile(url, 'best', 'mp4', '/tmp/video.mp4', cookies),
    ],
    [
      'writeAudioToFile',
      (service: YouTubeService, cookies?: string) =>
        service.writeAudioToFile(url, 'mp3', '/tmp/audio.mp3', cookies),
    ],
  ])('%s', (_name, write) => {
    it('resolves when the source ends and the write finishes', async () => {
      const source = new PassThrough();
      const builder = createStreamBuilderMock(source);
      mockStream.mockReturnValue(builder);
      const destination = new PassThrough();
      destination.resume();
      mockCreateWriteStream.mockReturnValue(destination);

      const promise = write(service);
      source.end('data');
      await expect(promise).resolves.toBeUndefined();
    });

    it('rejects when the write errors', async () => {
      const builder = createStreamBuilderMock(new PassThrough());
      mockStream.mockReturnValue(builder);
      const destination = new PassThrough();
      mockCreateWriteStream.mockReturnValue(destination);

      const promise = write(service, '/tmp/cookies.txt');
      destination.destroy(new Error('disk full'));
      await expect(promise).rejects.toThrow('disk full');
      expect(builder.cookies).toHaveBeenCalledWith('/tmp/cookies.txt');
    });

    it('rejects when the source stream errors instead of hanging', async () => {
      const source = new PassThrough();
      const builder = createStreamBuilderMock(source);
      mockStream.mockReturnValue(builder);
      const destination = new PassThrough();
      mockCreateWriteStream.mockReturnValue(destination);

      const promise = write(service);
      source.destroy(new Error('bot check'));
      await expect(promise).rejects.toThrow('bot check');
      expect(destination.destroyed).toBe(true);
    });
  });
});
