import { isValidRepositoryName } from './repositoryname.js';
import * as assert from 'assert';

describe('repository name', () => {
    it('should accept plain names', () => {
        for (const name of ['test', 'psalomo202102_2', 'my-repo.git', '2021']) {
            assert.equal(isValidRepositoryName(name), true, name);
        }
    });
    it('should reject names that are not plain directory names', () => {
        for (const name of ['', '.', '..', '.git', '-x', 'a b', 'a;touch${IFS}x', '$(id)', '`id`', 'a|b', 'a&b', 'a%2fb', 'a\\b', 'a\n', 'x'.repeat(101)]) {
            assert.equal(isValidRepositoryName(name), false, name);
        }
    });
});
