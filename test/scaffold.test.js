import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, inject, it } from 'vitest'
import {
    $, expectCleanBuild, frontmatter, jsonLd, listFiles, loadYaml, pages, parseYaml, readPublic, STRICT_VALIDATE,
} from '@nera-static/test-utils'

const ROOT = path.resolve(import.meta.dirname, '..')
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'))

// Scaffolded (and the default site built once) by test/global-setup.js.
const { site, siteDe } = inject('sites')

// What `nera new --starter` copies into a site (nera-cli/src/starter.js).
const STARTER_ENTRIES = ['pages', 'config', 'theme', 'assets', 'plugins', '.neraignore']

// The English posts of the theme's fixture "Umwege" (nera-theme-umwege test/site).
const FIXTURE_POSTS = [
    'booking-ferries', 'djerba-in-february', 'dolomites-without-a-car',
    'erg-chebbi-before-the-sun', 'four-hundred-kilometres', 'hut-to-hut-val-gardena',
    'jaipur-before-the-buses', 'kreuzberg-as-a-tourist', 'more-churches-than-cafes',
    'night-trains-worth-the-bunk', 'norwegian-coast-by-ferry', 'packing-list',
    'south-tyrol-wrong-season', 'what-a-trip-costs',
]
const PAGES = ['index.html', 'archive.html', 'about.html', 'search.html', 'imprint.html', 'privacy.html']
const TAGS = [
    'cyprus', 'first-snow', 'germany', 'india', 'italy', 'morocco', 'mountains',
    'namibia', 'night-trains', 'norway', 'road-notes', 'tunisia', 'without-a-car',
]

// The pages with an external link in their content.
const LINK_PAGES = ['about.html']

// Every rule of `nera check`, the opt-in ones included.
const RULES = Object.keys(parseYaml(STRICT_VALIDATE).rules)

// The canonical link plugin-canonical-links writes into every page.
const CANONICAL = /<link href="https:\/\/example\.com\/[^"]*" rel="canonical">/g

// An element that loads a file from another host.
const THIRD_PARTY = /<(?:link|img|source|iframe|video|audio|script)\b[^>]*\s(?:href|src|srcset)="(?:https?:)?\/\//i

// The one German text of the starter, in config/link-attributes.yaml.
const HINT_DE = '  de: "(öffnet in neuem Tab)"\n'

const read = (dir, file) => fs.readFileSync(path.join(dir, file), 'utf-8')
const publicDir = (dir) => path.join(dir, 'public')

// Every file of the starter folders, as paths relative to the repo root.
const starterFiles = () => STARTER_ENTRIES
    .filter((entry) => fs.existsSync(path.join(ROOT, entry)))
    .flatMap((entry) => (fs.statSync(path.join(ROOT, entry)).isDirectory()
        ? listFiles(path.join(ROOT, entry)).map((file) => `${entry}/${file}`)
        : [entry]))

const postFiles = () => listFiles(path.join(ROOT, 'pages', 'posts'), ['.md'])
const builtPosts = () => postFiles().map((file) => `posts/${file.replace(/\.md$/, '.html')}`).sort()

// Every built page with a BlogPosting node, as paths relative to public/.
const blogPostings = (dir) => pages(publicDir(dir))
    .filter(({ html }) => jsonLd(html).some((ld) => ld['@graph'].some((node) => node['@type'] === 'BlogPosting')))
    .map(({ file }) => file)

// The values of a post's fact tiles.
const facts = (page) => [...page.matchAll(/<dd class="post-facts__value">([^<]*)<\/dd>/g)].map(([, value]) => value)

// Every external link in page content ends with `hint`, once, and the
// footer's social media links, which the plugin does not see, have none.
function expectNewTabHint(dir, hint) {
    const hinted = new Set()
    for (const { file, html } of pages(publicDir(dir))) {
        const dom = $(html)
        dom('a[href^="http"]').each((_, el) => {
            const link = dom(el)
            const label = `${file} → ${link.attr('href')}`
            const hints = link.children('.nera-new-tab-hint')
            expect(link.attr('target'), label).toBe('_blank')
            if (link.is('.social-media-links__link')) {
                expect(hints, label).toHaveLength(0)
                return
            }
            expect(hints, label).toHaveLength(1)
            expect(link.text().endsWith(` ${hint}`), label).toBe(true)
            expect(link.text().split(hint), label).toHaveLength(2)
            hinted.add(file)
        })
        // No hint outside those links.
        expect(dom('.nera-new-tab-hint'), file).toHaveLength(dom('a[href^="http"] > .nera-new-tab-hint').length)
    }
    expect([...hinted].sort()).toEqual(LINK_PAGES)
}

describe('the starter files', () => {
    it('are English only: no German pages, menu, links, translations or index', () => {
        expect(fs.existsSync(path.join(ROOT, 'pages', 'de'))).toBe(false)
        expect(Object.keys(loadYaml(path.join(ROOT, 'config/app.yaml')).translations)).toEqual(['en'])
        expect(Array.isArray(loadYaml(path.join(ROOT, 'config/navigation.yaml')).elements)).toBe(true)
        const theme = loadYaml(path.join(ROOT, 'config/theme.yaml'))
        for (const link of theme.footer_links) expect(typeof link.href, link.label).toBe('string')
        expect(typeof theme.author.href).toBe('string')
        const { legal } = loadYaml(path.join(ROOT, 'config/validate.yaml'))
        expect(Object.keys(legal.imprint)).toEqual(['en'])
        expect(Object.keys(legal.privacy)).toEqual(['en'])
        // The hint ships in German too, for a site made with --lang de.
        for (const file of starterFiles().filter((f) => /\.(?:md|ya?ml|pug|js)$/.test(f))) {
            expect(read(ROOT, file).replace(HINT_DE, ''), file).not.toMatch(/\/de\/|main_de|^\s*de:|\bde\.json/m)
        }
        // A page without `lang` follows `lang` in config/app.yaml, so
        // `nera new --lang` switches every page at once.
        for (const file of starterFiles().filter((f) => f.endsWith('.md'))) {
            expect(read(ROOT, file), file).not.toMatch(/^lang:/m)
        }
    })

    it('use theme-umwege and carry every theme and plugin text under translations.en', () => {
        const app = loadYaml(path.join(ROOT, 'config/app.yaml'))
        expect(app.theme).toBe('umwege')
        expect(app.lang).toBe('en')
        expect(app.name).toBe('Umwege')
        expect(app.origin).toMatch(/^https:\/\//)
        expect(Object.keys(app.translations.en).sort()).toEqual([
            'About the author', 'All posts', 'Imprint', 'Language', 'Latest post', 'Legal',
            'Main navigation', 'Pagination', 'Part', 'Privacy', 'Published', 'Read more',
            'Recent posts', 'Series', 'Skip to content', 'Tags', 'Updated', 'language_name',
            'posts', 'search_label', 'search_no_results', 'search_placeholder',
        ].sort())
    })

    it('carry every t() key the theme renders', () => {
        const views = path.join(ROOT, 'node_modules', '@nera-static', 'theme-umwege', 'views')
        const keys = new Set(listFiles(views, ['.pug'])
            .flatMap((f) => [...read(views, f).matchAll(/\bt\('([^']+)'\)/g)].map(([, key]) => key)))
        expect(keys.size).toBeGreaterThan(10)
        const { en } = loadYaml(path.join(ROOT, 'config/app.yaml')).translations
        for (const key of keys) expect(en, key).toHaveProperty([key])
    })

    it('name the Unsplash License in the header of config/app.yaml, which a site receives', () => {
        const header = read(ROOT, 'config/app.yaml').split('\nlang:')[0]
        expect(header).toContain('https://unsplash.com/license')
        expect(header).toContain('https://unsplash.com/photos/<id>')
        expect(header).toContain('CREDITS.md')
    })

    it('turn every check rule on at error, except a11y-target-blank', () => {
        const { rules } = loadYaml(path.join(ROOT, 'config/validate.yaml'))
        expect(RULES).toContain('a11y-target-blank')
        expect(Object.keys(rules).sort()).toEqual([...RULES].sort())
        for (const rule of RULES) expect(rules[rule], rule).toBe(rule === 'a11y-target-blank' ? 'off' : 'error')
    })

    it('ship every plugin\'s published views unedited, as the installed version publishes them', () => {
        const vendor = path.join(ROOT, 'theme', 'views', 'vendor')
        const plugins = fs.readdirSync(vendor).sort()
        // Every plugin dependency that publishes views, plugin-search's
        // template included: the search page type includes it.
        expect(plugins).toEqual(Object.keys(pkg.dependencies)
            .filter((name) => name.startsWith('@nera-static/plugin-'))
            .map((name) => name.replace('@nera-static/', ''))
            .filter((name) => fs.existsSync(path.join(ROOT, 'node_modules', '@nera-static', name, 'views'))))
        for (const plugin of plugins) {
            const views = path.join(ROOT, 'node_modules', '@nera-static', plugin, 'views')
            expect(listFiles(path.join(vendor, plugin)), plugin).toEqual(listFiles(views))
            for (const file of listFiles(views)) {
                expect(read(vendor, `${plugin}/${file}`), `${plugin}/${file}`).toBe(read(views, file))
            }
        }
    })

    it('load plugin-search\'s client from /_nera/ in scripts-extra, and ship no search index or image cache', () => {
        // plugin-search >= 3.0.0 copies its client to public/_nera/search.js on every build.
        expect(starterFiles().filter((file) => file.endsWith('.js'))).toEqual([])
        expect(read(ROOT, 'theme/views/partials/scripts-extra.pug'))
            .toMatch(/^if meta\.layout === 'pages\/search\.pug'\n {4}script\(src='\/_nera\/search\.js'\)\n$/m)
        // The template leaves out its own script tag, so the page loads the client once.
        expect(loadYaml(path.join(ROOT, 'config/search.yaml')).include_script).toBe(false)
        expect(read(ROOT, 'theme/views/pages/search.pug')).toContain('include /vendor/plugin-search/search.pug')
        // No starter file points at the old place of the copy.
        for (const file of starterFiles().filter((f) => /\.(?:md|ya?ml|pug)$/.test(f))) {
            expect(read(ROOT, file), file).not.toMatch(/(?<!_nera)\/js\/search\.js/)
        }
        expect(starterFiles().filter((f) => /search-index|\.nera-cache/.test(f))).toEqual([])
    })

    it('include the canonical links and the structured data from head-extra', () => {
        const head = read(ROOT, 'theme/views/partials/head-extra.pug')
        expect(head).toContain('include /vendor/plugin-canonical-links/index')
        expect(head).toContain('include /vendor/plugin-structured-data/index')
    })

    it('name the author, not the site, as the entity, and mark posts by is_post', () => {
        const data = loadYaml(path.join(ROOT, 'config/structured-data.yaml'))
        expect(data.entity).toMatchObject({ type: 'Person', name: loadYaml(path.join(ROOT, 'config/theme.yaml')).author.name })
        expect(data.entity.same_as).toEqual(loadYaml(path.join(ROOT, 'config/social-media-links.yaml'))
            .social_media_links.map((link) => link.href))
        expect(data.articles).toEqual({ key: 'is_post' })
    })

    it('run canonical links, structured data and search after plugin-tags, search last', () => {
        expect(loadYaml(path.join(ROOT, 'config/plugin-order.yaml'))['plugin-order']).toEqual([
            { end: ['plugin-canonical-links', 'plugin-structured-data', 'plugin-search'] },
        ])
    })

    it('give every page a layout and every post a date, and keep the fixture\'s two crops', () => {
        for (const file of starterFiles().filter((f) => f.endsWith('.md'))) {
            const front = frontmatter(path.join(ROOT, file))
            expect(front.layout, file).toBeTruthy()
            const isPost = file.startsWith('pages/posts/')
            if (isPost) expect(front.date, file).toBeTruthy()
            if (front.image) expect(front.image_alt, file).toBeTruthy()
            // The language-free key config/structured-data.yaml reads.
            expect(front.is_post, file).toBe(isPost ? true : undefined)
        }
        expect(postFiles().sort()).toEqual([...FIXTURE_POSTS, 'write-a-post'].map((slug) => `${slug}.md`).sort())
        expect(read(ROOT, 'pages/posts/kreuzberg-as-a-tourist.md')).toContain('?ratio=4:3&focus=50,33')
        expect(read(ROOT, 'pages/posts/norwegian-coast-by-ferry.md')).toContain('?ratio=2:1&focus=50,100')
        // plugin-images publishes the variants; the originals keep their full size.
        expect(read(ROOT, '.neraignore').trim()).toBe('images')
    })
})

describe('nera new --starter <this repo>', () => {
    const pub = publicDir(site)

    it('scaffolds a site that builds, checks and validates clean', async () => {
        await expectCleanBuild(site)
    })

    it('renders every page, post and tag page, the feed and the search client', () => {
        const posts = builtPosts()
        for (const file of [
            ...PAGES, ...posts, ...TAGS.map((tag) => `tags/${tag}.html`),
            'feed.xml', '_nera/search.js', 'search-index.json',
        ]) {
            expect(fs.existsSync(path.join(pub, file)), file).toBe(true)
        }
        // Scripts come from the plugins' getAssets alone: the starter ships no copy.
        expect(listFiles(pub, ['.js']).filter((file) => !file.startsWith('_nera/'))).toEqual([])
        expect(listFiles(path.join(pub, 'tags'))).toEqual(TAGS.map((tag) => `${tag}.html`))
        const feed = readPublic(site, 'feed.xml')
        expect(feed).toContain('<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en">')
        expect(feed.match(/<entry>/g)).toHaveLength(posts.length)
        for (const post of posts) {
            expect(feed).toContain(`<link rel="alternate" type="text/html" href="https://example.com/${post}"/>`)
        }
    })

    it('fills the home: three prints, the boarding pass, five cards, stamps, highlight and author', () => {
        const home = readPublic(site, 'index.html')
        expect(home).toContain('<h1 class="home-hero__title">Detours worth the trip.</h1>')
        const aside = home.slice(home.indexOf('class="home-hero__aside"'), home.indexOf('</section>', home.indexOf('class="home-hero__aside"')))
        expect([...aside.matchAll(/<a href="([^"]*)"/g)].map(([, href]) => href)).toEqual([
            '/posts/dolomites-without-a-car.html', '/posts/norwegian-coast-by-ferry.html',
            '/posts/erg-chebbi-before-the-sun.html',
        ])
        expect(home).toMatch(new RegExp(
            /<section class="home-pass" aria-label="Latest post">[\s\S]*?<h2>/.source
            + /<a href="\/posts\/dolomites-without-a-car\.html">/.source
            + /Nine days in the Dolomites without a car<\/a><\/h2>/.source,
        ))
        expect([...home.matchAll(/<dd>([^<]*)<\/dd>/g)].map(([, value]) => value).slice(0, 4))
            .toEqual(['9 days', 'Night train', '132 km', '€780'])
        expect(home.match(/<article class="post-card[ "]/g)).toHaveLength(5)
        expect(home).toContain('<h2 class="post-list__title">Recent posts</h2><a class="post-list__more" href="/archive.html">All posts</a>')
        expect(home).toContain('<h2>Tags</h2>')
        expect(home.match(/class="tag-cloud__item"/g)).toHaveLength(TAGS.length)
        expect(home).toMatch(/<section class="home-highlight">\s*<div>\s*<h2>Road notes<\/h2>/)
        expect(home).toMatch(new RegExp(
            /<section class="home-about"><span class="home-about__mark" aria-hidden="true">LS<\/span>/.source
            + /\s*<div>\s*<p>About the author<\/p>\s*<h2>Lena Sommer<\/h2>/.source,
        ))
        expect(home).toContain('<ul class="nav nav--list">')
        for (const href of ['/archive.html', '/tags/road-notes.html', '/about.html', '/search.html', '/feed.xml']) {
            expect(home, href).toContain(`class="nav__link" href="${href}"`)
        }
        expect(home).toMatch(/<link rel="alternate" type="application\/atom\+xml" href="\/feed\.xml"/)
        // One language: no language switch.
        expect(home).not.toContain('aria-label="Language"')
    })

    it('fills a post: series, location, four facts, cover, tags, prev/next, social links', () => {
        const post = readPublic(site, 'posts/dolomites-without-a-car.html')
        expect(post).toContain('<p class="post__series">Series: Alps without a car · Part 3</p>')
        expect(post).toMatch(/<p class="post__location"><svg[\s\S]*?<\/svg>Italy<\/p>/)
        expect(facts(post)).toEqual(['9 days', 'Night train', '132 km', '€780'])
        expect(post).toMatch(/<div class="post__media">\s*<picture>/)
        expect(post).toContain('alt="A mountain village in the snow at the end of a valley, white peaks behind"')
        expect(post).toContain('<a class="tag-links__item" href="/tags/first-snow.html">First snow</a>')
        expect(post).toContain('<nav class="post-series" aria-label="Series">')
        expect(post).toContain('<nav class="page-pagination" aria-label="Pagination">')
        expect(post).toContain('page-pagination__link--previous" href="/posts/norwegian-coast-by-ferry.html"')
        expect(post).toContain('<nav class="social-media-links" aria-label="Elsewhere">')
        expect(post).toContain('<nav class="site-footer__legal" aria-label="Legal"><a href="/imprint.html">Imprint</a><a href="/privacy.html">Privacy</a></nav>')
    })

    it('crops the two covers as the fixture does: 4:3 and 2:1', () => {
        for (const [slug, ratio] of [['kreuzberg-as-a-tourist', 4 / 3], ['norwegian-coast-by-ferry', 2]]) {
            const [, width, height] = readPublic(site, `posts/${slug}.html`)
                .match(/<img class="post__image"[^>]*width="(\d+)" height="(\d+)"/)
            expect(Number(width) / Number(height), slug).toBeCloseTo(ratio, 2)
        }
    })

    it('renders the archive by year, a tag page and the search page', () => {
        const archive = readPublic(site, 'archive.html')
        expect(archive.match(/class="post-archive__year"/g)).toHaveLength(4)

        const tag = readPublic(site, 'tags/road-notes.html')
        expect(tag).toContain('<h1 class="tag-overview__title">Road notes</h1>')
        expect(tag).toContain('<time class="tag-overview__item-date" datetime="2024-05-14">May 14, 2024</time>')

        const search = readPublic(site, 'search.html')
        expect(search.match(/<h1[\s>]/g)).toHaveLength(1)
        expect(search).toContain('placeholder="Search trips …" aria-label="Search" data-search-input data-search-index="/search-index.json"')
        expect(search).toContain('data-search-empty="No results"')
        expect(search.match(/<script src="\/_nera\/search\.js"><\/script>/g)).toHaveLength(1)
        // At the end of <body>, after <main>.
        expect(search.indexOf('</main>')).toBeLessThan(search.indexOf('<script src="/_nera/search.js">'))

        const index = JSON.parse(readPublic(site, 'search-index.json'))
        const hrefs = index.map((entry) => entry.href)
        for (const slug of FIXTURE_POSTS) expect(hrefs, slug).toContain(`/posts/${slug}.html`)
        expect(hrefs).toContain('/tags/road-notes.html')
        expect(fs.readdirSync(pub).filter((f) => /^search-index\..+\.json$/.test(f))).toEqual([])
    })

    it('loads JavaScript on the search page only and makes no third-party request', () => {
        for (const { file, html } of pages(pub)) {
            // JSON-LD is data, not a script the browser runs.
            if (file !== 'search.html') expect(html, file).not.toMatch(/<script(?![^>]*type="application\/ld\+json")/i)
            // The canonical link names the page's own address, not a request.
            expect(html.replace(CANONICAL, ''), file).not.toMatch(THIRD_PARTY)
        }
        for (const file of listFiles(pub, ['.css'])) {
            expect(readPublic(site, file), file).not.toMatch(/url\(\s*['"]?(?:https?:)?\/\/|@import/i)
        }
        expect(readPublic(site, '_nera/search.js')).not.toMatch(/https?:\/\//)
    })

    it('publishes the image variants, not the originals', () => {
        expect(fs.existsSync(path.join(pub, 'images'))).toBe(false)
    })

    it('says in words that a content link opens in a new tab', () => {
        expectNewTabHint(site, '(opens in new tab)')
    })

    it('links only to pages and files that exist', () => {
        for (const { file, html } of pages(pub)) {
            for (const [, url] of html.matchAll(/\s(?:href|src)="(\/[^"#?]*)/g)) {
                expect(fs.existsSync(path.join(pub, url)), `${file} → ${url}`).toBe(true)
            }
        }
    })

    it('gives every page one JSON-LD graph, and a BlogPosting to the posts only', () => {
        const built = pages(pub)
        expect(built.length).toBeGreaterThan(PAGES.length + FIXTURE_POSTS.length + TAGS.length)
        for (const { file, html } of built) {
            const graphs = jsonLd(html)
            expect(graphs, file).toHaveLength(1)
            const [{ '@context': context, '@graph': graph }] = graphs
            expect(context, file).toBe('https://schema.org')
            expect(graph[0], file).toMatchObject({
                '@id': 'https://example.com/#entity', '@type': 'Person', name: 'Lena Sommer',
                url: 'https://example.com/about.html',
            })
            expect(graph[1], file).toMatchObject({ '@type': 'WebSite', name: 'Umwege', inLanguage: 'en' })
        }
        expect(blogPostings(site)).toEqual(builtPosts())
        expect(builtPosts()).toHaveLength(FIXTURE_POSTS.length + 1)

        const [{ '@graph': graph }] = jsonLd(readPublic(site, 'posts/dolomites-without-a-car.html'))
        expect(graph.find((node) => node['@type'] === 'BlogPosting')).toMatchObject({
            '@id': 'https://example.com/posts/dolomites-without-a-car.html#page',
            headline: 'Nine days in the Dolomites without a car',
            datePublished: '2026-11-12T00:00:00Z',
            dateModified: '2026-11-15T00:00:00Z',
            author: { '@id': 'https://example.com/#entity' },
        })
    })

    it('gives every page an absolute canonical link and lists every indexed page in the sitemap', () => {
        const html = listFiles(pub, ['.html'])
        for (const file of html) {
            const links = readPublic(site, file).match(CANONICAL)
            expect(links, file).toEqual([`<link href="https://example.com/${file}" rel="canonical">`])
        }
        const sitemap = readPublic(site, 'sitemap.xml')
        const locs = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, loc]) => loc).sort()
        // Imprint and privacy set `robots: noindex,follow`, so they stay out.
        const noindex = ['imprint.html', 'privacy.html']
        for (const file of noindex) {
            expect(readPublic(site, file), file).toContain('<meta name="robots" content="noindex,follow">')
        }
        expect(locs).toEqual(html.filter((file) => !noindex.includes(file)).map((file) => `https://example.com/${file}`))
        expect(locs).toContain('https://example.com/tags/road-notes.html')
        expect(readPublic(site, 'robots.txt')).toContain('Sitemap: https://example.com/sitemap.xml')
    })

    it('renders "Write your first trip" with every key, outside the home\'s prints, pass, cards and highlight', () => {
        const post = readPublic(site, 'posts/write-a-post.html')
        expect(post).toContain('<p class="post__series">Series: Start here · Part 1</p>')
        expect(post).toMatch(/<p class="post__location"><svg[\s\S]*?<\/svg>Germany<\/p>/)
        expect(facts(post)).toEqual(['1 evening', 'Text editor', '1', '€0'])
        expect(post).not.toContain('class="post__media"')
        expect(post).toContain('class="post__updated"')
        expect(post).toContain('<a class="tag-links__item" href="/tags/germany.html">Germany</a>')
        // The oldest post: no "previous" link, the next one is the fixture's oldest.
        expect(post).not.toContain('page-pagination__link--previous')
        expect(post).toContain('page-pagination__link--next" href="/posts/booking-ferries.html"')

        const home = readPublic(site, 'index.html')
        expect(home).not.toContain('/posts/write-a-post.html')
        expect(readPublic(site, 'tags/germany.html')).toContain('href="/posts/write-a-post.html"')
        expect(readPublic(site, 'tags/road-notes.html')).not.toContain('/posts/write-a-post.html')
        expect(readPublic(site, 'posts/dolomites-without-a-car.html')).not.toContain('/posts/write-a-post.html')
    })

    it('copies only the starter folders into the site, byte for byte', () => {
        for (const file of [
            'README.md', 'CHANGELOG.md', 'CREDITS.md', 'LICENSE', 'eslint.config.js', 'vitest.config.js',
            'package-lock.json', 'test', 'scripts', '.github', '.husky', '.editorconfig', 'plans',
        ]) {
            expect(fs.existsSync(path.join(site, file)), file).toBe(false)
        }
        const files = starterFiles()
        expect(files.length).toBeGreaterThan(50)
        for (const file of files) {
            expect(fs.readFileSync(path.join(site, file)).equals(fs.readFileSync(path.join(ROOT, file))), file)
                .toBe(true)
        }
    })

    it('leaves out the scaffold\'s nera:scaffold-default views', () => {
        for (const file of ['theme/views/layouts/layout.pug', 'theme/views/pages/default.pug']) {
            expect(fs.existsSync(path.join(site, file)), file).toBe(false)
        }
    })
})

describe('nera new --starter <this repo> --name "Brot & Zeit" --lang de', () => {
    it('sets name and lang and copies the English texts into a de entry', () => {
        const app = loadYaml(path.join(siteDe, 'config/app.yaml'))
        expect(app.name).toBe('Brot & Zeit')
        expect(app.lang).toBe('de')
        expect(app.theme).toBe('umwege')
        expect(app.translations.de).toEqual(app.translations.en)
    })

    it('still builds, checks and validates clean, every page in German markup', async () => {
        await expectCleanBuild(siteDe)
        const pub = publicDir(siteDe)
        const home = readPublic(siteDe, 'index.html')
        expect(home).toContain('<html lang="de">')
        expect(home).toContain('– Brot &amp; Zeit</title>')
        // No page sets its own `lang`, so the menu and the links stay at the root.
        expect(home).toContain('href="/archive.html"')
        expect(home).not.toContain('href="/en/')
        expect(readPublic(siteDe, 'posts/dolomites-without-a-car.html')).toContain('<html lang="de">')
        expect(readPublic(siteDe, 'search.html')).toContain('data-search-index="/search-index.json"')
        expectNewTabHint(siteDe, '(öffnet in neuem Tab)')
        // is_post carries no language, so the posts keep their BlogPosting.
        expect(blogPostings(siteDe)).toEqual(builtPosts())
        expect(fs.existsSync(path.join(pub, 'feed.xml'))).toBe(true)
        expect(fs.existsSync(path.join(pub, 'tags', 'road-notes.html'))).toBe(true)
    })
})
