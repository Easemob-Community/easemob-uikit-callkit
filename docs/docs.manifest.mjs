// 音视频 CallKit 对外文档清单：source（callkit 仓库内路径）→ to（community-docs 站点路径）。
// 新增公开页统一在 pages 中显式声明（白名单机制），禁止直接同步工程内部研发文档。
export const pages = [
  { source: 'docs/HOME.md', to: 'callkit/index.md', sidebar: false },

  // 指南与选型
  { source: 'docs/GUIDE-OVERVIEW.md', to: 'callkit/guide/overview.md', group: '开始与选型', text: '方案总览与端选型' },
  { source: 'docs/GUIDE-ARCHITECTURE.md', to: 'callkit/guide/architecture.md', group: '开始与选型', text: '核心架构与跨端互通' },
  { source: 'docs/GUIDE-AGENT-SKILLS.md', to: 'callkit/guide/agent-skills.md', group: '开始与选型', text: 'AI 辅助接入（Skills）' },
  { source: 'docs/CHANGELOG.md', to: 'callkit/guide/changelog.md', group: '更新日志', text: '查看更新日志' },

  // Vue 3 (Web)
  { source: 'docs/VUE3-QUICKSTART.md', to: 'callkit/vue3/quickstart.md', group: 'Vue 3 (Web)', text: '快速开始' },
  { source: 'docs/VUE3-CALLING.md', to: 'callkit/vue3/calling.md', group: 'Vue 3 (Web)', text: '发起与管理通话' },
  { source: 'docs/VUE3-COMPONENTS.md', to: 'callkit/vue3/components.md', group: 'Vue 3 (Web)', text: '组件参考' },
  { source: 'docs/VUE3-API.md', to: 'callkit/vue3/api.md', group: 'Vue 3 (Web)', text: 'Composables 与事件' },

  // uni-app x (App)
  { source: 'docs/UNIAPPX-QUICKSTART.md', to: 'callkit/uniapp-x/quickstart.md', group: 'uni-app x (App)', text: '快速开始' },
  { source: 'docs/UNIAPPX-HOST-MODES.md', to: 'callkit/uniapp-x/host-modes.md', group: 'uni-app x (App)', text: '宿主接入与 IM 复用' },
  { source: 'docs/UNIAPPX-CALL-PAGE.md', to: 'callkit/uniapp-x/call-page.md', group: 'uni-app x (App)', text: '通话页与事件桥' },
  { source: 'docs/UNIAPPX-API-NATIVE.md', to: 'callkit/uniapp-x/api-native.md', group: 'uni-app x (App)', text: 'API、原生约束与排错' },

  // uni-app (App)
  { source: 'docs/UNIAPP-QUICKSTART.md', to: 'callkit/uniapp-app/quickstart.md', group: 'uni-app (App)', text: '快速开始' },
  { source: 'docs/UNIAPP-HOST-MODES.md', to: 'callkit/uniapp-app/host-modes.md', group: 'uni-app (App)', text: '宿主接入与 IM 复用' },
  { source: 'docs/UNIAPP-CALL-PAGE.md', to: 'callkit/uniapp-app/call-page.md', group: 'uni-app (App)', text: '.nvue 通话页与通信' },
  { source: 'docs/UNIAPP-TROUBLESHOOTING.md', to: 'callkit/uniapp-app/troubleshooting.md', group: 'uni-app (App)', text: '权限、自定义基座与排错' },
]

function sidebarLink(page) {
  if (page.to.endsWith('/index.md')) return `/${page.to.slice(0, -'index.md'.length)}`
  return `/${page.to.replace(/\.md$/, '')}`
}

const sidebarGroups = []
for (const page of pages) {
  if (page.sidebar !== false && page.group != null) {
    let group = sidebarGroups.find(item => item.text === page.group)
    if (group == null) {
      group = { text: page.group, items: [] }
      sidebarGroups.push(group)
    }
    group.items.push({ text: page.text, link: sidebarLink(page) })
  }
}

export default {
  product: 'callkit',
  entries: pages.map(page => ({ from: page.source, to: page.to })),
  versionFiles: {
    vue3: 'packages/callkit-v5-vue3/package.json',
    core: 'packages/callkit-core-v5/package.json',
    uniapp: 'packages/callkit-uniapp-app/uni_modules/em-callkit-app/package.json',
  },
  locale: {
    label: '音视频 CallKit',
    themeConfig: {
      nav: [
        { text: '首页', link: '/callkit/', activeMatch: '^/callkit/$' },
        { text: '更新日志', link: '/callkit/guide/changelog', activeMatch: '^/callkit/guide/changelog' },
        { text: 'GitHub', link: 'https://github.com/Easemob-Community/easemob-uikit-callkit' },
      ],
      sidebar: {
        '/callkit/': sidebarGroups,
      },
      editLink: {
        pattern: ({ relativePath }) => {
          const sourcePath = {
            'callkit/index.md': 'docs/HOME.md',
            'callkit/guide/overview.md': 'docs/GUIDE-OVERVIEW.md',
            'callkit/guide/architecture.md': 'docs/GUIDE-ARCHITECTURE.md',
            'callkit/guide/agent-skills.md': 'docs/GUIDE-AGENT-SKILLS.md',
            'callkit/guide/changelog.md': 'docs/CHANGELOG.md',
            'callkit/vue3/quickstart.md': 'docs/VUE3-QUICKSTART.md',
            'callkit/vue3/calling.md': 'docs/VUE3-CALLING.md',
            'callkit/vue3/components.md': 'docs/VUE3-COMPONENTS.md',
            'callkit/vue3/api.md': 'docs/VUE3-API.md',
            'callkit/uniapp-x/quickstart.md': 'docs/UNIAPPX-QUICKSTART.md',
            'callkit/uniapp-x/host-modes.md': 'docs/UNIAPPX-HOST-MODES.md',
            'callkit/uniapp-x/call-page.md': 'docs/UNIAPPX-CALL-PAGE.md',
            'callkit/uniapp-x/api-native.md': 'docs/UNIAPPX-API-NATIVE.md',
            'callkit/uniapp-app/quickstart.md': 'docs/UNIAPP-QUICKSTART.md',
            'callkit/uniapp-app/host-modes.md': 'docs/UNIAPP-HOST-MODES.md',
            'callkit/uniapp-app/call-page.md': 'docs/UNIAPP-CALL-PAGE.md',
            'callkit/uniapp-app/troubleshooting.md': 'docs/UNIAPP-TROUBLESHOOTING.md',
          }[relativePath]
          if (!sourcePath)
            throw new Error(`No CallKit source mapping for ${relativePath}`)
          return `https://github.com/Easemob-Community/easemob-uikit-callkit/edit/dev/${sourcePath}`
        },
        text: '在 GitHub 上编辑此页',
      },
    },
  },
}
