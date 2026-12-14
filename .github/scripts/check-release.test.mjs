import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import test from 'node:test';

function checkRelease(ref, sha = 'tested') {
  const script = join(import.meta.dirname, 'check-release.sh');
  const result = spawnSync('bash', ['-c', 'gh() { echo tested; }; source "$1"', 'test', script], {
    env: { GITHUB_REF: ref, GITHUB_SHA: sha, GITHUB_REPOSITORY: 'owner/repo' },
    encoding: 'utf8',
  });
  assert.ifError(result.error);
  return result.status;
}

test('production accepts only stable tags at the current main tip', () => {
  assert.equal(checkRelease('refs/tags/v0.12.3'), 0);
  assert.equal(checkRelease('refs/tags/v0.12.3', 'stale'), 1);
  for (const ref of ['heads/main', 'heads/v1.2.3', 'tags/v1.2', 'tags/v1.2.3-rc.1', 'tags/v01.2.3']) {
    assert.equal(checkRelease('refs/' + ref), 1);
  }
});
