# OpenLine on PostgreSQL

The gateway uses the private openline schema when OPENLINE_DATABASE_URL is set. Local development still supports SQLite. A configured PostgreSQL connection failure stops startup. Use the direct connection or a Supabase **session-mode** pooler with the dedicated openline_gateway role. Transaction-mode pooling does not preserve connection settings. Remote connections verify TLS. OPENLINE_DATABASE_CA optionally supplies the Supabase CA in PEM format. Supply the database URL without query parameters and percent-encode its password.

## Preserve the source before cutover

1. Keep the running instance and Android pairing intact during assessment. Using the current console session or administrator key, inventory accounts, device IDs, API key prefixes and settings. Masks in the console cannot restore hashes or secret settings.
2. If the live database is accessible, capture a consistent SQLite online backup. Preserve the original database, WAL, and any legacy device/settings files together in restricted storage. Never publish them to GitHub. Render Free has no service shell, persistent disk or one-off jobs. A previous deployment image contains the build, not runtime writes. If only the API is accessible, retain its recoverable records securely and record which secrets remain inaccessible. Do not deploy on top of an unassessed live instance.
3. Apply sql/openline.sql once as a database administrator. It fails on conflicting objects. Do not add openline to the Supabase Data API exposed schemas.
4. For a recovered v3 SQLite backup, run node scripts/import-sqlite.mjs /secure/path/gateway.db with OPENLINE_IMPORT_URL supplied privately for an operator that controls the new schema. The target must be empty. This imports every table in a single transaction; the runtime never needs these operator credentials.
5. In a private administrator session use psql's interactive password command for openline_gateway, then enable LOGIN on this role. Put only its connection string in the Render backend environment. Preserve the existing HTTP_GATEWAY_API_KEY. Coordinate environment changes with the deployment because Render can restart when settings are saved.
6. Deploy during an idle window. Check existing-owner login, paired device reconnect using the original ID, API key access and settings. After recording the results, restart the gateway and repeat. If the database has no owner and an owner could not be recovered, a fresh setup is a separate decision. Creating another account before migration does not restore old records.

## Owner recovery

POST /v1/auth/recover-owner accepts the administrator secret in the x-api-key header and a JSON body with email and password. Use TLS and a private credential entry method. Console sessions and generated API keys cannot authorize recovery. Single-user installations use the sole account; multi-user installations require OPENLINE_OWNER_ID. The successful response is 204, and previous owner sessions are revoked. Five failed attempts throttle recovery for fifteen minutes per running process. Resetting an owner's password does not rotate the phone credential.
