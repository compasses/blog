# compasses 的博客

记录技术、工作与生活。网站使用 Astro 生成静态页面，发布到 GitHub Pages。

**发布地址：** https://compasses.github.io/blog/ （开启 Pages 并完成首次部署后生效）

网站包含首页、按年份排列的文章归档、标签页、关于页面、RSS 和站点地图。

## 本地运行

需要 Node.js 22.23.4 或符合 site/package.json 要求的更新版本，当前项目使用 npm。

~~~bash
cd site
npm ci
npm run dev -- --background
~~~

打开终端显示的地址，通常为 http://localhost:4321/blog/ 。

管理后台开发服务：

~~~bash
npm run astro -- dev status
npm run astro -- dev logs
npm run astro -- dev stop
~~~

检查并构建正式版本：

~~~bash
npm run build
npm run preview
~~~

构建会先运行 Astro 类型检查，然后将静态文件输出到 site/dist/。
预览地址通常为 http://localhost:4321/blog/ ，端口以终端输出为准。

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

当前发布使用 GitHub 提供的网址。浏览量、评论和邮件订阅可在需要时接入外部服务。
