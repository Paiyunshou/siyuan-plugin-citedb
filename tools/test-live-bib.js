/* 联调测试：真实思源里验「刷新参考文献后文末条目与正文编号一致 + 双链 + 幂等 + 切样式后仍一致」
 * 用法：node tools/test-live-bib.js
 * 会在「引注-测试」笔记本里建 4 篇临时文档，跑完删掉。
 */
const fs = require("fs");
const path = require("path");
const Module = require("module");
const origLoad = Module._load;
const ENV = {};
fs.readFileSync("/opt/data/.env", "utf8").split("\n").forEach((l) => {
  const i = l.indexOf("=");
  if (i > 0 && !l.startsWith("#")) ENV[l.slice(0, i).trim()] = l.slice(i + 1).trim();
});
const BASE = ENV.SIYUAN_URL.replace(/\/$/, "");
const TOKEN = ENV.SIYUAN_TOKEN;
const call = async (p, b) =>
  (await fetch(BASE + p, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Token " + TOKEN },
    body: JSON.stringify(b || {}),
  })).json();

class Plugin {
  constructor(o) { Object.assign(this, o || {}); }
  async loadData() { return null; }
  async saveData() {}
  addTopBar() {}
  addCommand() {}
}
Module._load = function (r) {
  if (r === "siyuan")
    return {
      Plugin,
      Dialog: class {},
      Setting: class { constructor() { this.items = []; } addItem(i) { this.items.push(i); } },
      showMessage(m) { console.log("   [消息] " + m); },
      fetchSyncPost: async (p, d) => call(p, d),
    };
  return origLoad.apply(this, arguments);
};
global.document = { getElementById: () => null, createElement: () => ({ style: {}, appendChild() {}, addEventListener() {} }), body: { appendChild() {} }, querySelector: () => null };

const CiteDB = require(require("path").join(__dirname, "..", "index.js"));

let fail = 0;
const ok = (c, m, extra) => {
  if (c) console.log("  ok   " + m);
  else { fail++; console.log("  FAIL " + m + (extra !== undefined ? " → " + extra : "")); }
};

const NB = "20261126114204-553g033"; // 引注-测试
const mkDoc = async (p, md) => {
  for (let i = 0; i < 10; i++) {
    const r = await call("/api/filetree/createDocWithMd", { notebook: NB, path: "/" + p, markdown: md });
    if (typeof r.data === "string") return r.data;
    await new Promise((s) => setTimeout(s, 1500));
  }
  throw new Error("建文档失败：" + p);
};
const kd = async (id) => ((await call("/api/block/getBlockKramdown", { id })).data.kramdown || "");

(async () => {
  const p = new CiteDB({ name: "siyuan-plugin-citedb" });
  await p.onload();

  const docA = await mkDoc("验收-甲贾宁", "# 贾宁财务讲义\n");
  const docB = await mkDoc("验收-乙张三", "# 增值税留抵退税\n");
  const docT = await mkDoc("验收-正文", "# 正文\n\n第一处引文[1]，第二处引文[2]，第三处引文[3]。\n");
  const docX = await mkDoc("验收-丙王五", "# 王五实证\n");
  console.log("文档:", docA, docB, docX, docT);

  const refs = [
    { n: 1, docId: docA, linked: true, article: "45", src: "", author: "贾宁", year: "2020", text: "贾宁. 贾宁财务讲义[M]. 北京: 中信出版集团, 2020: 45." },
    { n: 2, docId: docB, linked: true, article: "", src: "", author: "张三, 李四", year: "2023", text: "张三, 李四. 增值税留抵退税的风险识别[J]. 税务研究, 2023(9): 5-8." },
    { n: 3, docId: docX, linked: true, article: "", src: "", author: "王五", year: "2022", text: "王五. 留抵退税实证[M]. 北京: 某社, 2022." },
  ];
  await call("/api/attr/setBlockAttrs", { id: docT, attrs: { "custom-citedb-refs": JSON.stringify(refs) } });

  p.config.format.markStyle = "sup";
  await p.renumber(docT);
  await p.refreshBib({ block: { rootID: docT } }, true);

  let text = await kd(docT);
  const body = text.split("\n").filter((l) => l.indexOf("第一处") >= 0)[0] || "";
  console.log("   正文 →", body);
  const bib = text.split("参考文献").slice(1).join("参考文献");
  console.log("   文末 →", bib.replace(/\n+/g, " | ").slice(0, 300));

  /* 1. 正文编号与文末编号一一对应 */
  ok(/<sup>\(\([^)]*"\[1\]"\)\)<\/sup>/.test(body), "正文 [1] 是块引上标", body);
  ok(/<sup>\(\([^)]*"\[2\]"\)\)<\/sup>/.test(body), "正文 [2] 是块引上标", body);
  ok(bib.indexOf("[1]") >= 0 && bib.indexOf("[2]") >= 0 && bib.indexOf("[3]") >= 0, "文末有 [1][2][3]");
  const i1 = bib.indexOf("[1]"), i2 = bib.indexOf("[2]"), i3 = bib.indexOf("[3]");
  ok(i1 < i2 && i2 < i3, "文末编号顺序递增", [i1, i2, i3].join(","));
  ok(bib.indexOf("贾宁") > i1 && bib.indexOf("贾宁") < i2, "文末 [1] 对应贾宁", bib.slice(i1, i2));
  ok(bib.indexOf("张三") > i2 && bib.indexOf("张三") < i3, "文末 [2] 对应张三", bib.slice(i2, i3));

  /* 2. 双链：文末条目指向被引文档 */
  ok(bib.indexOf("siyuan://blocks/" + docA) >= 0, "文末 [1] 双链指向甲");
  ok(bib.indexOf("siyuan://blocks/" + docB) >= 0, "文末 [2] 双链指向乙");
  ok(bib.indexOf("siyuan://blocks/" + docX) >= 0, "文末 [3] 双链指向丙");

  /* 3. 反链：refs 表里正文确实引了被引文档 */
  await new Promise((s) => setTimeout(s, 8000)); // 等索引
  const q = await call("/api/query/sql", { stmt: `SELECT block_id, root_id FROM refs WHERE def_block_id='${docA}'` });
  const hit = (q.data || []).some((r) => r.root_id === docT);
  ok(hit, "反链表里正文引了甲", JSON.stringify(q.data));

  /* 4. 幂等：再刷一次不产生重复条目 */
  const bibBlockCnt = () => (text.match(/^\s*[-*] /gm) || []).length;
  const before = bibBlockCnt();
  await p.refreshBib({ block: { rootID: docT } }, true);
  text = await kd(docT);
  const after = bibBlockCnt();
  ok(before === after, "连刷两次条目数不变（不重复追加）", before + " → " + after);
  ok((text.match(/参考文献/g) || []).length === 1, "「参考文献」标题只有一处");

  /* 5. 切行使样式后文末仍与正文编号一致 */
  p.config.format.markStyle = "inline";
  await p.renumber(docT);
  text = await kd(docT);
  const body2 = text.split("\n").filter((l) => l.indexOf("第一处") >= 0)[0] || "";
  console.log("   行内 →", body2);
  ok(body2.indexOf("<sup>") < 0 && /\[1\]/.test(body2) && /\[2\]/.test(body2), "行内后编号仍在", body2);

  for (const d of [docA, docB, docX, docT]) await call("/api/filetree/removeDocByID", { id: d });
  console.log("\n结果: " + (fail ? fail + " 项失败" : "全部通过"));
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
