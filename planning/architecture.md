# Wayword: architecture

Drawn on Dec 27, 2026 from reading the code. The plan for accounts lives in [docs/ACCOUNTS.md](../docs/ACCOUNTS.md) and is not repeated here.

Colours: purple is a person, yellow is ours, grey is an outside service, and a dashed box is built but switched off.

## Level 1: the people and outside services

```mermaid
flowchart TB
  learner(["Traveller<br/>learning phrases"]):::person
  way["Wayword<br/>phrasebook and practice, works offline"]:::app
  hosts["GitHub Pages and Vercel<br/>serve the same files at two addresses"]:::outside
  phone["Phone or browser speech<br/>reads aloud, checks what you said"]:::outside
  eleven["ElevenLabs<br/>makes recordings, once, before release"]:::outside
  aws["Amazon Web Services<br/>optional accounts and sync"]:::off
  learner -->|listens, speaks, types| way
  hosts -->|deliver| way
  way -->|asks for voice and speech check| phone
  eleven -->|recordings shipped as files| way
  way -.->|when switched on| aws
  classDef person fill:#6250d6,stroke:#3b2f8f,color:#ffffff
  classDef app fill:#ffd84d,stroke:#a37800,color:#1b1836
  classDef outside fill:#dcdce6,stroke:#77778c,color:#1b1836
  classDef off fill:#ffffff,stroke:#a84a00,stroke-dasharray:6 4,color:#1b1836
```

## Level 2: the main parts

```mermaid
flowchart TB
  learner(["Traveller"]):::person
  subgraph device["On the phone"]
    ui["Screens and practice<br/>js/app.js and helpers"]:::app
    store[("Progress on this device<br/>js/store.js, localStorage")]:::app
    sw["Offline copy<br/>sw.js"]:::app
    acct["Account and sync code<br/>js/account.js, js/sync.js"]:::off
  end
  content["Phrases, sounds and recordings<br/>content/"]:::app
  tools["Content tools on the Mac<br/>scripts/: record, cross-check, validate"]:::app
  sync["Sync server<br/>server/, described in infra/"]:::off
  learner --> ui
  ui -->|saves| store
  ui -->|loads through| sw
  sw -->|keeps a copy of| content
  tools -->|write and check| content
  ui -.-> acct
  acct -.->|sends progress| sync
  classDef person fill:#6250d6,stroke:#3b2f8f,color:#ffffff
  classDef app fill:#ffd84d,stroke:#a37800,color:#1b1836
  classDef outside fill:#dcdce6,stroke:#77778c,color:#1b1836
  classDef off fill:#ffffff,stroke:#a84a00,stroke-dasharray:6 4,color:#1b1836
```

**Worth knowing**
- There is no build step. What is in the repo is what gets served.
- The phone holds the only copy of someone's progress until accounts are switched on.
- `content/lang/` is the vetted phrase set and is never edited. New phrases go in `content/added/` as labelled drafts.

Level 3 is left out: the only large part is `js/app.js`, and [docs/HANDOFF.md](../docs/HANDOFF.md) has a map of the code.
