# Realistic modular player avatars

The realistic style uses transparent static layers derived from the approved casual-master v15 reference. The existing React editor, signed join ticket, server deadline, reconnect state and result snapshots remain authoritative. No player uploads, AI calls, animation loops or external image service run during a game.

## Compatibility

Avatar payloads accept an optional `style` of `realistic` or `building-toy`. Historical payloads without it continue using the original renderer. The complete classic catalog remains available, including expressions, skin tones and accessories that do not yet have validated realistic artwork. The editor explicitly identifies the staged realistic catalog; it never silently ignores unsupported choices. New random defaults use only supported realistic choices. Saved realistic payloads with unsupported combinations fall back to the classic renderer, preserving their choices. Failed artwork loads also fall back instead of leaving an empty avatar.

A downgrade to a build without the optional style field cannot read newer result payloads. Retain reports and use a compatible reader; do not restore an older database over subsequent writes. No database migration or authentication change is introduced.

## Artwork and composition

Handheld objects sit below the complete original hands; no artificial finger fragments are overlaid. The open-palm pose limits how convincingly some objects can be grasped.

The browser stacks 512-square lossless WebP delivery assets on a 1024-coordinate SVG canvas, preserving the anchors of the unmodified 1024 masters, ordered by depth. Head, clothing and hands use separate vector clips, preserving the approved face pixels. Clothes cover the former green torso; the hands layer is clipped to exclude its historical neck fragment. Glasses and their shadow are independent of hair. Hats use validated hair combinations: incompatible hair is reset when selecting a hat; selecting incompatible hair removes the hat. The editor shows the resulting selection before confirmation.

The current release provides 12 hair choices including bald, six clothes and 12 hats plus none, glasses, headsets, necklaces, earrings, a badge and 12 handheld objects plus none. Nine skin tones use matching base, ears and hands, preserving clothing and eyes. The six skin details and pacifier/zipper/gum mouth overlays are available. Other expressions remain in the classic style until matching face artwork is validated. Hair color remains fixed to its source artwork. T-shirts and hoodies support eight material colors; the original green T-shirt uses the approved base pixels. Uniforms, reflective vests and plaid shirts retain their source palette and hide the color selector. The original catalog is retained in the classic style.

Artwork was developed with Muse and the integrated image editor, then checked locally. It is original toy artwork, not official LEGO/Minecraft/Kahoot assets. Generic uniform images contain no institutional wordmark; any configured instance logo is composed at runtime through the existing branding mechanism. Source studies and generation prompts remain outside the repository. Public application assets contain no accounts, quizzes or environment configuration.

## Validation

Shared tests cover strict style parsing, historical payloads, supported random defaults and hat/hair rules. Browser coverage exercises six independent mobile participants, draft reload, host lobby, podium and retained report selections. Existing classic-avatar, deadline, disabled-mode and account-isolation scenarios remain required. Asset and visual checks complement functional tests; a passing protocol test alone does not establish visual fidelity.

A bounded server contract test reserves and finalizes signed realistic avatar choices for ten synthetic classes of thirty players, checks class isolation and retains all 300 selections in game records. It uses in-process HTTP and fake socket transports: it is functional capacity coverage, not a benchmark of 300 phones or production network throughput.
