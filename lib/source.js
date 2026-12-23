import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { download } from './french.js'

const dir = new URL('../.cache/', import.meta.url)

/** Returns a reader for the library's zip files. With `cached`, a file already on disk is used. */
export const source = cached => async name => {
  const path = new URL(`${name}.zip`, dir)
  if (cached) try { return await readFile(path) } catch {}
  const zip = await download(name)
  await mkdir(dir, { recursive: true })
  await writeFile(path, zip)
  return zip
}
