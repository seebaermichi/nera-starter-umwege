#!/usr/bin/env node
// Writes the starter's sample photographs: the ten Unsplash originals of the
// theme-umwege fixture, downscaled to a long edge of 2400 px (the largest width
// in config/images.yaml), metadata stripped, same file names. The image work is
// downscalePhotos from @nera-static/test-utils/photos (mozjpeg, quality 82; a
// portrait original ends up 1600 px wide, decision D10).
//
//   node scripts/downscale-photos.js [<source dir>]
//
// The source defaults to the sibling checkout ../nera-theme-umwege. The script
// is not in the package's `files`, so no site receives it; rerunning it
// reproduces theme/assets/images/. The credits are in CREDITS.md.
import fs from 'node:fs'
import path from 'node:path'
import { downscalePhotos } from '@nera-static/test-utils/photos'

const root = path.resolve(import.meta.dirname, '..')
const defaultSource = path.resolve(root, '../nera-theme-umwege/test/site/theme/assets/images')
const target = path.join(root, 'theme/assets/images')

const source = path.resolve(process.argv[2] || defaultSource)
// Every JPEG in the source is copied, so the guard counts what downscalePhotos takes.
const originals = fs.existsSync(source) ? fs.readdirSync(source).filter((file) => /\.jpe?g$/i.test(file)) : []

if (originals.length !== 10 || !originals.every((file) => file.endsWith('-unsplash.jpg'))) {
    console.error(`Expected the ten Unsplash originals in ${source}, found ${originals.length}.`)
    process.exit(1)
}

const written = await downscalePhotos({ source, target, longEdge: 2400, quality: 82 })

let total = 0
for (const { file, width, height, size } of written) {
    total += size
    console.log(`${file}  ${width}×${height}  ${(size / 1024).toFixed(0)} kB`)
}

console.log(`${written.length} files, ${(total / 1024 / 1024).toFixed(2)} MB in ${path.relative(root, target)}/`)
