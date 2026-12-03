# Guest view

A 3D walkthrough page for invited viewers only. It asks for a passphrase first and decrypts its content in the browser. It is not listed on the home page or the roadmap.

## What is in this folder

- `index.html`: the passphrase page. It holds an input box and the decryption code, and no content.
- `data.bin`: the encrypted content (page script and images in one pack, AES-256-GCM, key derived from the passphrase with 400,000 rounds of PBKDF2-SHA256). It cannot be read without the passphrase.

Neither the source nor the passphrase lives in this repository. To change the content or the passphrase, the author rebuilds and re-encrypts locally and replaces these two files. Other makers do not need to touch this folder.

## Verification

Checked on 2026-12-03 on a Mac mini (Apple M4, headless Chrome driven by Playwright, WebGL on the real GPU) against the encrypted build: 14 checks each at a phone portrait viewport (390×664) and a desktop viewport (1280×720), including "a wrong passphrase does not open it", "the right one does", and real taps and clicks after entry. All 28 passed. Not tested on a physical phone.

## Who opens this, and AI material

- Who opens this: invited viewers who have the link and the passphrase.
- AI material: the page code was written by a person working with AI. The content includes AI-generated illustrative images; object photos are original photographs.
