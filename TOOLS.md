# TOOLS.md - Local Notes

Skills define _how_ tools work. This file is for _your_ specifics — the stuff that's unique to your setup.

## What Goes Here

Things like:

- Camera names and locations
- SSH hosts and aliases
- Preferred voices for TTS
- Speaker/room names
- Device nicknames
- Anything environment-specific

## Examples

```markdown
### Cameras

- living-room → Main area, 180° wide angle
- front-door → Entrance, motion-triggered

### SSH

- home-server → 192.168.1.100, user: admin

### TTS

- Preferred voice: "Nova" (warm, slightly British)
- Default speaker: Kitchen HomePod
```

## Why Separate?

Skills are shared. Your setup is yours. Keeping them apart means you can update skills without losing your notes, and share skills without leaking your infrastructure.

---

Add whatever helps you do your job. This is your cheat sheet.

## Docker

- The project workspace is `/home/node/my-app`.
- For Docker Compose commands, first change directory to the host-mirrored path:
  `cd "/Users/macaidev/Downloads/super-chatbot 3"`
- Docker CLI and Compose are available through the mounted Docker Desktop socket.
- After code or configuration changes, validate before rebuilding.
- Typical deployment command:
  `docker compose up -d --build`
- Check status and logs after deployment:
  `docker compose ps`
  `docker compose logs --tail 120 <service>`
- Do not remove volumes, prune Docker, or delete containers/images unless the user explicitly requests it.

## Related

- [Agent workspace](/concepts/agent-workspace)
