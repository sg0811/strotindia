# STROT — From Sources to Resources

STROT is a community-based educational resource-sharing initiative connecting useful
academic books and learning resources with students who need them, through thoughtful
matching rather than indiscriminate collection. Pilot geography: Pune and
Pimpri-Chinchwad.

## Stack

Astro (static output) deployed on Cloudflare Pages, with Cloudflare Pages Functions, D1
and R2 planned for the native forms, matching workflow and resource-photo storage.

## Commands

All commands run from the project root:

| Command           | Action                                      |
| :----------------- | :------------------------------------------- |
| `npm install`      | Install dependencies                         |
| `npm run dev`       | Start the local dev server at `localhost:4321` |
| `npm run build`     | Build the production site to `./dist/`       |
| `npm run preview`   | Preview the production build locally         |

## Status

Phase 2 of the implementation plan: public page copy and a Resources section are in
place. Native forms (Offer Books, Request Books, School Partnership, Join Hands),
D1/R2 wiring and admin tooling are next.
