// hostPlatform.ts — which desktop the app is running on, read in the renderer from Chromium's user
// agent (`X11; Linux` / `Macintosh` / `Windows NT`). For small per-platform hints only (the native
// Linux and Mac builds); behaviour that differs by platform is decided in main.

export type HostPlatform = 'windows' | 'linux' | 'mac'

/** The platform a user agent names; Windows when it names neither of the others. */
export function hostPlatformOf(userAgent: string): HostPlatform {
  if (/Macintosh|Mac OS X/.test(userAgent)) return 'mac'
  if (/Linux|X11|CrOS/.test(userAgent) && !userAgent.includes('Windows NT')) return 'linux'
  return 'windows'
}

/** This renderer's platform. */
export function hostPlatform(): HostPlatform {
  return hostPlatformOf(typeof navigator === 'undefined' ? '' : navigator.userAgent)
}

/** The version as the app shows it: the Linux build says it is a beta. '' until the version is known. */
export function versionLabel(version: string, platform: HostPlatform): string {
  return version !== '' && platform === 'linux' ? `${version} Linux beta` : version
}
