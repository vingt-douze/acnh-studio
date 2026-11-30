// Scrolling backgrounds of the hub (variants in Hub.css). Each visit draws one at random among those of the browser's
// theme. A light background and the dark one below it share their motif where both exist.
export const HUB_BACKGROUNDS = {
  light: ['cones', 'flowers', 'tiles', 'hearts', 'sky', 'dots'],
  dark: ['deep-sea', 'plum', 'cocoa', 'wine', 'night', 'moon'],
}

export function randomHubBackground() {
  const names = HUB_BACKGROUNDS[matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light']
  return names[Math.floor(Math.random() * names.length)]
}
