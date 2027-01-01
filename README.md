# git push mum

**After midnight, my code only goes live if my mum says yes. She cannot code.**

[![A comic. On the left, his mother in pink curlers shouts: Go to sleep! On the right, her son is blown away behind his laptop, and his terminal says: remote rejected.](gate/public/img/card.jpg)](https://git-push-mum-caup7.sprites.app)

The agent is the gate: it receives the push, checks it, calls her, understands what she says out loud, and does it. I cannot talk it round. She never opens a laptop, never reads code and never has to type: a button is enough, or her voice, in her own language.

I push. The code is tested, searched for passwords, and set aside. Then my mother's phone rings, in Tunis:

> 📞 Your son wants to change the page where people pay. It is 3:12.
> He says: "two minutes, I promise"
> The automatic checks found nothing broken.
>
> **Yes · No · Eat first · Go to sleep**

My terminal waits. She answers with a button or with her voice, in French or in Tunisian Arabic. If she says "Dors", this is what I get:

```
$ git push -o "two minutes, I promise" mum main
remote: checking your code before bothering her…
remote: checks passed.
remote: calling your mother…
remote: ringing… (10 s)
remote: She said: « Dors. »
remote: Your code is put aside, not lost.
 ! [remote rejected] main -> main (pre-receive hook declined)
```

**Be her for one night: https://git-push-mum-caup7.sprites.app** (no account, works on a phone, in English or French)

**The real site she guards: https://approved-by-mum-caup7.sprites.app**

**Every answer so far: https://git-push-mum-caup7.sprites.app/registry**

> **Honest status:** she gets the real phone next. Until then I play her, from my own Telegram, on the same Sprites, with the same rules except one: a stand-in skips the WorkOS check, because WorkOS knows it is me and the gate refuses me. The registry stamps every one of those answers "in rehearsal". Tonight, she is you.

During Hack-mas she is asked at any hour, not only after midnight. I push in the daytime too, and I wanted her opinion.

Built for [Fly.io Hack-mas 2026](https://fly.io/hackmas/).

## What she can say

| She says | What happens |
| --- | --- |
| Yes | That exact version goes live. Not the next one. |
| No | The code is put aside. |
| Eat first | I cannot ask again for half an hour. |
| Go to sleep | Her phone stops ringing until the morning. At 8:00 she is asked about what she slept through. |
| Put it back | The whole production server goes back to the way it was, and so does git. |
| It is written too small | A model writes the change, the same tests run, she looks at before and after. If she likes it, it goes live as a commit by `Mum`. My next push is refused until I pull her work. |

Anything unclear is never a yes. "Oui mais non" is not a yes.

## How it works

```
 my laptop                 THE GATE (Sprite)                          my mum
 git push mum  ──────►  git over HTTPS, pre-receive hook  ──────►  Telegram: buttons, voice
 (stays open,           sets the exact version aside       ◄──────  "Dors."
  up to 10 min)               │              │
                              ▼              ▼
                THE CELL (Sprite)       PRODUCTION (Sprite)
                no internet, no keys    checkpoint, then release
                wiped before each run   "Put it back" = restore
```

- **Three Sprites, three jobs.** The gate holds the repository and the registry. The cell runs my code, and its network policy denies everything. Production only takes files from the gate.
- **The cell is wiped before every run.** The gate restores its clean checkpoint each time. The house tests live in the cell, so deleting my own tests at 3 a.m. does not help.
- **"Put it back" is a real rewind.** Before each release the gate checkpoints production. When she says so, it restores the whole server.
- **Sprite grants instead of keys.** The gate can release, checkpoint and restore production, and wipe the cell. Nothing else can.
- **Connectors.** Telegram rings her, Deepgram listens to her, OpenRouter writes what she asks for (free models only). None of these keys is ever on a Sprite.
- **An automation** wakes the gate at 8:00 in Tunis.
- **Asleep the rest of the time.** An open `git push` keeps the gate awake. When nobody is pushing, everything sleeps.

### Is it really her? (WorkOS)

I am the weak point here, so the gate is built against me. She signs in with WorkOS from a link in her own Telegram. The link never appears in my terminal, because then I would get her session. I had to sign in first, as "the son". Since then the gate refuses me as my mother, even with `me+mum@gmail.com`. Her session is checked again at the moment she says yes. A no never needs papers. The registry shows a seal of eight characters, never her name.

The gate is a public client with PKCE, so there is no WorkOS secret to steal.

### What did she say? (Deepgram)

Every voice message is transcribed twice, once in Tunisian Arabic and once in French. One "no" in either is enough to stop everything. A "yes" has to be the whole message, with at least 70% confidence, and the other language must not have heard a longer sentence. Only the words that hold things back are boosted. Her voice is opted out of model training. Her recordings stay on the gate and are never published.

### Who decides?

Code does. The sentence she reads is computed from git and the clock, never written by a model. The model that writes her changes only returns text edits: code checks that they stay inside the site, add no script, and move no price unless she said a number herself, then the same tests run. If no model answers, "It is written too small" still works, with a rule written in the code.

## I tried to cheat

[`ops/cheats.sh`](ops/cheats.sh) runs on the real Sprites, with a pretend phone. The rest is in `test/`.

| Cheat | Result |
| --- | --- |
| Add a password, then delete it in the next commit | Stopped. She is not woken up. |
| Delete my tests and break the page | Stopped by the house tests. |
| Say yes from another phone, or forge Telegram | Nothing moves. |
| Push new code while it rings, then use the old yes | The old yes is worth nothing. |
| Swap the files after she was asked | "These are not the files she approved." |
| Sign in as my mother | "Bien essayé. Tu es son fils, pas sa mère." Nice try: you are her son, not her. |

**What it cannot stop:**

- I still own the Fly.io account. I could log in to the servers, go around her, and even edit the registry.
- I am the one who creates her invitation. With a second address at another company, I could open it myself before she does. WorkOS proves that it is the same person every time, and not my account. It cannot prove that she gave birth to me.

The gate protects the site from me at 3 a.m., not from me with a plan.

## The rehearsal

Visitors stand in for her. Each visitor gets a room with its own repository, its own shop and its own live page. Behind the page there is a real `git push`, through the public address, with the same hook and the same rules. It is always 3:12. Nothing in there can reach her phone, her site or her registry.

## Run it

You need Node 24 or later, git and [gitleaks](https://github.com/gitleaks/gitleaks) (`brew install gitleaks`). There is nothing to `npm install`.

```bash
npm test          # real git, pretend phone, pretend ears: about 20 seconds
ops/local.sh      # the rehearsal on http://127.0.0.1:9501
```

On Fly.io: create three Sprites (`git-push-mum`, `mum-cell`, `approved-by-mum`), add the connectors `telegram`, `telegram-files`, `deepgram` and `openrouter`, then:

```bash
export SUFFIX=<the end of your own sprites.app addresses> WORKOS_CLIENT_ID=<yours>
ops/install.sh labels
ops/install.sh cell && ops/install.sh prod && ops/install.sh grants
CELL_CLEAN=<the checkpoint printed by cell> ops/install.sh gate
ops/install.sh alarm
ops/admin.sh webhook https://<your gate>
ops/admin.sh son      # say who you are first
ops/admin.sh invite   # then send her the link
ops/keychain.sh       # your push key goes straight into the Mac keychain
```

| Folder | What is in it |
| --- | --- |
| `gate/` | the gate: git, the hook, Telegram, identity, voice, wishes, the visitor's page |
| `cell/` | the cell and the house tests |
| `prod/` | production |
| `site/` | the site she is in charge of |
| `test/` | the whole circuit, the rooms, her words, both languages, and the cheats |
| `design/` | the share card and the cover, drawn with the same ink as the page |

## Credits

Every picture is drawn by code, line by line, in your browser: [`gate/public/ink.js`](gate/public/ink.js) has the characters, [`gate/public/panels.js`](gate/public/panels.js) the scenes. No photo, no generated image. The letters are [Londrina Solid](https://fonts.google.com/specimen/Londrina+Solid) and [Rubik](https://fonts.google.com/specimen/Rubik), both under the SIL Open Font License. In the video the voice is mine, and until she picks up I lend it to her too. The bell is a real one: [UK GPO telephone model 706](https://freesound.org/s/686655/), recorded by odilonmarcenaro, CC0. The code was written with Claude Code during Hack-mas. The mother is real.

MIT licence.
