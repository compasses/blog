# compasses 的博客

记录技术、工作与生活。网站使用 Astro 生成静态页面，发布到 GitHub Pages。

**发布地址：** https://compasses.github.io/blog/ （开启 Pages 并完成首次部署后生效）

网站包含首页、按年份排列的文章归档、标签页、关于页面、RSS 和站点地图。

## 本地运行

需要 Node.js 22.23.4 或符合 site/package.json 要求的更新版本，当前项目使用 npm。

~~~bash
./preview.sh --open
~~~

脚本会启动或复用后台开发服务，并打开浏览器。首次缺少依赖时会自动运行 npm ci。
预览地址通常为 http://127.0.0.1:4321/blog/，以脚本输出为准。
脚本可以从其他目录调用，例如 /你的仓库路径/blog/preview.sh --open。

写作时保持浏览器打开。新增、修改或删除 site/src/content/blog/ 下的 Markdown / MDX 文件，
首页、归档、标签和文章页面会自动更新，无需重新运行脚本。
如果文章元信息格式有误，浏览器会显示错误；修正并保存后可以继续预览。

管理后台预览服务：

~~~bash
./preview.sh status
./preview.sh logs
./preview.sh stop
./preview.sh restart --open
~~~

logs 会持续显示日志，按 Ctrl+C 退出日志查看。
关闭终端或浏览器后，后台服务仍会运行；使用 stop 停止它。
可用 ./preview.sh restart --port 4322 更换端口；重复 start 会复用已运行的服务。

检查并构建正式版本：

~~~bash
cd site
npm run build
npm run preview
~~~

构建会先运行 Astro 类型检查，然后将静态文件输出到 site/dist/。
此命令用于查看已构建的正式版本。写作时使用 ./preview.sh，保存后会自动更新。

## 写文章

在 site/src/content/blog/ 新建 Markdown 文件，例如 database-notes.md：

~~~markdown
---
title: "一篇新的技术笔记"
description: "用一两句话介绍这篇文章。"
pubDate: 2026-11-13
tags: ["数据库", "工程实践"]
---

这里开始写正文。

## 一个小节

可以使用普通 Markdown、图片、列表和代码块。
~~~

文件名会成为文章网址的一部分，例如：
https://compasses.github.io/blog/posts/database-notes/ 。
建议使用简短的英文文件名。文章列表按 pubDate 倒序排列，标签页自动生成。

可选字段：

- updatedDate：修改日期。
- heroImage：正文封面图片，使用相对于文章文件的图片路径，例如 ../../assets/cover.jpg。

标签可以使用中文；同一篇文章中的重复标签只计一次，标签不能包含斜线。
日期按 UTC 日历日显示，以避免本地和 CI 构建时发生日期偏移。
文章日期旁会自动显示字数和预计阅读时间。中文按字符计数，英文单词和数字按词计数；
代码块、数学公式、图片的替代文字（alt）及链接地址不计入，正文中的链接文字和行内代码会计入。
阅读时间按每分钟 300 字估算，至少显示 1 分钟。
保存文章后会自动重新计算，无需手动填写 frontmatter。
计数逻辑和阅读速度位于 site/src/plugins/remark-reading-stats.mjs。

迁入的原有文章：

- [我的2017年](site/src/content/blog/my-2017.md)，发表日期依据首次 Git 提交设为 2018-02-10。
- [写在2020年的第一天](site/src/content/blog/first-day-2020.md)，发表日期为 2020-01-01。

两篇文章保留原正文，开头的标题由文章页面统一展示。
更早的内容见 [旧博客归档](https://github.com/compasses/blogFiles/tree/master/content/post)。

## 修改网站

| 内容 | 文件 |
| --- | --- |
| 博客名称、简介、GitHub 地址 | site/src/consts.ts |
| 首页介绍 | site/src/pages/index.astro |
| 关于页面 | site/src/pages/about.astro |
| 字体、配色、正文宽度 | site/src/styles/global.css |
| 导航和页脚 | site/src/components/Header.astro、Footer.astro |
| 文章列表 | site/src/components/PostList.astro |
| 正文排版 | site/src/layouts/BlogPost.astro |
| 文章元信息定义 | site/src/content.config.ts |
| 发布地址和仓库路径 | site/astro.config.mjs |

网站部署在 /blog/ 子路径。站内链接统一通过 site/src/lib/paths.ts 中的 sitePath、postPath 和 tagPath 生成。
新增页面或公共资源时也应使用这些函数，避免链接跳到域名根目录。

公共图片可以放在 site/public/images/ 中。
Markdown 正文里引用时使用 /blog/images/图片文件名；与文章放在一起的相对图片路径也可以交给 Astro 处理。

## 发布到 GitHub Pages

仓库使用 master 分支，发布工作流位于 .github/workflows/deploy.yml。

1. 在仓库的 [Settings → Pages](https://github.com/compasses/blog/settings/pages) 中，将 Build and deployment 的 Source 设为 GitHub Actions。
2. 提交代码并推送到 master，包含 site/package-lock.json。
3. 在仓库的 Actions 中查看 Deploy blog to GitHub Pages 工作流。
4. 首次部署成功后，访问 https://compasses.github.io/blog/ 。

工作流会安装锁定版本的依赖、检查并构建 site/，再部署生成的静态文件。
后续新增文章并推送到 master 后，会自动更新网站。
也可以从 Actions 页面手动运行该工作流。

RSS 地址为 https://compasses.github.io/blog/rss.xml 。
站点地图地址为 https://compasses.github.io/blog/sitemap-index.xml 。

## 后台访问统计

已接入可配置的 GoatCounter 统计脚本。注册 https://www.goatcounter.com/ 后，
获得你的公开站点地址，例如 https://your-site.goatcounter.com。
不需要 API 密钥，也不需要在页面上公开显示访问次数。

在 GitHub 仓库 Settings → Secrets and variables → Actions → Variables 中，
创建名为 PUBLIC_GOATCOUNTER_URL 的仓库变量，值为你的 GoatCounter 站点地址。
部署工作流会将该变量传给 Astro。配置为空时，网站不加载统计脚本。
设置变量后，需要重新运行发布工作流或发布新的提交。
统计数据在你的 GoatCounter 站点后台查看。

本地可复制 site/.env.example 为 site/.env 并填写同名配置，用于检查正式构建。
开发服务以及本地的正式构建预览都不会向 GoatCounter 发送访问记录；
只有浏览器访问 astro.config.mjs 中 site 对应的正式地址且路径在 /blog/ 下时才加载统计。
404 页面也不计入统计。

当前发布使用 GitHub 提供的网址。评论和邮件订阅可在需要时接入外部服务。
