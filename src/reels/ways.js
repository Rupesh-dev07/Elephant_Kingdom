// Megaways win evaluation on the server grid. The server sends the payout but
// not where the wins are, so the game finds the winning cells itself:
// a symbol wins when it is on reels 1, 2, 3 ... next to each other from the
// left, at least MIN_REELS of them. The wild stands in for any paying symbol.
// grid[c] is one reel, top to bottom; reels 2-5 include the top row as row 0.

export const WILD = "WD";
export const SCATTER = "SC";
export const MIN_REELS = 3;

/**
 * @returns {{ wins: { id, reels, ways, cells: [c, r][] }[], cells: [c, r][] }}
 *   wins: one entry per winning symbol; cells: every winning cell once
 *   (a wild that helps two wins is listed once)
 */
export function evaluateWays(grid) {
    if (!Array.isArray(grid) || grid.length === 0) return { wins: [], cells: [] };
    const paying = new Set();
    for (const id of grid[0]) if (id !== WILD && id !== SCATTER) paying.add(id);
    // a wild on reel 1 could start any symbol, but WILD only lands on reels 2-5

    const wins = [];
    for (const id of paying) {
        const cells = [];
        let ways = 1;
        let reels = 0;
        for (let c = 0; c < grid.length; c++) {
            const hits = [];
            grid[c].forEach((s, r) => {
                if (s === id || s === WILD) hits.push([c, r]);
            });
            if (hits.length === 0) break;
            reels++;
            ways *= hits.length;
            cells.push(...hits);
        }
        if (reels >= MIN_REELS) wins.push({ id, reels, ways, cells });
    }

    const seen = new Set();
    const all = [];
    for (const win of wins) {
        for (const [c, r] of win.cells) {
            const key = `${c}:${r}`;
            if (seen.has(key)) continue;
            seen.add(key);
            all.push([c, r]);
        }
    }
    return { wins, cells: all };
}

/**
 * Which cells of a reel were removed by a tumble. The server sends the reel
 * after the tumble: `added` new symbols on top, then the survivors in order.
 * Prefers the cells the ways evaluation called winners; when that doesn't
 * fit what the server sent, it finds the removed cells from the survivors.
 * @returns {number[]} removed rows (top-first indexes into `before`)
 */
export function removedRows(before, after, added, winRows) {
    const survivors = after.slice(added);
    const keep = before.filter((_, r) => !winRows.includes(r));
    if (keep.length === survivors.length && keep.every((s, i) => s === survivors[i])) {
        return [...winRows].sort((a, b) => a - b);
    }
    // match the survivors from the bottom up; everything not matched was removed
    const removed = [];
    let j = survivors.length - 1;
    for (let r = before.length - 1; r >= 0; r--) {
        if (j >= 0 && before[r] === survivors[j]) j--;
        else removed.push(r);
    }
    return removed.reverse();
}
