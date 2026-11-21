// kipphi-player 里两个写死的默认值不适合正式演示：判定线默认偏黄、连击标题写 KIPPHI。
// 打包完在这里改掉，比 fork 一份源码轻。
import fs from "node:fs";

const target = "../player.bundle.js";
let code = fs.readFileSync(target, "utf8");
code = code.split("[200, 200, 120]").join("[238, 238, 238]");
code = code.split('"KIPPHI"').join('"COMBO"');
fs.writeFileSync(target, code);
console.log("patched", target, code.length);
