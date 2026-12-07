// Every sound in the game: which file plays for which moment, and how loud.
// Files are in public/assets/sound. Change a file here to re-point a moment.
// volume: 0..1 (on top of the music / effects master volume below).
// synth: a sound made in code (audio/synth.js) for moments with no recorded
// sound yet. Replace `synth: "tick"` with `file: "My Sound.ogg"` to use a
// real file instead; nothing else changes.
//
// Not used yet (for features still to come): Elephant_Kingdom_Jungle.ogg
// (a second, quieter music track), Lotus_Scatter.ogg, free_spin_landing.ogg,
// collection.ogg.

export const SOUND_FILES = {
    music: { file: "Elephant_Kingdom.ogg", volume: 0.45, loop: true },   // ambient music (setting: AMBIENT MUSIC)

    // reels
    spinLoop: { file: "Reel_Spin_Premium.ogg", volume: 0.8, loop: true }, // while the reels spin
    reelStop: { file: "Reel_Stop_Premium.wav", volume: 0.6 },             // each reel lands (top row first)
    anticipation: { synth: "riser", volume: 0.5 },                        // a reel holds under the Level Up pillar (3 scatters down)

    // wins: one of these when a board wins, by the round's win so far / total bet
    winSmall: { file: "win_small.ogg", volume: 0.7 },      // under WIN_SOUND_TIERS.medium x bet
    winMedium: { file: "win_medium.ogg", volume: 0.6 },
    winLarge: { file: "win_large.ogg", volume: 0.55 },     // WIN_SOUND_TIERS.large x bet and over

    // each symbol's own sound when it wins (SYMBOL_SOUNDS); the elephants'
    // calls are long, so the music dips under them
    elephantTrumpet: { file: "elephant trumpet.wav", volume: 0.8 },
    waterSpray: { file: "Water_Animation.wav", volume: 0.7 },
    babyElephant: { file: "Baby Elephant_l.wav", volume: 0.8 },
    bellWin: { file: "Golden_Wild.ogg", volume: 0.7 },
    lotusWin: { file: "Flower_Win.ogg", volume: 0.7 },
    peanutWin: { file: "Peanut_Bounce.ogg", volume: 0.7 },
    leafWin: { file: "Leaf_Rustle.ogg", volume: 0.8 },
    letterWin: { file: "Numbers.ogg", volume: 0.45 },

    // big wins (ui/bigWin.js)
    bigWinSwitch: { file: "big_win_switch.ogg", volume: 0.55 },        // each NICE! / MEGA! ... title comes in
    bigWinCount: { file: "win_countup.ogg", volume: 1, loop: true },   // while the amount counts up (a quiet file)
    bigWinEnd: { file: "big_win_count_up_end.ogg", volume: 0.8 },      // the count stops on the full amount

    // tumbles
    tumblePop: { file: "collection_update.ogg", volume: 0.7 },   // the winners pop out
    tumbleLand: { file: "Reel_Stop_Premium.wav", volume: 0.35 }, // the new symbols land (softer than a reel stop)

    // popups and buttons
    click: { synth: "tick", volume: 0.5 },                        // any button
    popupOpen: { synth: "whoosh", volume: 0.4 },                  // menu / rules / autoplay / bet / buy opens
    popupClose: { synth: "whooshOut", volume: 0.3 },              // ...and closes
    freeSpinsWon: { file: "free_spin_win.ogg", volume: 0.8 },     // the free spins congratulations popup
};

// symbol id (server) -> its win sound. Highest paying first: when several
// symbols win together only the first one listed here plays.
export const SYMBOL_SOUNDS = {
    A: "elephantTrumpet", // Elephant_1, the big elephant
    B: "waterSpray",      // Elephant_2, the kid spraying water
    C: "babyElephant",    // Elephant_3, the kid with the flower
    SC: "bellWin",        // Bell
    WD: "lotusWin",       // Lotus
    D: "peanutWin",       // Peanuts
    E: "leafWin",         // Plant
    F: "letterWin", G: "letterWin", H: "letterWin", I: "letterWin", J: "letterWin", // A K Q J 10
};

// sounds long enough that the music dips under them (sound.playOverMusic)
export const OVER_MUSIC = new Set(["elephantTrumpet", "waterSpray", "babyElephant"]);

// win sound by the round's win so far, in total bets
export const WIN_SOUND_TIERS = { medium: 2, large: 10 };

export const SOUND_MASTER = {
    music: 1,           // master volume for the music
    effects: 1,         // master volume for everything else
    musicDuck: 0.3,     // music drops to this (x its volume) under an elephant call
    fadeSeconds: 0.25,  // loops and ducking fade this long
};
