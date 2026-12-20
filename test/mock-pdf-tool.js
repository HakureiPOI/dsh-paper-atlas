import childProcess from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'

// Synthetic Poppler responses need to reach the native adapter even in a
// test run that selects the built-in engine for all real PDF fixtures.
export function mockPdfTool(t, handler) {
  const engine = process.env.PAPER_ATLAS_PDF_ENGINE
  delete process.env.PAPER_ATLAS_PDF_ENGINE
  const mock = t.mock.method(childProcess, 'execFile', handler)
  syncBuiltinESMExports()
  t.after(() => {
    mock.mock.restore()
    syncBuiltinESMExports()
    if (engine !== undefined) process.env.PAPER_ATLAS_PDF_ENGINE = engine
  })
  return mock
}
