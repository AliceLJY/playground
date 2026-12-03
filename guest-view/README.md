# Guest view

A 3D walkthrough page for invited viewers only. It asks for a passphrase first and decrypts its content in the browser. It is not listed on the home page or the roadmap.

## What is in this folder

- `index.html`: the passphrase page. It holds an input box and the decryption code, and no content.
- `data.bin`: the encrypted content (page script, 3D model data and images in one pack, AES-256-GCM, key derived from the passphrase with 400,000 rounds of PBKDF2-SHA256). It cannot be read without the passphrase.
- `p/*.bin`: 36 encrypted panorama files, two sizes for each of the 18 standing points (`h` for computers and tablets, `m` for phones). They are ray-traced 360° renders of the same model. Each is encrypted with AES-256-GCM under a separate random key, and that key sits inside `data.bin`, so the panoramas open only after the passphrase does. The page fetches them one at a time as the viewer moves.

Neither the source nor the passphrase lives in this repository. To change the content or the passphrase, the author rebuilds and re-encrypts locally and replaces these files. A panorama that has not changed encrypts to the same bytes, so republishing does not add a second copy of it to the history. Other makers do not need to touch this folder.

## Verification

Checked on 2026-12-03 on a Mac mini (Apple M4, headless Chrome driven by Playwright, WebGL on the real GPU) against the encrypted build, at a phone portrait viewport (390×664) and a desktop viewport (1280×720): 38 click checks in total, including "a wrong passphrase does not open it", "the right one does", "the panorama shown is the one for the current standing point", "the panorama lines up with the model" and switching between the two views. A separate run of the whole automatic tour passed 12 checks: all 18 standing points reached, the picture moving 99% of the time, and the panorama view on screen 99% of the time. Not tested on a physical phone or inside WeChat.

## Who opens this, and AI material

- Who opens this: invited viewers who have the link and the passphrase.
- AI material: the page code was written by a person working with AI. The content includes AI-generated illustrative images and panoramas rendered from the 3D model with Blender; object photos are original photographs.
