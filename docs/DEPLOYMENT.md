# Deployment preparation (not deployed)

`compose.yaml` builds the connected React app behind Nginx, FastAPI running as a non-root user, a migration job and PostgreSQL 18 with a persistent named volume. Only the frontend binds to loopback port 8080. Database and API stay on the Compose network. Health checks gate startup. Secrets are required via the ignored environment; no secret is copied into images.

1. Copy `.env.example` to a private environment file. Generate independent URL-safe passwords (24+ characters) for POSTGRES_PASSWORD and POSTGRES_APP_PASSWORD and a JWT secret (32+ characters). Set a fictional seed password only for a new demo database. Existing role passwords are never silently reset.
2. Train trusted models using the documented ML commands. Compose mounts `ml/models` read-only; model binaries are not committed or baked into the image. Without artifacts ML returns an explicit unavailable response.
3. Run `docker compose --env-file .env config --quiet`, then `docker compose --env-file .env up --build -d` when Docker is available. Open http://localhost:8080. This creates a new PostgreSQL volume; it does not automatically move the workstation database. Import using an explicit reviewed migration/restore before switching environments.
4. Stop with `docker compose down`. **Do not add `--volumes`** if retaining the database. A Docker migration uses owner credentials only in the migration job; the API receives the restricted runtime connection.

Before a public deployment: verify image builds and runtime smoke tests on the target platform; pin reviewed image digests; add TLS, domain and exact CORS origins; configure trusted proxy/IP handling and perimeter request limits; remove demo seeding; define account provisioning/password rotation/recovery and HR policies; review retention, backups/restore, monitoring and operational alerting; run dependency/security scans and representative load tests. The bounded workspace adapter is not a high-throughput production repository. Obtain a deployment review and budget approval separately.

No AWS resources, paid services or domains are created by these files. Update the synopsis and PPT from the previous MongoDB-plus-PostgreSQL diagram to the single PostgreSQL application architecture.
