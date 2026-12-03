import { neraConfig } from '@nera-static/test-utils/vitest'

export default neraConfig({
    // the sites are scaffolded and the photographs encoded once, before the test files
    globalSetup: ['test/global-setup.js'],
    // every build test runs the real CLI four times
    testTimeout: 60000,
    // a cold run encodes the ten photographs first (≈ 90 s locally, several minutes in CI)
    hookTimeout: 900000,
})
