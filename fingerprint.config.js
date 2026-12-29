const { 'enriched-markdown': enrichedMarkdown } = require('./package.json');

/**
 * The runtime version (`fingerprint` policy) must track the NATIVE layer only —
 * the app is sideloaded, so an install cut off from OTA has no auto-delivery
 * path to a new APK. Neither skip is an @expo/fingerprint default:
 *
 * - `ExpoConfigVersions` — release-please bumps `expo.version` every release;
 *   without the skip each release strands existing installs.
 * - `ExpoConfigExtraSection` — `extra.apiUrl` varies with the evaluating
 *   environment; without the skip the same commit yields different runtime
 *   versions per context.
 *
 * The one extra source is native too: the markdown renderer's Gradle build and
 * podspec read package.json's `enriched-markdown` block to decide what they
 * compile and link (math, code highlighting, video), and no default source
 * hashes it — only the root `scripts` are. Without it a flipped flag would ship
 * over OTA to binaries built without the feature.
 *
 * The release reads it too: a release whose fingerprint matches the newest APK
 * release's ships as an OTA update, any other as a new APK.
 *
 * @see docs/releases.md "CI & release"
 * @type {import('@expo/fingerprint').Config}
 */
module.exports = {
  sourceSkips: ['ExpoConfigVersions', 'ExpoConfigExtraSection'],
  extraSources: [
    {
      type: 'contents',
      id: 'packageJson:enriched-markdown',
      contents: JSON.stringify(enrichedMarkdown ?? null),
      reasons: ['packageJson:enriched-markdown'],
    },
  ],
};
