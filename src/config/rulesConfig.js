// Game rules popup content (ui/popups.js). Pays are x the total bet, so the
// table follows the current bet. `art` = symbol picture (symbols sheet).

// page 1 pay table. Each row: [count, x total bet]
export const PAYTABLE = {
  premium: [
    { art: "Elephant_1", pays: [[6, 20], [5, 10], [4, 4], [3, 2]] },
    { art: "Elephant_2", pays: [[6, 15], [5, 7.5], [4, 3], [3, 1.5]] },
    { art: "Elephant_3", pays: [[6, 20], [5, 10], [4, 4], [3, 1]] },
    { art: "Lotus wild_1", pays: [[6, 1], [5, 0.5], [4, 0.3], [3, 0.2]] },
    { art: "Bell_1", pays: [[6, 1], [5, 0.5], [4, 0.3], [3, 0.1]] },
    { art: "Penuts_1", pays: [[6, 1], [5, 0.5], [4, 0.3], [3, 0.2]] },
  ],
  low: [
    { art: "symbol-A1", pays: [[6, 1], [5, 0.5], [4, 0.3], [3, 0.2]] },
    { art: "symbol-K1", pays: [[6, 1], [5, 0.5], [4, 0.3], [3, 0.2]] },
    { art: "symbol-Q1", pays: [[6, 1], [5, 0.5], [4, 0.3], [3, 0.2]] },
    { art: "symbol-J1", pays: [[6, 1], [5, 0.5], [4, 0.3], [3, 0.2]] },
    { art: "Plant_1", pays: [[6, 1], [5, 0.5], [4, 0.3], [3, 0.2]] },
    { art: "symbol-10", pays: [[6, 1], [5, 0.5], [4, 0.3], [3, 0.2]] },
  ],
};

export const RULES_WILD =
  "This symbol is WILD and substitutes for all symbols except BONUS. " +
  "WILD symbol appears only on reels 2, 3, 4 and 5.";

export const RULES_WAYS =
  "Wins awarded for left to right adjacent reels. Reels 1 and 6 can have up to 7 symbols. " +
  "Reels 2, 3, 4 and 5 can have up to 8 symbols. The top row of reels 2 to 5 spins " +
  "independently from right to left. In total the maximum number of possible ways to win is 200704.";

/**
 * The FREE SPINS RULES block on page 2 (popups.js drawFreeSpinsPage): the
 * scatter's picture, its pays (x total bet) and the free spins it awards.
 * Checked against the server: 5 scatters awarded 17 free spins and paid
 * scatter_payout 100 on a $5 bet (20x). The 4 / 6 values follow the same
 * table as the rest of the rules text: confirm them with the game's maths.
 */
export const FREE_SPINS_RULES = {
  scatterArt: "Bell_1",
  pays: [[6, 100], [5, 20], [4, 5]],      // [count, x total bet]
  awards: [[6, 22], [5, 17], [4, 12]],    // [count, free spins]
  scatterText:
    "This is the BONUS symbol. It appears on all reels. " +
    "Hit 4 or more BONUS symbols anywhere on the reels to trigger the FREE SPINS ROUND.",
  wildText:
    "During the free spins round WILD symbols hit with a random multiplier. Every time a WILD is " +
    "involved in a winning combination its multiplier is added to the tumble multiplier. At the end " +
    "of the tumble sequence the multiplier applies to the total win of that tumble sequence.",
  retriggerText: "Hit 3 or more BONUS symbols during the feature to win 5 more free spins.",
};

/**
 * Pages 2 to 7, top to bottom. A block is { heading } or { text }, or
 * { layout: "freeSpins" } for the FREE SPINS RULES block (FREE_SPINS_RULES).
 * Values that follow the game's settings come in as arguments.
 */
export const rulesPages = ({ minBet, maxBet, buyX }) => [
  [
    { heading: "TUMBLE FEATURE" },
    {
      text:
        "The TUMBLE FEATURE means that after every spin, winning combinations are paid and all " +
        "winning symbols disappear. The remaining symbols fall to the bottom of the screen and the " +
        "empty positions are replaced with new symbols coming from above. New symbols are of the " +
        "same size as the initial spin result, before tumbles.",
    },
    {
      text:
        "Tumbling will continue until no more winning combinations appear as a result of a tumble. " +
        "All wins are added to the player's balance after all the tumbles resulted from a base spin have been played.",
    },
    { heading: "FREE SPINS RULES" },
    { layout: "freeSpins" },
  ],
  [
    { heading: "BUY FREE SPINS" },
    {
      text:
        `The FREE SPINS round can be bought from the base game for ${buyX}x the current total bet. ` +
        "A bought spin always lands enough BONUS symbols to start the round.",
    },
    { heading: "DOUBLE CHANCE TO WIN FEATURE" },
    {
      text:
        "Turn the DOUBLE CHANCE TO WIN FEATURE on to double the chance of triggering FREE SPINS " +
        "naturally. While it is on, the bet per spin is increased by 25% and BUY FREE SPINS is not available.",
    },
  ],
  [
    { heading: "GAME RULES" },
    { text: "Only the highest win is paid per way. Wins on different ways are added together." },
    { text: "All values are expressed as actual wins in coins and follow the current total bet." },
    { text: `MINIMUM BET: ${minBet}\nMAXIMUM BET: ${maxBet}` },
    { text: "Malfunction voids all pays and plays." },
  ],
  [
    { heading: "HOW TO PLAY" },
    { text: "Press + or - to open the bet menu and choose your bet. Press SPIN to play." },
    { text: "Hold SPACE for turbo spin." },
    { heading: "MAIN GAME INTERFACE" },
    { text: "MENU opens the system settings. i opens these rules." },
    { text: "The arrows above SPIN switch the spin speed: normal, turbo and quick." },
    { text: "AUTOPLAY opens the autoplay settings." },
  ],
  [
    { heading: "SYSTEM SETTINGS" },
    {
      text:
        "AMBIENT MUSIC - turns the game music on or off\n" +
        "SOUND FX - turns the game sounds on or off\n" +
        "GAME HISTORY - shows your past rounds",
    },
    { heading: "BET MENU" },
    { text: "Set the BET and the COIN VALUE, or step the TOTAL BET directly. BET MAX sets the highest bet." },
  ],
  [
    { heading: "AUTOPLAY" },
    { text: "Choose the number of spins with the slider, then press START AUTOPLAY." },
    { text: "TURBO SPIN and QUICK SPIN make the reels spin faster. SKIP SCREENS skips the win screens." },
    {
      text:
        "Autoplay stops when STOP is pressed, when FREE SPINS are won, or when the balance is too low for the next spin.",
    },
  ],
];

export const RULES_PAGE_COUNT = 7;
