import { Container } from "pixi.js"
import { button, sprite } from "./kit";

export const createSpinControls = (parent, cfg, actions) => {
    const root = parent.addChild(new Container);
    const spinImage = sprite("spinn1");
    const spin = root.addChild(button(spinImage, () => actions.spinPressed(), cfg.spin));
    return {
        root,
        render(state) { spin.setEnabled(state.phase === "idle") },
        destroy() { root.destroy({ children: true }) }
    }
}