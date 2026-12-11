# Realistic modular player avatars

The realistic style uses transparent static layers derived from the approved casual-master v15 reference. The existing React editor, signed join ticket, server deadline, reconnect state and result snapshots remain authoritative. No player uploads, AI calls, animation loops or external image service run during a game.

## Compatibility

Avatar payloads accept an optional `style` of `realistic` or `building-toy`. Historical payloads without it continue using the original renderer. The complete classic catalog remains available alongside the realistic style. New random defaults use supported realistic combinations. Saved realistic payloads with unsupported combinations fall back to the classic renderer, preserving their choices. Failed artwork loads also fall back instead of leaving an empty avatar.

A downgrade to a build without the optional style field cannot read newer result payloads. Retain reports and use a compatible reader; do not restore an older database over subsequent writes. No database migration or authentication change is introduced.

An authorized join ticket may finish connecting after the host starts a question. Successful delayed joins receive the current question number and shared player state through the existing events. After a question is closed, they wait for the next question instead of receiving a stale answer screen. Locked games and rejected joins retain their existing checks.

## Artwork and composition

Handheld objects sit below the complete original hands; no artificial finger fragments are overlaid. The open-palm pose limits how convincingly some objects can be grasped.

Student waiting screens show the avatar as a responsive central figure, sized against both viewport width and height. The mobile editor uses a larger preview above its controls and scrolls normally; the preview remains sticky only on wider screens. Black irises are the default artwork, with pupil reflections, eye whites and heart symbols preserved. There is no eye-color selector or new payload field.

The browser stacks 512-square lossless WebP delivery assets on a 1024-coordinate SVG canvas, preserving the anchors of the unmodified 1024 masters, ordered by depth. Head, clothing and hands use separate vector clips, preserving the approved face pixels. Clothes cover the former green torso; the hands layer is clipped to exclude its historical neck fragment. Glasses and their shadow are independent of hair. Hats use validated hair combinations: incompatible hair is reset when selecting a hat; selecting incompatible hair removes the hat. The editor shows the resulting selection before confirmation.

The current release covers every existing catalog choice: nine skin tones, six skin details, normal/large nose and ears, five eyebrow styles, six eye expressions, glasses, three makeup colors, ten mouth choices, three lipstick colors, twelve hair choices in eight colors, six clothes, twelve hats plus none, headsets, necklaces, earrings, a badge and twelve handheld objects plus none. T-shirts and hoodies support eight material colors; the original green T-shirt uses the approved base pixels. Uniforms, reflective vests and plaid shirts retain their source palette and hide the color selector.

Facial regions use matching skin variants and independent layers, allowing eyes, brows, nose and mouth to combine. Lipstick follows the selected mouth; pacifier, zipper and gum overlays conceal it. Bandages appear above the facial replacement regions. Hair masks exclude embedded skin, eyebrows and glasses from the source studies. Makeup, eyebrow slits, the unibrow bridge and tooth refinements include local overlays rather than a separate generated 3D render for every combination. The modular variant follows the approved reference but is not pixel-identical to the original preset.

Artwork was developed with Muse and the integrated image editor, then checked locally. It is original toy artwork, not official LEGO/Minecraft/Kahoot assets. Generic uniform images contain no institutional wordmark; any configured instance logo is composed at runtime through the existing branding mechanism. Source studies and generation prompts remain outside the repository. Public application assets contain no accounts, quizzes or environment configuration.

## Validation

Shared tests cover strict style parsing, historical payloads, supported random defaults and hat/hair rules. Browser coverage exercises six independent mobile participants, draft reload, host lobby, podium and retained report selections. A separate browser test delays the finalized ticket response until another player can answer the active question, then verifies that the delayed player can answer and finish too. Server tests also cover generated names and entry after answer reveal. Existing classic-avatar, deadline, disabled-mode and account-isolation scenarios remain required. Asset and visual checks complement functional tests; a passing protocol test alone does not establish visual fidelity.

A bounded server contract test reserves and finalizes signed realistic avatar choices for ten synthetic classes of thirty players, checks class isolation and retains all 300 selections in game records. It uses in-process HTTP and fake socket transports: it is functional capacity coverage, not a benchmark of 300 phones or production network throughput.
