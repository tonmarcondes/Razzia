# Spreadsheet reading time

JSON keeps its existing `cooldown` field: an integer of at least 3 seconds, without an upper limit. The editor uses the same minimum.

XLSX question sheets may add an optional column named `cooldown`, `Reading time` or `Tempo de leitura` (optionally followed by a unit in parentheses). Values use seconds. Missing or blank cells keep the existing five-second default. Invalid values and formulas block import with a review message; text is never silently replaced.

The official Kahoot export template stays unchanged. Nondefault reading times still produce the existing scoring/defaults warning when exporting; JSON preserves the full quiz configuration.
