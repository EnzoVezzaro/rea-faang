# Public-site analytics

This deploy-only integration sends anonymous page views and page leaves from
allowlisted public website pages at `https://enzovezzaro.github.io/rea-faang/`. It is not used by the CLI,
the development server, or private and interactive app surfaces.

The website requests permission before loading the bundled PostHog browser
SDK. Visitors can withdraw permission from **Analytics preferences**. Events
contain the public page path and anonymous session IDs, not URL queries,
fragments, form data, account IDs, or session recordings. The data goes to
Agentix's US PostHog project (762673), with `agentix_project_id=rea-faang` and
`environment=production`.

Pages takes the PostHog **public project ingestion token** from
`AGENTIX_POSTHOG_PROJECT_TOKEN` in GitHub Actions variables. Without it, the
build leaves the artifact unchanged. The SDK version and checksum are pinned.
Disable tracking by removing the GitHub variable and redeploying.
