import { neraConfig } from '@nera-static/test-utils/vitest'

export default neraConfig({
    // a cold run encodes the ten photographs first (≈ 90 s locally, several minutes in CI)
    hookTimeout: 900000,
})
