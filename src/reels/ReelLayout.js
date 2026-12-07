import { MAIN_WINDOW, MAX_ROWS, ROW_TO_SIZE, TOP_WINDOW } from "./reelConfig"

export default class ReelLayout {
    constructor(rows, type = "main") {
        this.setRows(rows, type);
    }

    setRows(rows, type) {
        const size = ROW_TO_SIZE[rows];
        this.rows = rows;
        this.size = size;
        this.cellWidth = type === "main" ? MAIN_WINDOW.width : TOP_WINDOW.width;
        this.cellHeight = type === "main" ? MAIN_WINDOW.height : TOP_WINDOW.height;
        this.poolSize = type === "main" ? MAX_ROWS + 1 : TOP_WINDOW.cells;
    }

    setReelX(index, type) {
        return type === "main" ? MAIN_WINDOW.left + index * MAIN_WINDOW.pitch : TOP_WINDOW.left + index * TOP_WINDOW.pitch;
    }

    cellCenterY() {

    }
}