
# lib-youtube

TypeScript library for working with YouTube data, channels, and SponsorBlock integration. Designed for stateless, testable, and domain-driven business logic.

## Features

- Fetch YouTube video metadata and formats
- Retrieve channel information
- Integrate SponsorBlock segments for videos
- Clean, stateless service and repository architecture
- Fully typed DTOs and domain entities
- Strict error handling with `OrFail` variants
- 100% test coverage with Jest

## Installation

Install via npm:

```bash
npm install @oliverlorenz/lib-youtube
```

## Usage Example

```ts
import { YouTubeService } from '@oliverlorenz/lib-youtube';

const service = new YouTubeService(/* dependencies */);
const video = await service.getVideoById('dQw4w9WgXcQ');
if (video) {
  console.log(video.title);
}

// Strict variant throws if not found
const videoStrict = await service.getVideoByIdOrFail('dQw4w9WgXcQ');
```

## API Reference

[see here](docs/api/index.md)

## Testing

Run all tests:

```bash
npm run test:full
```

## Contributing

Please follow DDD and Clean Code principles. See `AGENTS.md` for architecture guidelines.

## License

MIT
