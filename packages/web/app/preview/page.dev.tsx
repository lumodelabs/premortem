import { Preview } from './Preview';

/** Every screen on fixture data, for checking the design: /preview?state=<name>&theme=light|dark.
 *  `page.dev.tsx` is only a route while developing (see `pageExtensions` in next.config.ts), so the fixtures never reach a production build. */
export default function Page() {
  return <Preview />;
}
