// How long to linger after something happens, in milliseconds, so people can follow a bot's turn. Ordinary moves are brisk; big moments are slow.
export const PAUSE = { play: 260, move: 560, buy: 750, found: 950, chest: 950, trap: 1200, dare: 1200, grab: 950, cavein: 1900, sprung: 2100, wake: 2200, water: 2300, relic: 2500, escaped: 2600, lost: 2600, hurt: 2800 };
/** The longest pause owed to anything logged after event number `since`. */
export const paceOf = (log, since) => log.reduce((t, e) => e.id > since ? Math.max(t, PAUSE[e.type] ?? 0) : t, 0) || 450;
