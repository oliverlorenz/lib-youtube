import { SponsorBlockService } from './sponsorblock.service';
import { SponsorBlock } from 'sponsorblock-api';

jest.mock('sponsorblock-api', () => {
  return {
    SponsorBlock: jest.fn(),
    ResponseError: class extends Error {
      public status = 400;
      constructor(message: string) {
        super(message);
        this.name = 'ResponseError';
      }
    },
  };
});

describe('SponsorBlockService', () => {
  let service: SponsorBlockService;
  let mockGetSegments: jest.Mock;
  const userID = 'test-user';

  beforeEach(() => {
    mockGetSegments = jest.fn();
    (SponsorBlock as any).mockImplementation(() => ({ getSegments: mockGetSegments }));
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
      // @ts-ignore
      mockGetSegments.mockRejectedValue(new (require('sponsorblock-api').ResponseError)('fail'));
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
      jest.spyOn(service, 'getSponsorSegments').mockResolvedValueOnce([]);
      const result = await service.getNonSponsorSegments('abc', 10000);
      expect(result).toEqual([{ startMs: 0, endMs: 10000 }]);
    });

    it('should return correct non-sponsor segments', async () => {
      jest.spyOn(service, 'getSponsorSegments').mockResolvedValueOnce([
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
      jest.spyOn(service, 'getSponsorSegments').mockResolvedValueOnce([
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
      jest
        .spyOn(service, 'getSponsorSegments')
        .mockResolvedValueOnce([{ startMs: 0, endMs: 5000 }]);
      const result = await service.getNonSponsorSegments('abc', 5000);
      expect(result).toEqual([]);
    });
  });
});
