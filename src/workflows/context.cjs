const { createConfluenceClient } = require("../clients/confluence/client.cjs");
const { createBookstackClient } = require("../clients/bookstack/client.cjs");

function createContext(config, { roots, log } = {}) {
  const confluence = createConfluenceClient({
    base: config.confluenceBase,
    user: config.confluenceUser,
    token: config.confluenceToken,
  });
  const bookstack =
    config.mode === "export"
      ? null
      : createBookstackClient(
          {
            base: config.bookstackBase,
            tokenId: config.bookstackTokenId,
            tokenSecret: config.bookstackTokenSecret,
          },
          (message) => log?.(message),
        );

  return { config, roots, confluence, bookstack, log };
}

module.exports = { createContext };
