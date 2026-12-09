/* 联调测试：真实思源里验「插入示例数据」+「数据源自检 / 修复映射」
 * 用法：node tools/test-live-samples.js
 * 在「引注-测试」笔记本里建文献库 + 脚注库，插示例、回读校验，跑完删掉自己建的库块。
 */
const fs = require("fs");
const path = require("path");
const Module = require("module");
const origLoad = Module._load;
const ENV = {};
fs.readFileSync("/opt/data/.env", "utf8")
  .split("\n")
  .forEach((l) => {
    const i = l.indexOf("=");
    if (i > 0 && !l.startsWith("#")) ENV[l.slice(0, i).trim()] = l.slice(i + 1).trim();
  });
const BASE = ENV.SIYUAN_URL.replace(/\/$/, "");
const TOKEN = ENV.SIYUAN_TOKEN;
const call = async (p, b) =>
  (
    await fetch(BASE + p, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Token " + TOKEN },
      body: JSON.stringify(b || {}),
    })
  ).json();

class Plugin {
  constructor(o) {
    Object.assign(this, o || {});
  }
  async loadData() {
    return null;
  }
  async saveData() {}
  addTopBar() {}
  addCommand() {}
}
const messages = [];
Module._load = function (r) {
  if (r === "siyuan")
    return {
      Plugin,
      Dialog: class {
        constructor() {
          this.element = { querySelector: () => null, querySelectorAll: () => [] };
        }
        destroy() {}
      },
      Setting: class {
        constructor() {
          this.items = [];
        }
        addItem(i) {
          this.items.push(i);
        }
      },
      showMessage(m, t, ty) {
        messages.push([m, ty || ""]);
        console.log("   [消息] " + m);
      },
      config: { api: { token: TOKEN } },
      fetchSyncPost: async (p, d) => call(p, d),
    };
  return origLoad.apply(this, arguments);
};
const mkEl = () => ({ style: {}, appendChild() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], innerHTML: "" });
global.location = { origin: BASE };
global.document = { getElementById: () => null, createElement: mkEl, body: { appendChild() {} }, querySelector: () => null };
global.window = { confirm: () => true, prompt: () => "" };

const CiteDB = require(require("path").join(__dirname, "..", "index.js"));

let pass = 0;
let fail = 0;
function ok(cond, label, extra) {
  if (cond) {
    pass++;
    console.log("  ok   " + label);
  } else {
    fail++;
    console.log("  FAIL " + label + (extra !== undefined ? " → " + JSON.stringify(extra) : ""));
  }
}
const sleep = (ms) => new Promise((s) => setTimeout(s, ms));

(async () => {
  const p = new CiteDB({ name: "siyuan-plugin-citedb" });
  await p.onload();

  /* 找（或建）测试笔记本 */
  let nbs = (await call("/api/notebook/lsNotebooks", {})).data.notebooks.filter((n) => !n.closed);
  let nb = nbs.find((n) => n.name === "引注-测试");
  if (!nb) {
    nb = (await call("/api/notebook/createNotebook", { name: "引注-测试" })).data.notebook;
    await sleep(4000);
  }
  console.log("笔记本:", nb.name, nb.id);

  const created = [];
  const avP = await p.createMinimal("paper", nb.id);
  created.push(avP);
  const avL = await p.createMinimal("law", nb.id);
  created.push(avL);
  console.log("文献库", avP, "脚注库", avL);

  /* 1. 新建的库必须真的读得到列（3.8.12 的回归点） */
  const keysP = await p.avKeys(avP);
  const keysL = await p.avKeys(avL);
  ok(keysP.length === 10, "文献库 10 列可读", keysP.length);
  ok(keysL.length >= 2, "脚注库列可读", keysL.length);

  /* 2. 插示例数据 */
  await p.insertSampleData();
  await sleep(500);

  const readJson = async (avID) => await call("/api/file/getFile", { path: `/data/storage/av/${avID}.json` });
  const colOf = (file, keyID) => (file.keyValues || []).find((k) => k.key.id === keyID);
  const cellOf = (v) => (v.block && v.block.content) || (v.text && v.text.content) || (v.number && String(v.number.content)) || ((v.mSelect || [])[0] || {}).content || "";

  const jsonP = await readJson(avP);
  const jsonL = await readJson(avL);
  const srcP = p.config.sources.find((s) => s.avID === avP);
  const srcL = p.config.sources.find((s) => s.avID === avL);
  const pkP = colOf(jsonP, srcP.map.title);
  const pkL = colOf(jsonL, srcL.map.title);
  ok((pkP.values || []).length === 3, "文献库 3 行", (pkP.values || []).length);
  ok((pkL.values || []).length === 2, "脚注库 2 行", (pkL.values || []).length);
  const titles = (pkP.values || []).map(cellOf);
  ok(titles.indexOf("民法思维：请求权基础理论体系") >= 0, "第一条题名写入", titles);
  ok(titles.indexOf("股权转让所得个人所得税政策适用与争议") >= 0, "第二条题名写入", titles);
  const authorCol = colOf(jsonP, srcP.map.author);
  ok((authorCol.values || []).map(cellOf).indexOf("王泽鉴") >= 0, "作者列写入", (authorCol.values || []).map(cellOf));
  const yearCol = colOf(jsonP, srcP.map.year);
  ok((yearCol.values || []).map(cellOf).indexOf("2022") >= 0, "年份按 number 写入", (yearCol.values || []).map(cellOf));
  const typeCol = colOf(jsonP, srcP.map.type);
  ok((typeCol.values || []).map(cellOf).indexOf("图书") >= 0, "文献类型按 select 写入", (typeCol.values || []).map(cellOf));
  const wenhaoCol = colOf(jsonL, srcL.map.wenhao);
  ok((wenhaoCol.values || []).map(cellOf).indexOf("主席令第63号") >= 0, "法规文号写入", (wenhaoCol.values || []).map(cellOf));
  const effectCol = (jsonL.keyValues || []).find((k) => k.key.name === "效力");
  ok(effectCol && (effectCol.values || []).map(cellOf).indexOf("现行有效") >= 0, "效力按 select 写入", effectCol && (effectCol.values || []).map(cellOf));

  /* 3. 自检：正常 → 不报错 */
  const hOK = await p.sourceHealth(p.config.sources.indexOf(srcP));
  ok(hOK.ok && hOK.stale.length === 0 && hOK.rows === 3, "自检：正常库 rows=3 无失效", hOK);

  /* 4. 自检：把作者映射指向不存在的列 → 报失效并能修回来 */
  const goodAuthor = srcP.map.author;
  srcP.map.author = "20200101000000-nothere";
  const hBad = await p.sourceHealth(p.config.sources.indexOf(srcP));
  ok(hBad.stale.indexOf("author") >= 0, "自检：认出 author 映射失效", hBad.stale);
  ok(hBad.fixable.indexOf("author") >= 0, "自检：给出可补回字段", hBad.fixable);
  const rep = await p.repairSourceMap(p.config.sources.indexOf(srcP));
  ok(!!rep && rep.missing.length === 0, "修复后映射完整", rep);
  ok(srcP.map.author === goodAuthor, "修复后 author 指回原列", srcP.map.author);

  /* 5. 清理：删掉这次建的库块 */
  for (const avID of created) {
    const rows = (await call("/api/query/sql", { stmt: `SELECT id FROM blocks WHERE type = 'av' AND markdown LIKE '%${avID}%'` })).data;
    for (const r of rows || []) await call("/api/block/deleteBlock", { id: r.id });
    console.log("已删除库块:", avID, (rows || []).length + " 个");
  }

  console.log("\n结果: " + pass + " 通过, " + fail + " 失败");
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error("FAIL", e);
  process.exit(1);
});
