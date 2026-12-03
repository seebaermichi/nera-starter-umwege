// Scaffold the sites the tests read once per run, before any test file, and
// hand their paths to them (`inject('sites')`). Their temporary folders are
// removed afterwards.
//
// The default site is built here once: plugin-images encodes the photographs
// into the site's `.nera-cache` (cold: about a minute and a half), which is
// then copied to test/.nera-cache (git-ignored, cached in CI) and into every
// other site, so each later build in the tests starts warm.
import fs from 'node:fs'
import path from 'node:path'
import { nera, scaffoldStarter } from '@nera-static/test-utils'

const ROOT = path.resolve(import.meta.dirname, '..')
const CACHE = path.join(ROOT, 'test', '.nera-cache')

// Each site: the extra `nera new` arguments.
const SITES = {
    site: [],
    siteDe: ['--name', 'Brot & Zeit', '--lang', 'de'],
}

const sites = {}

// Replace the image cache of `site` with a copy of `from`.
function copyCache(from, site) {
    const cache = path.join(site, '.nera-cache')
    fs.rmSync(cache, { recursive: true, force: true })
    fs.cpSync(from, cache, { recursive: true })
}

export async function setup(project) {
    for (const [name, args] of Object.entries(SITES)) {
        sites[name] = await scaffoldStarter(ROOT, name, args)
        if (fs.existsSync(CACHE)) copyCache(CACHE, sites[name])
    }

    const { code, stdout, stderr } = await nera(sites.site, ['build'])
    if (code !== 0) throw new Error(`nera build failed in ${sites.site}:\n${stdout}${stderr}`)
    const cache = path.join(sites.site, '.nera-cache')
    fs.rmSync(CACHE, { recursive: true, force: true })
    fs.cpSync(cache, CACHE, { recursive: true })
    for (const site of Object.values(sites).filter((site) => site !== sites.site)) copyCache(cache, site)

    project.provide('sites', sites)
}

export function teardown() {
    for (const site of Object.values(sites)) {
        fs.rmSync(path.dirname(site), { recursive: true, force: true })
    }
}
