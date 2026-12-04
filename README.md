# 野外采样本

野外采样员离线记录采样点位和样品编号，封袋后拍照留证，回网后核对本机留存记录并同步提交。

界面使用 Vue 3 + Vite + TypeScript。业务数据由
`frontend/src/data/` 下的本地数据层提供：首次打开用示例数据播种，之后的登记、筛选与状态流转
结果都持久化在浏览器 `localStorage` 里，刷新或重开浏览器都还在。dev server 已关掉自动打开页面，
启动后按终端打印的地址手工打开。

## 目录结构

```text
.
├── frontend/                 Vue 3 + Vite + TypeScript 前端（唯一运行单元）
│   ├── src/views/WorkbenchView.vue|tsx  全部模块共享工作台
│   ├── src/domain/           每个模块独立数据计算与状态逻辑
│   ├── src/api/local-service.ts   本地数据服务：列表、筛选、动作流转、导出
│   ├── src/data/             模块元数据 / 示例数据 / localStorage 持久化
│   └── vite.config.ts        dev server 配置（open: false，无 /api 代理）
├── .gitignore
└── docker-compose.yml
```

## 启动

```bash
cd frontend
npm ci
npm run dev
```

前端默认监听 `http://127.0.0.1:5173/`，dev server 不会自动打开浏览器，需要自己访问。

生产构建：

```bash
cd frontend
npm run build
```

## 业务模块

| 模块 | 目录 | 业务对象 | 主要字段 |
| --- | --- | --- | --- |
| 采样点位 | `location` | 采样点位 | 点位编号、经纬度值、海拔高度 |
| 样品登记 | `specimen` | 样品 | 样品编号、样品类型、采集深度 |
| 封袋记录 | `bag` | 封袋 | 封袋编号、含样品数、封袋时间 |
| 现场拍照 | `photo` | 照片 | 照片编号、拍摄时间、拍摄对象 |
| 路线记录 | `route` | 路线 | 路线编号、起点坐标、终点坐标 |
| 环境条件 | `env_cond` | 环境条件 | 记录时间、温度读数、湿度读数 |
| 地层描述 | `stratum` | 地层 | 描述编号、地层深度、岩性类型 |
| 工具管理 | `tool` | 工具 | 工具名称、规格型号、领用状态 |
| 污染防控 | `contamination` | 污染防控 | 防控编号、风险类型、防控措施 |
| 流转链条 | `chain` | 流转 | 流转编号、样品编号、交接人员 |
| 标签打印 | `label` | 标签 | 标签编号、标签格式、打印数量 |
| 保存条件 | `preserve` | 保存条件 | 条件编号、温度范围、湿度范围 |
| 出发清单 | `checklist` | 出发清单 | 清单编号、任务区域、装备项目 |
| 回网同步 | `sync` | 回网同步 | 同步批次、同步时间、同步条数 |
| 平行样品 | `duplicate` | 平行样 | 平行编号、原始样品、采样比例 |
| 盲样插入 | `blind` | 盲样 | 盲样编号、插入批次、插入位置 |
| 钻孔记录 | `borehole` | 钻孔 | 钻孔编号、开孔直径、终孔深度 |
| 水样采集 | `water_sample` | 水样 | 水样编号、采样深度、浊度值NTU |
| 气体检测 | `gas` | 气体检测 | 检测位置、气体类型、浓度读数 |
| 地质素描 | `geo_desc` | 地质素描 | 素描编号、素描对象、岩石类型 |

## 约定

- 所有模块共享 `frontend/src/views/WorkbenchView.vue|tsx`，读写统一走
  `frontend/src/api/local-service.ts`。
- 字段、状态、动作与流转目标集中在 `frontend/src/data/modules.ts`；示例数据在
  `frontend/src/data/seed.ts`。
- 状态流转由 `local-service.ts` 统一落盘，模块级字段校验和动作规则在
  `frontend/src/domain/<模块>.ts`，共享页面不写业务判断。
- 想回到初始数据：清掉浏览器里 `field-sampler:entries` 这一项，或调用 `resetModule(模块)`。

## 送检顺位单（盲样插入扩展）

盲样插入模块在通用台账之外，新增了「盲样 + 平行样合并送检」的送检顺位单能力，
入口在 `/blind` 页面内嵌面板与独立路由 `/submission`（左侧导航「送检顺位单」）。

- 领域逻辑：`frontend/src/domain/submission.ts`（B30 场景播种、版本快照、
  核销占用校验、安全导出投影、批次待办汇总）。
- 持久化：`frontend/src/data/submission-store.ts`，独立 localStorage 键
  `field-sampler:submission-state:v1`，与通用记录 `field-sampler:entries` 分开。
- 服务与并发：`frontend/src/api/submission-service.ts`，写动作经同 realm 串行队列
  + 同源 Web Locks 跨标签页互斥；`frontend/src/api/submission-bridge.ts` 把
  `window.__SUBMISSION__` 挂到页面，供仓外验收脚本驱动。
- 界面：`frontend/src/components/SubmissionSheetPanel.vue`，由
  `WorkbenchView.vue` 在 `blind` 模块内嵌，并由 `frontend/src/views/SubmissionView.vue` 独立承载。

验收主线数据为批次 **B30**：每版四行顺位，第 1、3、4 位是平行样（带平行瓶序号
`PB-B30-1/3/4` 与指派实体瓶），第 2 位是盲样，对外只给不透明送检编码 `SJ-B30-02`。
种子含两版文件：`B30-V1`（旧版，第 3 位指派实体 `BTL-B30-03A`）与
`B30-V2`（第 3 瓶更正版，改派另一只实体 `BTL-B30-03B`）。

关键规则：

1. 导出的送检文件（CSV）只含 `送检批次/单据版本/版本说明/顺位/送检编码/平行瓶序号/
   分瓶指派瓶号/核销签发号/签发时间`，**不带标准值、内部盲样编号等可逆推出盲样身份的明文**；
   导出是只读投影，不生成签发号。
2. 同一批同一版同一顺位只允许占用一次：核销签发产生不可变签发记录
   （号段形如 `QF-B30-V1-S01-0001`），并发或重复提交只有一次成功，后到者收到
   `ALREADY_ISSUED` 回执。
3. 更正分瓶指派生成不可变新版本（如 `B30-V3`），旧版文件与旧签发记录原样保留；
   已签发瓶永远按实际签发版本追溯，重导只回显既有签发号，不重发、不挪用旧号。
4. 签发结果实时汇总到盲样页「盲样批次待办 · B30」与「签发追溯」表，按顺位列出
   实际版本、实体瓶号与签发号，可分别核对旧版 1 号与新版 3 号。
5. 面板上的「恢复 B30 场景」或 `window.__SUBMISSION__.reset()` 可回到初始两版、清空签发记录。

