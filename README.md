THIS IS A WORK IN PROGRESS. 

THIS IS JUST A LAYER BETWEEN YOUR PHONE AND SERVICES YOU COULD USUALLY REACH ON A LAPTOP.

OLIVE IS NOT YOUR FRIEND.

a stochastic parrot cannot think, a flock of pidgeons are not real pigeons 

a computer can never be held accountable, therefore a computer must never make a management decision

Open source, not for profit, APK bridge to agentic CLI, with personality, poetry and pidgeons

contact ginger@deadmanifesto.com for inquiries

contact legal@deadmanifesto.com for requests

independent project, no affiliation with any organisation
© deadmanifesto 2027


# Olive, the smartest pidgeon

Founded at midnight, New Year 2027. Mabel, the other pidgeon, would like it noted that it's spelt "pigeon".

A pidgeon who lives on your own Windows computer and talks to you. You open Olive from your phone, talk out loud, and Olive answers out loud. For real work, Olive hands jobs to a colleague, Mabel, or to full access agents from any service you can plug in, and nothing is changed until you tap yes.

There's no Olive account, server or database. Everything stays on your computer.

The current design for this system has capability to link to Claude code. This will eventually be expanded to be able to access every free and paid agentic chatbot system that you'd like.

**This is 1.1.0, a test version, for Windows and Android only. Only its maker has used it so far, and no outside expert has checked its security.**

## What you need

- A Windows 10 or 11 computer with about 3 GB free
- An Android 10 or newer phone (or any phone's browser, without calls in the background)
- [Claude Code](https://claude.com/claude-code), signed in with your own Claude plan or your own API key
- [Tailscale](https://tailscale.com/download) on both, signed in to the same account
- [Python 3.11 or newer](https://www.python.org/downloads/)
- Google Chrome or Microsoft Edge on the computer

## Set it up

1. Download this repository (Code, then Download ZIP) and unzip it somewhere it can stay.
2. Double-click `Set up Olive.cmd`. It downloads about 900 MB of hearing and voices, starts Olive and shows Olive's address.
3. Get [`app/Olive.apk`](app/Olive.apk) onto your phone and install it. Android will ask if you trust it, because it isn't from the Play Store. Type in that address and tap **open Olive**.
4. Tap **ask to join** on the phone, then **allow** in Olive on the computer.

After that, use `Start Olive.cmd` and `Stop Olive.cmd`. To start Olive with Windows, put a shortcut to `Start Olive.cmd` in the folder that opens when you press Windows + R and type `shell:startup`.

## Read this before you use it

Olive is a front end. The thinking is done by AI models made by other companies, and **every model has risks, open or closed**. Some free ones keep what you send, or learn from it. Using a model means you accept its risks.

Olive shows you these the first time, and again if the wording changes. Nothing goes to a company until you've accepted its section. They're always in the menu under **risks and licences**, and here: [risks, licences and good practice](server/olive/notices.md).

## How it works

| Part | What it does |
| --- | --- |
| `android/` | The phone app: a setup guide, a box for your computer's address, and a window onto your own Olive |
| `app/Olive.apk` | The phone app, ready to install |
| `server/olive/` | Olive: hearing, speaking, memory, jobs and the page you see |
| `server/puppet/` | The birds and their room, drawn by code |
| `server/buttons/` | Setup, start and stop |

## Safety

- Olive listens only on the computer itself. Tailscale passes it to your own devices, and each new device has to be approved by you. It's never opened to the internet.
- The phone app stores one thing: the address. It gives the microphone only to that address.
- Olive can only talk. Mabel works on a copy. Claude Code works on real files, and asks you before edits, commands, publishing and anything else beyond looking, unless you allow edits for that request.
- Your voice never leaves the computer, and ordinary chats keep no sound. The words go to Claude through your own Claude Code.
- Chats are kept on the computer in `%LOCALAPPDATA%\OliveApp`, and you can search, delete or stop saving them in the app.

## Poems

Open the menu, tap **record a poem** and speak. Olive stays silent until you tap done, however long you pause. Your recording is kept on your computer beside its words, laid out by where you paused, and the words light up as it plays. Olive tells you what they noticed about the rhythm, from the words and timings only: they can't hear your tone. You can correct, rename, copy or delete each one.

You can ask for another take: a fresh look, a different angle (rhyming, rhythm or hidden intention), or the same point in fewer words. Every take is kept, and you can record the next one while Olive works.

## More than one opinion

**Ask the flock** in the menu sends one question to several helpers. None of them sees the others' answers. Olive then says where they agree, where they differ, and who didn't answer.

| Helper | What it needs |
| --- | --- |
| Sonnet | Nothing more: it's Claude, without your chat or files |
| OpenCode | [OpenCode](https://opencode.ai) installed on the computer. It uses a free model, with limits that come and go |
| Muse | Your own Muse agent, on your Tailscale network. It can't be called, so it collects tasks when it checks in. You let it in under **devices**, and it can open that one address and nothing else |

Helpers only ever send back words. OpenCode and Muse have had little or no real use here yet.

## Permissions

Claude Code may look around the folder you chose. For anything else it asks, and you can answer:

- once, for that one step
- for a whole folder, until that request finishes. Files that look like passwords or keys, hidden files and Olive's own safety files still ask
- for everything waiting, from one list that shows it all

Commands always ask. Anything that looks like publishing, deleting or sending can't be answered in a batch.

## The floating pigeon

In the Android app, Olive can stay on screen over your other apps. Tap the pigeon to take a screenshot, talk or type. It's off until you turn it on under **menu, floating pigeon**.

Android calls this an accessibility service, and its warning is broad. Olive asks only to draw the pigeon and take pictures, not to read or tap your screen. It takes a picture only when you tap for one, and shows you it before sending it to your computer. Some banking apps complain while it's on.

## Settings

`%LOCALAPPDATA%\OliveApp\settings.json`. Restart Olive after changing it.

| Setting | What it does |
| --- | --- |
| `name` | What Olive calls you |
| `project` | A folder Claude Code may also work in. Use double backslashes: `"C:\\Users\\you\\Documents\\my-project"` |
| `port` | The setup picks a free one, starting at 8020. If you change it, run the setup again |
| `read_claude_code_chats` | `true` lets Olive's memory include your other Claude Code conversations on this computer. Off by default |

## Claude

Olive runs Claude Code, as published by Anthropic, on your computer. You install it and sign in to it yourself, and your use is under your own agreement with Anthropic and counts towards your own plan or API key. Olive never asks for, sees or stores your sign-in. If anything claiming to be Olive asks for it, don't type it.

This project isn't made, endorsed or supported by Anthropic.

## Check your changes

`server\.venv\Scripts\python.exe server\olive\check.py` uses the whole app the way a person would: real server, real browser, and a spoken line through a test microphone. Only the thinking is pretend. It takes about a minute and doesn't touch your own Olive.

## Build the phone app yourself

You need a JDK 17 and the Android SDK with platform 35 and build tools 35.0.0. Make your own signing key and keep it out of this folder.

```powershell
.\android\build.ps1 -Sdk C:\path\to\sdk -Jdk C:\path\to\jdk -Key C:\path\to\my.keystore -PassFile C:\path\to\password.txt
```

The result is `android/build/Olive.apk`. An app signed with a different key won't install over this one, so remove the old one first.

## How it was built

The short version is in [`HISTORY.md`](HISTORY.md).

## Credits

Downloaded by the setup from their makers, not included here:

- Hearing: [Parakeet TDT 0.6B v2](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v2) by NVIDIA, CC BY 4.0, [converted by istupakov](https://huggingface.co/istupakov/parakeet-tdt-0.6b-v2-onnx)
- Words while you talk: [streaming zipformer 20M](https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-en-20M-2023-02-17), Apache 2.0
- Olive's voice: [Piper](https://huggingface.co/rhasspy/piper-voices) voice trained on [VCTK](https://datashare.ed.ac.uk/handle/10283/3443) by the University of Edinburgh, CC BY 4.0
- Mabel's voice: Piper voice trained on [Alba](https://datashare.ed.ac.uk/handle/10283/3270) by the University of Edinburgh, CC BY 4.0
- Speaking: [Piper](https://pypi.org/project/piper-tts/), GPL 3.0 or later

## Licence

GPL 3, in `LICENSE`. You can use and change Olive, and versions you share must stay open. The bird pictures, taken by Olive's maker, are included under the same licence.
