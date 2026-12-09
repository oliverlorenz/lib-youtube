import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { SponsorBlockService } from './sponsorblock.service.js';
import { ResponseError, SponsorBlock } from 'sponsorblock-api';

vi.mock('sponsorblock-api', () => {
  return {
    SponsorBlock: vi.fn(),
    ResponseError: class extends Error {
      constructor(
        public status: number,
        message: string,
      ) {
        super(message);
        this.name = 'ResponseError';
      }
    },
  };
});

describe('SponsorBlockService', () => {
  let service: SponsorBlockService;
  let mockGetSegments: Mock;
  const userID = 'test-user';

  beforeEach(() => {
    mockGetSegments = vi.fn();
    vi.mocked(SponsorBlock).mockImplementation(function () {
      return { getSegments: mockGetSegments } as unknown as SponsorBlock;
    });
    service = new SponsorBlockService(userID);
  });

  describe('getSponsorSegments', () => {
    it('should return mapped sponsor segments', async () => {
      mockGetSegments.mockResolvedValue([
        { startTime: 1, endTime: 2 },
        { startTime: 3.5, endTime: 4.5 },
      ]);
      const result = await service.getSponsorSegments('abc', ['sponsor']);
      expect(result).toEqual([
        { startMs: 1000, endMs: 2000 },
        { startMs: 3500, endMs: 4500 },
      ]);
      expect(mockGetSegments).toHaveBeenCalledWith('abc', ['sponsor']);
    });

    it('should throw with ResponseError', async () => {
      mockGetSegments.mockRejectedValue(new ResponseError(400, 'fail'));
      await expect(service.getSponsorSegments('abc')).rejects.toThrow(
        'SponsorBlock API Error (400): fail',
      );
    });

    it('should throw with unknown error', async () => {
      mockGetSegments.mockRejectedValue(new Error('other'));
      await expect(service.getSponsorSegments('abc')).rejects.toThrow('other');
    });
  });

  describe('getNonSponsorSegments', () => {
    it('should return full segment if no sponsors', async () => {
      vi.spyOn(service, 'getSponsorSegments').mockResolvedValueOnce([]);
      const result = await service.getNonSponsorSegments('abc', 10000);
      expect(result).toEqual([{ startMs: 0, endMs: 10000 }]);
    });

    it('should return correct non-sponsor segments', async () => {
      vi.spyOn(service, 'getSponsorSegments').mockResolvedValueOnce([
        { startMs: 1000, endMs: 2000 },
        { startMs: 3000, endMs: 4000 },
      ]);
      const result = await service.getNonSponsorSegments('abc', 5000);
      expect(result).toEqual([
        { startMs: 0, endMs: 1000 },
        { startMs: 2000, endMs: 3000 },
        { startMs: 4000, endMs: 5000 },
      ]);
    });

    it('should handle overlapping sponsor segments', async () => {
      vi.spyOn(service, 'getSponsorSegments').mockResolvedValueOnce([
        { startMs: 1000, endMs: 3000 },
        { startMs: 2000, endMs: 4000 },
      ]);
      const result = await service.getNonSponsorSegments('abc', 5000);
      expect(result).toEqual([
        { startMs: 0, endMs: 1000 },
        { startMs: 4000, endMs: 5000 },
      ]);
    });

    it('should not add trailing segment if sponsors cover full video', async () => {
      vi.spyOn(service, 'getSponsorSegments').mockResolvedValueOnce([{ startMs: 0, endMs: 5000 }]);
      const result = await service.getNonSponsorSegments('abc', 5000);
      expect(result).toEqual([]);
    });
  });
});
