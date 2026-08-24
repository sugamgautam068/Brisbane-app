/* =====================================================================
   test-framework.js — a minimal, dependency-free test runner.
   ---------------------------------------------------------------------
   No Jest/Mocha/build step required — this is plain JS that runs
   straight in the browser via tests.html. It groups tests into suites,
   runs each test in a try/catch, and collects pass/fail results that
   test-report.js then renders as an HTML report.
   ===================================================================== */

const TestKit = (() => {
  const suites = [];
  let currentSuite = null;

  function describe(name, fn) {
    currentSuite = { name, tests: [] };
    suites.push(currentSuite);
    fn();
    currentSuite = null;
  }

  function it(name, fn) {
    if (!currentSuite) throw new Error('it() must be called inside describe()');
    currentSuite.tests.push({ name, fn });
  }

  function assertEqual(actual, expected, msg) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    if (a !== e) {
      throw new Error(msg || `Expected ${e} but got ${a}`);
    }
  }

  function assertTrue(condition, msg) {
    if (!condition) throw new Error(msg || 'Expected condition to be true');
  }

  function assertFalse(condition, msg) {
    if (condition) throw new Error(msg || 'Expected condition to be false');
  }

  function assertThrows(fn, msg) {
    try {
      fn();
    } catch (e) {
      return; // expected
    }
    throw new Error(msg || 'Expected function to throw, but it did not');
  }

  /** Runs every registered suite/test and returns a results tree. */
  function run() {
    return suites.map(suite => {
      const results = suite.tests.map(t => {
        try {
          t.fn();
          return { name: t.name, pass: true };
        } catch (err) {
          return { name: t.name, pass: false, error: err.message };
        }
      });
      return {
        name: suite.name,
        results,
        passed: results.filter(r => r.pass).length,
        total: results.length
      };
    });
  }

  return { describe, it, assertEqual, assertTrue, assertFalse, assertThrows, run };
})();
