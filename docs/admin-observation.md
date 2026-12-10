# Administrative live observation

Local-account administrators may list active registry games and read the current host-visible phase, question, response counts and ranking through `/api/monitor/games` and `/api/monitor/games/:id`. Every request revalidates the account and administrator role. Responses are private/no-store; the feature is unavailable in legacy mode. Teachers and participants cannot query these routes.

Observation uses HTTP snapshots at one-second intervals while the administrator selects a game, and five-second list updates. It never joins a Socket.IO room, creates a player, reconnects the host, broadcasts observer presence, or offers game controls. Closing the selection stops detail polling. Each administrator/game observation is audited once. No database schema change is needed; host names and run timestamps use existing game-run ownership. Disposed games disappear from the in-memory registry.

The panel is an independent read-only monitor rather than a pixel-identical projector clone. It can lag by approximately one second, pauses background refresh according to the query client, and never exposes future questions or private session/socket IDs.
