# CivicShield frontend

React + TypeScript + Tailwind CSS. Runs on a mock API (browser localStorage) until the Django backend exists.

    npm install
    npm run dev

Demo report: ID `CS-2026-0001`, tracking code `DEMO-1234`.

All data access goes through `src/api/client.ts`. When the backend is ready, replace the bodies of
those functions with real `fetch` calls that follow the API contract; screens do not change.

## Tests

    npm test

Runs 104 automated checks: citizen reporting and tracking, the whole staff workflow (assign, work, evidence,
approve, feedback), provider access limits, organization and account management, photo upload, the public issues page, dashboard figures, the
summary, and the chatbot. Run it after every change. The map itself is not covered (it needs a real browser).

## Adding photos to the public home page

The home page uses drawn illustrations instead of photos. To use real photos, put these files in the `public/` folder
(create it next to `package.json` if it does not exist). They appear behind the illustrations automatically, and
nothing breaks if the files are missing:

- `public/hero.jpg` - the large picture behind the top of the home page (about 1920 x 900 px works well)
- `public/mission.jpg` - the picture beside "How it works" (about 900 x 900 px)

Use photos you have the right to publish. Avoid clear faces of people who have not agreed, and number plates.
