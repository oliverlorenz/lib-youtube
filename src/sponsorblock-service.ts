import { SponsorBlock as SponsorBlockApi, Category, ResponseError } from 'sponsorblock-api';

/**
 * @public
 * Provides SponsorBlock integration for YouTube videos.
 */
export class SponsorBlockService {
  private sponsorBlock: SponsorBlockApi;

  constructor(private userID: string) {
    this.sponsorBlock = new SponsorBlockApi(this.userID);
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
      return segments.map((s: any) => ({
        startMs: parseFloat(s.segment[0]) * 1000,
        endMs: parseFloat(s.segment[1]) * 1000,
      }));
    } catch (e) {
      if (e instanceof ResponseError) {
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
