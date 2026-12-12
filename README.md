# SRD 5.2.1 文档站（中文译本与英文原文）

《系统参考文档 5.2.1》（System Reference Document 5.2.1）全文的简体中文与繁体中文译本，做成可离线使用的文档站，并附英文原文的网页排版。译文保留原书的样式身份：各角色的字体、配色、标题层级、数据卡与条目版式；舍弃纸本布局，按网页文档组织。

在线浏览：<https://bryant4n.github.io/srd-5e/>

本译本为非官方社区译本，与 Wizards of the Coast 无关联。

Unofficial Simplified and Traditional Chinese translations of the System Reference Document 5.2.1, published as offline-capable documentation sites, together with a re-typeset rendering of the English original.

## 使用

在线：打开上面的地址，选择语言。

离线：下载本仓库（**Code** → **Download ZIP**），解压后打开 `zh-Hans/index.html`、`zh-Hant/index.html` 或 `en/index.html`。不需要服务器，从本地文件直接打开即可，全部功能可用。

禁用 JavaScript 时仍能阅读：每一页都有一份完整的静态版本，只是没有单页换页与筛选交互。

## 内容与功能

内容覆盖原书全部章次：进行游戏、创建角色、职业、角色起源、专长、装备、施法、魔法物品、怪物、动物、法术、Gameplay 工具箱、术语汇编与法律信息，共 336 个数据卡与全部法术、物品条目。

- 侧栏导航取自原书书签，任何次级条目都能从导航到达。
- 每个页面有本页目录，章末有上一页与下一页，交叉引用做成链接。
- 法术、魔法物品、怪物、动物、专长、装备、术语汇编有一览页，可按等级、类别、稀有度、来源筛选与排序。
- 站内换页不重新加载页面。桌面实测每次换页不超过 100 毫秒。
- 搜索覆盖章节、页面与条目名，约 2,300 条。全文检索尚未提供，见「已知限制」。
- 桌面与移动端自适应，360 px 宽度无横向滚动；支持打印。

## 繁体本与英文站

繁体本以简体中文审定本为底，经字形转换、语境修正与按台湾社区译例整理的用词对照表处理，界面用词依台湾习惯，引号作「」。

英文站是 SRD 5.2.1 原文的排版渲染：文字与原文一致，未作改动，只把纸本布局重排为网页（阅读顺序、浮动表格、目录与索引重新组织）。它与两个译本出自同一文档模型，适合对照阅读。

## 目录结构

```text
index.html        三语入口页
zh-Hans/          简体中文站
zh-Hant/          繁体中文站
en/               英文原文站
LICENSE.txt       CC-BY-4.0 许可协议全文
```

## 浏览器支持

当前版本的 Chrome、Edge、Firefox、Safari，桌面与移动端。功能测试覆盖 Chromium、Firefox、WebKit 三种引擎。

## 许可与署名

- 中文译文按 CC-BY-4.0 发布，全文见 LICENSE.txt。再分发或引用时请保留站内法律信息页中的署名声明与修改说明。
- 原文 System Reference Document 5.2.1 © Wizards of the Coast, LLC，按 CC-BY-4.0 授权，可在 <https://www.dndbeyond.com/srd> 获取。
- 站内嵌入的开源字体均为 OFL-1.1 许可，许可证随站附带，法律信息页逐一列出。
- Dungeons & Dragons 为 Wizards of the Coast, LLC 的商标。

## 已知限制

- 搜索只查标题，不查正文。全文检索列入计划，尚未完成。
- 手机等低性能设备上，首次打开某个页面可能超过 100 毫秒，之后不卡。
- SRD 5.2.1 是公开授权部分的规则，不包含 2024 版核心规则书全文。

## 反馈

译文或用页问题请提 [Issue](https://github.com/bryanT4N/srd-5e/issues)，附所在页面地址与截图。
