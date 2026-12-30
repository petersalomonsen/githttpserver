/**
 * This example will create a git http server to repositories on your local disk.
 * Set the GIT_PROJECT_ROOT environment variable to point to location of your git repositories.
 */

import { checkPermission, PERMISSION_OWNER, PERMISSION_CONTRIBUTOR } from './checkpermission.js';

import { createServer } from 'http';
import { exists, readFile, mkdir } from 'fs';
import { fileURLToPath } from 'url';
import { execFile } from 'child_process';
import * as cgi from 'cgi';
import { checkIfQuotaIsExceeded } from './quota.js';
import { isValidRepositoryName } from './repositoryname.js';

// Checks that commits are from the account that pushes them, see hooks/pre-receive
const hooksdir = fileURLToPath(new URL('./hooks', import.meta.url));

function createCGI(accountId) {
    return cgi.default('git', {
        args: ['-c', `core.hooksPath=${hooksdir}`, 'http-backend'],
        stderr: process.stderr,
        env: {
            'GIT_PROJECT_ROOT': process.env.GIT_PROJECT_ROOT,
            'GIT_HTTP_EXPORT_ALL': '1',
            'REMOTE_USER': accountId
        }
    });
};

const publicdir = `${process.cwd()}/public`;
const contentTypes = {
    'html': 'text/html; charset=utf-8',
    'js': 'application/javascript',
    'css': 'text/css',
    'json': 'application/json',
    'svg': 'image/svg+xml',
    'wasm': 'application/wasm'
};

createServer(async (request, response) => {
    let path = request.url.substring(1).split(/\?/)[0];

    if (path === '') {
        path = 'index.html';
    }

    response.setHeader("Access-Control-Allow-Origin", "*");
    console.log(request.method, request.url);

    if (request.method === 'OPTIONS') {
        response.setHeader("Access-Control-Allow-Headers", "*");
        response.statusCode = 200;
        response.end();
    } else if (request.url.indexOf('git-upload') > -1 ||
        request.url.indexOf('git-receive') > -1) {

        try {
            const repository = path.split('/')[0];
            if (!isValidRepositoryName(repository)) {
                response.statusCode = 400;
                response.end("invalid repository name");
                return;
            }

            // Access control
            let { accountId, permission } = await checkPermission(repository,
                request.headers.authorization ? request.headers.authorization.substring('Bearer '.length) : 'ANONYMOUS'
            );
            // Invoke git            
            if (permission & (PERMISSION_OWNER | PERMISSION_CONTRIBUTOR)) {
                const repodir = `${process.env.GIT_PROJECT_ROOT}/${repository}`;
                if (permission & (PERMISSION_OWNER)) {
                    // Create repo if not exists
                    if (!await new Promise(resolve =>
                        exists(repodir, res => resolve(res)))
                    ) {
                        await new Promise(resolve => mkdir(repodir, () => resolve()));
                        await new Promise(resolve => execFile('git', ['init', '--bare', repodir], (res) => resolve(res)));
                        console.log(`Created repository ${repository} for owner ${accountId}`);
                    }
                }
                if (request.url.indexOf('git-receive') > -1 && request.method === 'POST'
                    && await checkIfQuotaIsExceeded(repodir)) {
                    await new Promise(resolve => execFile('git', ['gc'], { cwd: repodir }, (res) => resolve(res)));
                    if (await checkIfQuotaIsExceeded(repodir)) {
                        response.statusCode = 413;
                        response.end("storage quota exceeded");
                        return;
                    }
                }
                // Read and write permission
                createCGI(accountId)(request, response);
            } else if (permission) {
                // read only
                createCGI()(request, response);
            } else {
                console.error('permission denied to', repository, 'for', accountId, 'with permission', permission);
                response.statusCode = 403;
                response.end("permission denied");
            }
        } catch (e) {
            console.error('invalid token', e);
            response.statusCode = 403;
            response.end("invalid token");
        }
    } else if (await new Promise(resolve => exists(`${publicdir}/${path}`, res => resolve(res)))) {
        const contentType = contentTypes[path.substring(path.lastIndexOf('.') + 1)];
        if (contentType) {
            response.setHeader('Content-Type', contentType);
        }
        response.end(await new Promise(resolve => readFile(`${publicdir}/${path}`, (err, data) => resolve(data))));
    } else {
        response.statusCode = 404;
        response.end("not found");
    }
}).listen(5000);