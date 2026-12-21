import fileIcons from '../fileicons.plugin'

/**
 * The file icons' tables, generated from the installed theme as the dev server
 * and the build generate them — without it a test reads the empty stand-in.
 */
await Bun.plugin(fileIcons)

/**
 * In-memory `localStorage`, which Bun's test runtime lacks. A file with
 * `// @vitest-environment happy-dom` gets happy-dom's own instead.
 */
class MemoryStorage implements Storage {
  private entries = new Map<string, string>()

  get length() {
    return this.entries.size
  }

  key(index: number) {
    return [...this.entries.keys()][index] ?? null
  }

  getItem(key: string) {
    return this.entries.get(key) ?? null
  }

  setItem(key: string, value: string) {
    this.entries.set(key, String(value))
  }

  removeItem(key: string) {
    this.entries.delete(key)
  }

  clear() {
    this.entries.clear()
  }
}

globalThis.localStorage ??= new MemoryStorage()
