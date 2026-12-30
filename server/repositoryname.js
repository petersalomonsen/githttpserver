/**
 * The name becomes a directory under GIT_PROJECT_ROOT, and anyone can register
 * any name in the contract, so only plain names are accepted here.
 */
export function isValidRepositoryName(name) {
    return /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(name);
}
