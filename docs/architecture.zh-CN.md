# Kiko Thomas 网站结构与维护手册

[返回 README](../README.md) · [前台](https://kiko-s-portfolio-website.pages.dev/) · [后台](https://kiko-s-portfolio-website.pages.dev/admin/)

## 1. 页面与列表

[入口 HTML](../dist/index.html) 提供导航、主内容区、图片放大窗口、页脚和 Manage 弹窗。[app.js](../dist/app.js) 根据网址中 # 后面的路径渲染主内容区。切换页面不会重新拉取整份数据。导航写 Works，路径用单数 work。

| 入口 | 数据与显示顺序 | 后续操作 |
| --- | --- | --- |
| / 或 #home | 用 featuredShow 在未删除的 shows 中找对应展览。未指定或无匹配时显示第一场 | 共用展览详情模板。没有展览时提示浏览作品 |
| #shows | 每场一行，左侧封面，右侧年份、分类、标题、场地和 View show。窄屏上下排列 | 整行链接到 #shows/{id} |
| #shows/{id} | 艺术家简介 → 分类、年份、标题、场地、日期 → 首图 → 展览文字 → 其余现场图 → 可展开的名单、署名和出版物 | All shows 返回列表。无匹配时显示无展览提示 |
| #work | 双列作品卡片，首图下显示标题和年份，窄屏仍为双列，标题和年份分行 | 点击进入 #work/{id} |
| #work/{id} | 图片组与标题、年份、材料、尺寸、作品说明并列 | Previous / Next 按可见列表循环，Index 返回列表。无匹配时显示 Work not found |
| #about | 艺术家简介与学历写在 app.js | 修改后提交代码部署 |
| /admin/ | 可单独打开，也由页脚下方 Manage 在同源弹窗加载 | 登录后管理两类列表、搜索、回收站、预览和发布 |

**排序以数组位置为准。** 新条目插入最前面。年份、日期、分类都不会触发自动排序。搜索仅按标题匹配，不区分大小写。作品和展览相互独立，展览没有关联作品 ID 的字段。

**换展举例** 新增展览并上传图片，选中首页展示，再把旧展览的分类改为 Previous show。预览两场展览并发布。旧展览的详情地址不变。取消首页勾选仍会显示列表第一场。移入回收站会清空对应的首页选择，恢复后需重新指定。

## 2. 内容模型

[公开快照](../dist/content.json) 与 D1 中的草稿共用顶层结构。下例仅说明关联，图片路径为示意。

```json
{
  "works": [{"id":"work-a","title":"Example work","year":"2026","images":["assets/example.webp"]}],
  "shows": [{"id":"show-a","title":"Example show","year":"2026","images":["assets/view.webp"]}],
  "featuredShow":"show-a"
}
```

| 字段 | 规则 |
| --- | --- |
| works、shows | 各最多 500 条，含回收站。每类内部 ID 唯一 |
| id | 新建时生成 UUID。已有短 ID 保留。只允许小写字母、数字、连字符，最多 100 字符。改标题不改链接 |
| title、year、alt、description | 标题不能为空。年份按文字保存。图片共用 alt，空时回退标题。说明为纯文本，空行分段 |
| images | 有序路径数组，最多 40 张。草稿可无图，发布时每条可见记录至少一张。首图同时用作封面 |
| captions、fileNames | 与 images 按位置对应，排序和移除时同步变化。图注最多 2,000 字符，留空显示标题。上传原文件名仅存草稿，旧图从路径读取文件名。 |
| medium、dimensions | 作品材料与尺寸 |
| category、dates、venue | 展览分类、日期、场地及地址，均为手填文字 |
| artists、curator、photography、publication | 艺术家、策展、摄影与出版物。出版物支持 HTTPS 链接或上传 PDF |
| deleted | 软删除。发布过滤掉已删除条目，草稿仍可恢复 |
| featuredShow | 单个未删除展览的 ID，或空字符串。不会改变列表顺序 |

服务端会补齐未填写的文字字段。说明上限 30,000 字符，出版物路径上限 1,000 字符，其余普通文本多为 2,000 字符。草稿规范化后最多 800,000 字节，图片单独存储。新增字段时同步修改 [编辑表单](../dist/admin/admin.js)、[服务端校验](../functions/api/%5B%5Bpath%5D%5D.js)、[前台渲染](../dist/app.js) 和测试，否则保存时可能丢失字段。旧文件 dist/data.js 未被当前入口加载。

## 3. 读写顺序

```mermaid
sequenceDiagram
    participant E as 管理窗口
    participant P as Pages API
    participant D as Cloudflare D1
    participant V as 访客
    participant A as GitHub Actions
    participant G as GitHub main
    E->>P: 登录并读取草稿
    P->>D: 校验会话，读取 draft 和 revision
    P-->>E: 返回内容和版本号
    E->>P: 上传图片或 PDF
    P->>D: 写入媒体信息和分块
    P-->>E: 返回媒体路径
    E->>P: 保存全部草稿及版本号
    P->>D: 版本匹配时写 draft 并递增版本
    E->>P: 发布刚保存的版本
    P->>D: 加锁、校验、排除回收站、更新 published
    V->>P: 读取公开内容和媒体
    P-->>V: 返回当前公开版本
    A->>P: 定时读取公开内容和缺少的媒体
    A->>G: 有差异时一次提交快照和新增文件
    G-->>P: Cloudflare 自动部署 main
```

- **首次初始化** 后台登录后若草稿为空，浏览器读取 /content.json，以 initial=true 和 revision=0 创建首行，写入草稿及过滤后的公开版本。后续部署不会重新导入。
- **预览** 后台在 iframe 打开带 ?preview=1 的前台。前台就绪后通过同源消息接收内存中的内容，包含尚未保存的修改。单独转发预览网址不会带上草稿。
- **保存与发布** 编辑时先改浏览器内存。Save draft 保存整份数据。Publish changes 先保存再发布，两次成功操作各增加一次版本号。发布失败时已保存草稿仍在。弹窗通知父页面重新读取内容，其他已打开页面需刷新。
- **访客读取** /api/content 返回非成功状态时改读 /content.json。网络异常或解析失败会提示刷新。静态快照可能落后于 D1。直接修改 Git 快照不能覆盖已初始化的数据库。

## 4. 接口与存储

[路由配置](../dist/_routes.json) 仅将 /api/* 交给 Pages Functions。下表路径均省略 /api。写请求要求同源 Origin。

| 请求 | 输入与结果 |
| --- | --- |
| POST /login | password → 校验后设置 8 小时 HttpOnly、Secure、SameSite=Strict 会话。每 IP 每 15 分钟最多 10 次尝试，成功清除计数 |
| GET /session、POST /logout | 验证会话或撤销当前会话并清除 Cookie |
| GET /draft | 登录后返回 content、revision，已有记录时还返回 publishedAt |
| PUT /draft | content、revision 和首次可选 initial → 新 revision。版本不一致返回 409 |
| POST /upload | 原始二进制 → url、type。JPEG、PNG、WebP、PDF 每个最多 20 MB |
| POST /publish | revision → 新 revision。校验首页、图片及媒体记录后更新公开内容 |
| GET /content | 匿名读取已发布内容。空数据库返回 404 |
| GET /media/{文件名} | 匿名仅可读取当前公开内容引用的媒体，登录后可读草稿媒体。优先读取已部署资源，找不到对应类型时拼接 D1 分块 |

D1 绑定名为 DB。content 表只有 id=1 一行，保存 draft、published、revision、published_at。sessions 保存会话令牌摘要和过期时间，attempts 保存登录计数。publish_lock 用一行锁协调发布，正常结束释放，过期时间为 10 分钟。media 保存文件元信息，media_chunks 按 part 存储每块最多 768 KiB 原始数据的 Base64。旧字段 github_sha 不再用于判断同步状态。

**文件生命周期** 上传即写 D1，随后才把 /api/media/ 路径加入编辑器。未保存或移除条目不会自动清理文件。公开备份会把路径改写为 assets/ 并将新文件写到 dist/assets/。撤展不会删除 Git 历史或已部署的静态文件，回收站不能用于撤回已公开的敏感信息。

## 5. 自动备份与排查

[工作流](../.github/workflows/portfolio.yml) 在每小时 UTC 第 07、22、37、52 分钟计划执行，也可在 [Actions](https://github.com/kikothomas27/Kiko-s-portfolio-website/actions/workflows/portfolio.yml) 选择 Run workflow → main。执行可能延迟，长期无活动后需检查是否仍启用。

[同步脚本](../scripts/sync.mjs) 只读取固定 Pages 域名公开接口，比较仓库快照与已有资源。无变化时跳过提交。发生变化时，[写入模块](../lib/github.js) 用本次任务的仓库令牌创建文件、目录树和提交，再以非强制方式更新 main。令牌由 Actions 提供，Cloudflare 不保存个人 GitHub 凭证。多个发布之间可能只备份最后一次，未备份的版本依赖 D1。

| 现象 | 处理顺序 |
| --- | --- |
| 登录失败 | 核对生产 DB 绑定、ADMIN_PASSWORD_HASH 和最近部署。更改密钥后重新部署。429 时等待限流窗口结束 |
| 保存冲突 | 先复制未保存文字，再刷新读取最新草稿，核对差异后重新保存。避免多个窗口同时修改 |
| 网站已变，GitHub 未变 | 查看运行记录和最近一次成功提交。检查固定 Pages 地址是否返回 JSON、文件类型是否匹配、工作流写入权限及分支保护。失败后重跑 |
| GitHub 已变，网站仍旧 | 区分代码部署和 D1 内容。查看 Pages 部署，再比较 /api/content 与 /content.json |
| 需要恢复 | 优先从回收站恢复并发布。仅回退代码不会回退 D1。整库恢复前先导出当前数据库，在隔离环境核对快照、媒体与草稿，再决定恢复范围 |

## 6. 正式域名交接

GitHub 自动部署成功只代表 Pages 站点可用。正式域名还需要 DNS 和 Pages 自定义域名两边配置。

1. 保存注册商当前完整 DNS 记录，尤其是 Custom records、邮件 MX、TXT、验证记录及 DNSSEC 状态。核对 Cloudflare 分配的两条名称服务器，以控制台当前值为准。
2. 若根域和 www 都用 Pages，先在 Cloudflare 核齐原有记录，再由注册商账户持有人更新名称服务器。确认区域 Active 后，在 Pages → Custom domains 逐一绑定根域和 www，处理冲突的旧网站记录。保留邮件等无关记录。
3. 若只切 www，可保留现有 DNS 服务。先在 Pages 添加 www，再在当前 DNS 服务商将 www 的 CNAME 改为 kiko-s-portfolio-website.pages.dev。根域另行处理。
4. 验收两个网址的 HTTPS、首页、作品详情、展览、媒体及后台登录。确认邮件记录和自动备份正常后再停旧服务。若设置统一域名跳转，保留同步脚本所用 Pages 接口直达，或先更新脚本并验证。
5. 遇到故障按切换前的记录恢复网站指向。检查 [Cloudflare 官方说明](https://developers.cloudflare.com/pages/configuration/custom-domains/)。
