# EV GO release workflow

The project owner wants completed EV GO app changes pushed and deployed in the same task by default. Follow any more specific instructions in the current request. This applies to implementation work in this repository. Keep monitoring, reviews and status checks read-only.

1. Test the affected flows and run `npm test`. Use disposable MySQL schemas for tests. Keep credentials, local files and unrelated changes out of commits.
2. Push the tested commit to `kaungHtetTin/EvGoMyanmar` on `main` and verify the remote SHA. Never force push.
3. Deploy that revision to `evgomyanmar.com` on Hostinger. If Git auto-deployment is connected, verify its build. Otherwise use a ZIP from `git archive` of the verified commit and the existing Node.js app settings. Preserve the production database, file key and environment.
4. Confirm the build completed. Verify HTTP 200 and JSON ok true on /healthz and /readyz, the three app pages, and the changed public assets. Use read-only production checks. Report the deployed revision and any checks or release steps that could not be completed.
