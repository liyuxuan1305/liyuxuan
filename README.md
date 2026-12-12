# Ninaiseri 个人主页

为 **ninaiseri.asia** 制作的静态个人网站，使用 **GitHub 保存源码、Vercel 托管、阿里云 DNS 管理域名解析**。无需购买 VPS。字体、插画、样式和脚本随网站提供，无第三方运行依赖。示例作品均有标注，不代表真实履历。

正式网站：https://ninaiseri.asia/ 。GitHub 与 Vercel 已连接，生产分支为 `ninaiseri-site`，自动部署已验证成功。阿里云 DNS 已保存，主域名 HTTPS 和作品交互已验证；www 的 HTTPS 也已验证正常。备用地址：https://ninaiseri-site.vercel.app/ 。没有向 GPT Sites 发布本项目。

## 本地预览与构建

安装 Node.js 18 或更高版本后，在项目根目录运行：

```sh
npm run dev
```

用 Edge 打开 http://127.0.0.1:4173 。在运行预览服务的终端按 Ctrl+C 可以停止。也可以直接打开 `public/index.html`。

```sh
npm run build
```

构建会先验证脚本语法、内容结构、静态资源和页内链接，再将 `public/` 复制到 `dist/`。此检查不替代浏览器或大陆网络实测。

## 在 GitHub 修改内容

打开 `public/content.js`，点击编辑，修改后提交：

| 字段 | 内容 |
| --- | --- |
| `name`、`intro` | 显示称呼、首页简介；换行用 `\n` |
| `about`、`interests` | 关于我的段落、兴趣标签 |
| `email`、`contact` | 真实邮箱、联系文案；邮箱留空时显示复制地址按钮 |
| `projects` | 作品标题、简介、详情、类别 |
| `projects[].image` | 可选封面，如 `assets/my-work.jpg`；把图片放到 `public/assets/` |
| `projects[].url` | 真实作品地址；留空时不显示访问按钮 |
| `projects[].sample` | 示例设为 `true`，替换成真实作品后设为 `false` |
| `icp`、`police` | 取得真实备案信息后再填写；没有时留空 |

类别使用 `design`（设计）、`life`（生活）或 `experiment`（小实验）。新增作品可复制一个已有对象。文案以文本呈现，不支持插入 HTML。改变站名时，同时修改 `public/index.html` 的标题、description 和页面后备文字。

## GitHub 与 Vercel 自动部署

1. 本项目使用 `liyuxuan1305/liyuxuan` 仓库的独立 `ninaiseri-site` 分支，源码包括 `public/`、`scripts/`、`package.json`、`vercel.json`、`.gitignore`、`.vercelignore` 和本文档。不要上传 `sites/`、`outputs/`、`.vercel/` 或任何账号凭据。
2. 登录 Vercel，选择 **Add New → Project → Import Git Repository**，导入 `https://github.com/liyuxuan1305/liyuxuan/tree/ninaiseri-site`。GitHub 授权范围选择这个仓库即可。
3. 使用以下配置；根目录的 `vercel.json` 已声明构建命令和输出目录。

| Vercel 选项 | 值 |
| --- | --- |
| Framework Preset | Other |
| Root Directory | 仓库根目录 `./` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Production Branch | `ninaiseri-site` |
| Environment Variables | 无需设置 |

4. 等待部署状态为 **Ready**，确认页面、脚本和图片加载正常。
5. Vercel 与 GitHub 集成连接成功后，提交到生产分支会触发新部署；构建成功后更新正式域名。部署失败时在 Vercel 的 Deployments 中查看日志。

GitHub 自动部署由 Vercel 集成提供，不需要另行创建 GitHub Actions 发布任务。使用何种账户计划，应以账号实际资格和 Vercel 当前条款为准；不要自行开通付费方案。

## 绑定 ninaiseri.asia

1. 在 Vercel 项目的 **Settings → Domains** 添加 `ninaiseri.asia` 和所需的 `www.ninaiseri.asia`，选择一个主域名，另一域名设置重定向。
2. 以该项目 Domains 页显示的记录类型和目标值为准。通常根域名 `@` 使用 **A**，`www` 使用 **CNAME**；不要把根域名简单当成普通子域名配置 CNAME。
3. 在阿里云 DNS 修改对应网站记录。原来指向旧托管平台的两条 `@` A 记录需在切换时按 Vercel 要求替换；不要把旧 A 与新 A 同时留作轮询。不要随意修改邮件 MX、验证 TXT 或其他无关记录。
4. 未在本项目中预置 `cname-china.vercel-dns.com`。历史教程中的地址不等于当前项目的推荐地址，应优先使用 Vercel 给出的项目专属值。
5. 等待 Vercel 显示域名配置和 HTTPS 证书正常。DNS 缓存可能导致生效有延迟。
6. 分别检查根域名、`www`、HTTPS、作品筛选与详情，并在大陆手机流量和不同运营商网络下实测。

**大陆访问限制：**Vercel 官方明确表示其在中国大陆没有区域或边缘节点，不保证大陆可用性或性能。自定义域名与本站资源本地化可减少部分访问问题，但不能保证所有地区和运营商都能访问。部署完成不等于已经满足大陆访问验收。

官方参考：

- [Vercel：项目配置](https://vercel.com/docs/project-configuration/vercel-json)
- [Vercel：GitHub 自动部署](https://vercel.com/docs/git/vercel-for-github)
- [Vercel：自定义域名设置](https://vercel.com/docs/domains/set-up-custom-domain)
- [Vercel：中国大陆访问说明](https://vercel.com/docs/regions#access-from-mainland-china)

## 本项目当前 DNS 目标

Vercel 项目于 2026-12-12 显示：根域名 @ 的 A 记录为 216.198.79.1；www 的 CNAME 为 63a7a7d132b45d3b.vercel-dns-017.com。根域名直接连接 Production。原 172.66.3.26 已改为新 A 值，原 162.159.143.30 已暂停，无关 TXT 保持原状。解析已保存并通过 Vercel 验证；根域名和 www 的 HTTPS 均返回 200；DNS 缓存完全更新前，控制台状态可能短暂波动。
