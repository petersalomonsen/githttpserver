GIT http server
===============

A simple git http server made for demonstration of the [WASM-git](http://github.com/petersalomonsen/wasm-git) project.

Even though WASM-git can clone git repositories from any git http server, there are restrictions in browsers when it comes to accessing data from other domains ([CORS](https://en.wikipedia.org/wiki/Cross-origin_resource_sharing)). This project is set up to provide a git server without this restriction.

It is a showcase of how WASM-git, the standard `git` command line tool (`git http-backend`) and a small JavaScript server can work together, with access control defined by a smart contract. The hosted version at https://wasm-git.petersalomonsen.com is for testing and trying it out, not for storing your repositories.

For authentication and access control the [near-protocol](https://near.org) blockchain is used. Smart contract sources can be found in the [nearcontract](nearcontract) folder, and is for access control to repositories.

From the browser side a token is created and signed using the private keys stored in the browser. The server checks the signature and query the smart contract for access rights to the requested repository.

A repository must be registered in the contract before anyone can use it, which costs a symbolic 0.1 NEAR. It reserves the name, prevents abuse and supports the project. The owner decides who can read and write, and can give `ANONYMOUS` read access to make the repository public.

Every new commit must have the NEAR account that pushes it as both author and committer (`user.name` and `user.email`), so the history shows who really made a change. This is checked by a standard git hook, [server/hooks/pre-receive](server/hooks/pre-receive). It also means that you cannot push commits made by others, such as the history of an existing project.
