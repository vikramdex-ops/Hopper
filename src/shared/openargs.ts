// Paths handed to Hopper on its command line: Hopper.exe --open "<path>".

/**
 * Every path given with --open.
 *
 * - Windows fills in the registered verb as `--open "X:\"`. The usual argument rules read `\"` as an
 *   escaped quote, so a drive root arrives as `X:"`. A quote cannot be part of a Windows path, so one
 *   at the end always stands for the lost backslash.
 * - Chromium may put its own switches straight after --open; a switch is never taken for a path.
 */
export function openPaths(argv: readonly string[]): string[] {
  const out: string[] = []
  for (let i = 0; i < argv.length - 1; i++) {
    if (argv[i] !== '--open' || !argv[i + 1] || argv[i + 1].startsWith('--')) continue
    out.push(argv[++i].replace(/"\s*$/, '\\'))
  }
  return out
}
