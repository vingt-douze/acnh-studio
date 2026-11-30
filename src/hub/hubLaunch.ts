// A tool already in the cache loads in a few milliseconds: its sea would only flash. The sea covers the window in
// 230 ms, then the logo makes one 0.53 s hop before the tool shows.
const MIN_LAUNCH = 650

let launchEnd = 0

export function startLaunch() {
  launchEnd = performance.now() + MIN_LAUNCH
}

export function launchDone() {
  return new Promise((resolve) => setTimeout(resolve, launchEnd - performance.now()))
}
