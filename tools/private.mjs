// tools/private.mjs: what must never stand in a file that leaves this Mac, a
// home folder path or a key. One home for the checks of the project's files
// (readme.test.mjs), the public copy of the game (public.mjs) and the public
// commit (public-commit.mjs).

// Built from pieces, so that this file does not find itself.
export const SECRETS = {
  'a home folder path': new RegExp(`/(?:${['Us', 'ers'].join('')}|${['ho', 'me'].join('')})/[A-Za-z0-9._-]+`),
  'a private key': new RegExp(`${'-'.repeat(5)}BEGIN [A-Z ]*PRIVATE ${'KEY'}`),
  'a key': new RegExp([
    `${'AK'}IA[0-9A-Z]{16}`,
    `${'gh'}[pousr]_[A-Za-z0-9]{30,}`,
    `${'github'}_pat_[A-Za-z0-9_]{30,}`,
    `\\b${'sk'}-[A-Za-z0-9_-]{32,}`,
    `${'xo'}x[abprs]-[A-Za-z0-9-]{10,}`,
    `${'AI'}za[0-9A-Za-z_-]{35}`,
    `${'ph'}[cx]_[A-Za-z0-9]{32,}`,
  ].join('|')),
};
