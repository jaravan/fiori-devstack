# Security

## Report a vulnerability

Report it privately through GitHub: **Report a vulnerability** on the repository's [Security tab](https://github.com/jaravan/fiori-devstack/security/advisories/new). Don't open a public issue for it.

Say what's affected, how to reproduce it, and what it allows. You'll get an answer within a week. Once it's fixed, the advisory is published, with credit to you unless you'd rather not.

A vulnerability in the OData server itself goes to [odata-prova](https://github.com/jaravan/odata-prova/security/advisories/new).

## Supported versions

This repo has no releases. Fixes go to `main`. To get them in a project made from the template, apply them to your copy.

## What this stack is for

Fiori DevStack is for development and testing on your own machine or in CI. It isn't meant to run in production, or anywhere untrusted users can reach:

- The OData server has no authentication. Anyone who can reach it can read and change all of its data.
- Docker Compose publishes the apps and the server on all your network interfaces (ports 3000 and 8080 to 8084), so others on your network can reach them. To keep them local, bind them to `127.0.0.1` in `docker-compose.yml`, for example `"127.0.0.1:8080:8080"`.
- The draft sample's PostgreSQL password (`books`) is in the repo. Only its own containers use it.
- The apps load UI5 from SAP's CDN.

Reports that come down to these, such as "the server has no login", aren't vulnerabilities in this project. A way to get from the stack to the machine it runs on, such as escaping a container, or a problem in the images or the CI workflows, is.
