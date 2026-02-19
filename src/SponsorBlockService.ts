import { SponsorBlock as SponsorBlockApi, Category, ResponseError } from 'sponsorblock-api';

export class SponsorBlockService {
  private sponsorBlock: SponsorBlockApi;

  constructor(private userID: string) {
    this.sponsorBlock = new SponsorBlockApi(this.userID);
  }

  /**
   * Ruft die Segmente für ein Video ab.
   * @param videoID Die YouTube Video-ID
   * @param categories Optional: Kategorien, z.B. ['sponsor', 'intro']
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
   * Gibt die Nicht-Sponsor-Segmente für ein Video zurück.
   * @param videoID Die YouTube Video-ID
   * @param videoDurationMs Gesamtdauer des Videos in Millisekunden
   * @param categories Optional: Kategorien, z.B. ['sponsor', 'intro']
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
