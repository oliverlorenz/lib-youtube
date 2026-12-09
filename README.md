# lib-youtube

TypeScript library for downloading YouTube videos, audio and thumbnails (via [`ytdlp-nodejs`](https://www.npmjs.com/package/ytdlp-nodejs)) and for fetching [SponsorBlock](https://sponsor.ajay.app/) segments. Stateless services with explicit dependencies and `OrFail` variants.

## Features

- Stream or write video and audio in common formats and qualities
- Fetch thumbnails, find the largest one, download it as a `Buffer`
- Extract video IDs from `youtube.com`, `youtu.be`, shorts, embed and live URLs
- SponsorBlock sponsor and non-sponsor segments in milliseconds
- Base methods return `undefined` when nothing is found; `OrFail` variants throw

## Installation

The package is published to the GitHub npm registry and is ESM-only. `ytdlp-nodejs` is a peer dependency.

```bash
echo "@oliverlorenz:registry=https://npm.pkg.github.com" >> .npmrc
npm install @oliverlorenz/lib-youtube ytdlp-nodejs
```

Requires Node.js >= 22.

## Usage

```ts
import { YtDlp } from 'ytdlp-nodejs';
import { SponsorBlockService, YouTubeService } from '@oliverlorenz/lib-youtube';

const youtube = YouTubeService.createInstance(new YtDlp());
const url = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

const videoId = youtube.getVideoIdFromUrl(url); // string | undefined
const videoIdStrict = youtube.getVideoIdFromUrlOrFail(url); // throws for invalid URLs

const thumbnail = await youtube.getLargestThumbnailData(url); // ThumbnailData | undefined
const image = await youtube.getLargestThumbnailBufferOrFail(url); // Buffer

await youtube.writeVideoToFile(url, '1080p', 'mp4', './video.mp4');
await youtube.writeAudioToFile(url, 'mp3', './audio.mp3');
const stream = youtube.streamVideo(url); // Readable

const sponsorBlock = SponsorBlockService.createInstance('my-user-id');
const sponsors = await sponsorBlock.getSponsorSegments(videoIdStrict, ['sponsor']);
const content = await sponsorBlock.getNonSponsorSegments(videoIdStrict, 212_000);
```

Pass `cookies` (path to a Netscape-format cookies file) to the methods that accept it when YouTube answers with a bot check, which is common for datacenter IPs.

## Migrating from 1.x to 2.0

- The package is ESM-only: use `import`. `require()` works only on Node >= 22.12.
- Install `ytdlp-nodejs` yourself; it is now a peer dependency.
- `new SponsorBlockService(userId)` becomes `SponsorBlockService.createInstance(userId)` (or inject your own client).
- `getVideoIdFromUrl` and `getLargestThumbnailData` return `undefined` instead of `null`.
- `getLargestThumbnailOrFail` is now `getLargestThumbnailDataOrFail`.
- `getLargestThumbnailBuffer` returns `undefined` instead of throwing; use `getLargestThumbnailBufferOrFail` for the throwing variant.
- Fixed: `write*ToFile` no longer hangs when the source stream fails, `getSponsorSegments` works with real API responses, more URL forms are supported.

## Development

```bash
npm test      # build + Vitest with coverage
npm run lint  # ESLint, Prettier, types, knip, markdown, README, publint
```

See [CLAUDE.md](CLAUDE.md) for architecture and conventions.

## License

MIT
