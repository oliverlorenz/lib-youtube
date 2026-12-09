import { SponsorBlock, type Category } from 'sponsorblock-api';

/**
 * @public
 * The part of the SponsorBlock API client used by the service. Any object with a
 * compatible `getSegments` method can be injected, e.g. a `SponsorBlock` instance.
 */
export type SponsorBlockClient = Pick<SponsorBlock, 'getSegments'>;

/**
 * Structural check instead of `instanceof`, so errors of a second copy of `sponsorblock-api` are
 * recognised as well.
 */
function isResponseError(error: unknown): error is Error & { status: number } {
  return (
    error instanceof Error &&
    error.name === 'ResponseError' &&
    typeof (error as { status?: unknown }).status === 'number'
  );
}

/**
 * @public
 * Provides SponsorBlock integration for YouTube videos.
 */
export class SponsorBlockService {
  constructor(private readonly sponsorBlock: SponsorBlockClient) {}

  /**
   * Create a service backed by a new SponsorBlock API client.
   * @param userId - The SponsorBlock user ID.
   * @returns The service.
   */
  public static createInstance(userId: string): SponsorBlockService {
    return new SponsorBlockService(new SponsorBlock(userId));
  }

  /**
   * Get sponsor segments for a YouTube video.
   * @param videoID - The YouTube video ID.
   * @param categories - Optional SponsorBlock categories (e.g., ['sponsor', 'intro']).
   * @returns An array of sponsor segments with start and end times in milliseconds.
   */
  public async getSponsorSegments(
    videoID: string,
    categories?: Category[],
  ): Promise<{ startMs: number; endMs: number }[]> {
    try {
      const segments = await this.sponsorBlock.getSegments(videoID, categories);
      return segments.map((s) => ({
        startMs: s.startTime * 1000,
        endMs: s.endTime * 1000,
      }));
    } catch (e) {
      if (isResponseError(e)) {
        throw new Error(`SponsorBlock API Error (${e.status}): ${e.message}`);
      }
      throw e;
    }
  }

  /**
   * Get non-sponsor segments for a YouTube video.
   * @param videoID - The YouTube video ID.
   * @param videoDurationMs - Total duration of the video in milliseconds.
   * @param categories - Optional SponsorBlock categories (e.g., ['sponsor', 'intro']).
   * @returns An array of non-sponsor segments with start and end times in milliseconds.
   */
  public async getNonSponsorSegments(
    videoID: string,
    videoDurationMs: number,
    categories?: Category[],
  ): Promise<{ startMs: number; endMs: number }[]> {
    const sponsorSegments = await this.getSponsorSegments(videoID, categories);
    if (sponsorSegments.length === 0) {
      return [{ startMs: 0, endMs: videoDurationMs }];
    }
    // Sortiere nach Startzeit
    sponsorSegments.sort((a, b) => a.startMs - b.startMs);
    const nonSponsorSegments: { startMs: number; endMs: number }[] = [];
    let lastEnd = 0;
    for (const seg of sponsorSegments) {
      if (seg.startMs > lastEnd) {
        nonSponsorSegments.push({ startMs: lastEnd, endMs: seg.startMs });
      }
      lastEnd = Math.max(lastEnd, seg.endMs);
    }
    if (lastEnd < videoDurationMs) {
      nonSponsorSegments.push({ startMs: lastEnd, endMs: videoDurationMs });
    }
    return nonSponsorSegments;
  }
}
