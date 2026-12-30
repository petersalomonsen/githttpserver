import * as assert from 'assert';
import { execFileSync, spawnSync } from 'child_process';
import { mkdtempSync, realpathSync } from 'fs';
import { tmpdir } from 'os';
import { fileURLToPath } from 'url';

const HOOKS = fileURLToPath(new URL('.', import.meta.url));

describe('pre-receive hook', function () {
    this.timeout(20000);
    let dir, env;

    const git = (...args) => execFileSync('git', args, { cwd: `${dir}/work`, env, encoding: 'utf8', stdio: 'pipe' });
    const commit = (message, author, committer = author) => execFileSync('git', ['commit', '-q', '--allow-empty', '-m', message], {
        cwd: `${dir}/work`, stdio: 'pipe', env: {
            ...env, GIT_AUTHOR_NAME: author, GIT_AUTHOR_EMAIL: author, GIT_COMMITTER_NAME: committer, GIT_COMMITTER_EMAIL: committer
        }
    });
    const push = (account, ...refs) => {
        const { status, stderr } = spawnSync('git', ['push', 'origin', ...(refs.length ? refs : ['HEAD:master'])],
            { cwd: `${dir}/work`, env: { ...env, REMOTE_USER: account }, encoding: 'utf8' });
        return { ok: status === 0, stderr };
    };

    beforeEach(() => {
        dir = realpathSync(mkdtempSync(`${tmpdir()}/hook`));
        env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', HOME: dir };
        execFileSync('git', ['init', '-q', '--bare', `${dir}/repo`], { env });
        execFileSync('git', ['--git-dir', `${dir}/repo`, 'config', 'core.hooksPath', HOOKS], { env });
        execFileSync('git', ['init', '-q', `${dir}/work`], { env });
        git('remote', 'add', 'origin', `${dir}/repo`);
    });

    it('should accept commits from the account that pushes', () => {
        commit('one', 'alice.near');
        commit('two', 'alice.near');
        assert.equal(push('alice.near').ok, true);
    });

    it('should refuse a commit in the name of someone else, and say why', () => {
        commit('one', 'alice.near');
        commit('forged', 'alice.near');
        const { ok, stderr } = push('bob.near');
        assert.equal(ok, false);
        assert.match(stderr, /signed in as bob\.near/);
        assert.match(stderr, /alice\.near <alice\.near> forged/);
    });

    it('should refuse when only the author or only the committer is someone else', () => {
        commit('author', 'alice.near', 'bob.near');
        assert.equal(push('bob.near').ok, false);
        git('checkout', '-q', '--orphan', 'other');
        commit('committer', 'bob.near', 'alice.near');
        assert.equal(push('bob.near').ok, false);
    });

    it('should refuse a forged commit below an honest one', () => {
        commit('forged', 'alice.near');
        commit('honest', 'bob.near');
        assert.equal(push('bob.near').ok, false);
    });

    it('should not accept a name that only resembles the account', () => {
        for (const name of ['bobxnear', 'notbob.near', 'bob.near.evil', 'BOB.near']) {
            commit(name, name);
            assert.equal(push('bob.near').ok, false, name);
            git('checkout', '-q', '--orphan', `after-${name}`);
        }
    });

    it('should let others build on and merge what is already there', () => {
        commit('one', 'alice.near');
        assert.equal(push('alice.near').ok, true);
        git('checkout', '-q', '-b', 'side');
        commit('side', 'bob.near');
        git('checkout', '-q', '-');
        commit('two', 'alice.near');
        assert.equal(push('alice.near').ok, true);
        git('checkout', '-q', 'side');
        git('fetch', '-q', 'origin');
        git('-c', 'user.name=bob.near', '-c', 'user.email=bob.near', 'merge', '-q', '--no-edit', 'origin/master');
        assert.equal(push('bob.near').ok, true);
    });

    it('should check every branch in the push', () => {
        commit('honest', 'bob.near');
        git('branch', 'good');
        commit('forged', 'alice.near');
        git('branch', 'bad');
        assert.equal(push('bob.near', 'good', 'bad').ok, false);
    });

    it('should refuse a push without an account', () => {
        commit('one', 'alice.near');
        assert.equal(push('').ok, false);
    });
});
