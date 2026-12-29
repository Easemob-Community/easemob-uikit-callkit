const fileList = [
  'index.md',

  // 指南
  'guide/integration.md',
  'guide/quickstart.md',
  'guide/quickstart-uniapp-x.md',
  'guide/quickstart-uniapp.md',
  'guide/data-model.md',
  'guide/assets/callkit-architecture.webp',
  'guide/assets/call-page-events.webp',
  'guide/calling.md',
  'guide/call-window.md',
  'guide/advanced.md',
  'guide/ai-integration.md',
  'guide/theme.md',
  'guide/native-adaptation.md',
  'guide/changelog.md',

  // 组件
  'components/demo/call-flow.vue',
  'components/provider.md',
  'components/stores.md',
  'components/single-call.md',
  'components/group-call.md',
  'components/invitation-notification.md',
  'components/device-selector.md',
  'components/mini-window.md',
  'components/em-call-stage.md',
  'components/agora-call-one-to-one.md',
  'components/agora-call-group.md',
  'components/em-call-video-view.md',

  // API
  'api/index.md',
  'api/components.md',
  'api/configuration.md',
  'api/composables/index.md',
  'api/composables/use-callkit.md',
  'api/composables/use-callkit-events.md',
  'api/composables/use-media-devices.md',
  'api/composables/use-callkit-core.md',
  'api/host/index.md',
  'api/host/create-callkit-host.md',
  'api/host/create-uniapp-app-callkit.md',
  'api/host/attach-call-stage-host.md',
  'api/stores/index.md',
  'api/stores/use-single-call-store.md',
  'api/stores/use-group-call-store.md',
  'api/stores/use-global-call-store.md',
  'api/types/index.md',
  'api/types/constants.md',
  'api/types/call-state.md',
  'api/types/profiles.md',
]

export default {
  product: 'callkit',
  entries: fileList.map(file => ({
    from: `docs/${file}`,
    to: `callkit/${file}`,
  })),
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
        { text: '指南', link: '/callkit/guide/quickstart', activeMatch: '^/callkit/guide/' },
        { text: '组件', link: '/callkit/components/provider', activeMatch: '^/callkit/components/' },
        { text: 'API', link: '/callkit/api/', activeMatch: '^/callkit/api/' },
        { text: 'GitHub', link: 'https://github.com/Easemob-Community/easemob-uikit-callkit' },
      ],
      sidebar: {
        '/callkit/guide/': [
          {
            text: '开始',
            items: [
              { text: '选择接入方式与联调', link: '/callkit/guide/integration' },
              { text: '快速开始（Vue 3 Web）', link: '/callkit/guide/quickstart' },
              { text: 'uni-app x 接入', link: '/callkit/guide/quickstart-uniapp-x' },
              { text: '传统 uni-app 接入', link: '/callkit/guide/quickstart-uniapp' },
            ],
          },
          {
            text: '功能指南',
            items: [
              { text: '术语与架构模型', link: '/callkit/guide/data-model' },
              { text: '单聊与群聊通话', link: '/callkit/guide/calling' },
              { text: '前台来电栏与通话小窗', link: '/callkit/guide/call-window' },
              { text: '连接复用与事件桥', link: '/callkit/guide/advanced' },
              { text: 'AI 集成（Skills）', link: '/callkit/guide/ai-integration' },
            ],
          },
          {
            text: '设计系统',
            items: [
              { text: '主题与窗口定制', link: '/callkit/guide/theme' },
            ],
          },
          {
            text: '平台适配',
            items: [
              { text: '原生权限与自定义基座', link: '/callkit/guide/native-adaptation' },
            ],
          },
          {
            text: '更新日志',
            items: [
              { text: '查看更新日志', link: '/callkit/guide/changelog' },
            ],
          },
        ],
        '/callkit/components/': [
          { text: 'Provider 全局配置', link: '/callkit/components/provider' },
          { text: 'Store 状态管理', link: '/callkit/components/stores' },
          {
            text: 'Web 通话组件',
            collapsed: false,
            items: [
              { text: 'SingleCall 单聊窗口', link: '/callkit/components/single-call' },
              { text: 'GroupCall 群聊窗口', link: '/callkit/components/group-call' },
              { text: 'InvitationNotification 来电通知', link: '/callkit/components/invitation-notification' },
              { text: 'DeviceSelector 设备选择', link: '/callkit/components/device-selector' },
              { text: 'MiniWindow 最小化窗口', link: '/callkit/components/mini-window' },
            ],
          },
          {
            text: 'App 舞台组件',
            collapsed: false,
            items: [
              { text: 'EmCallStage 通话舞台', link: '/callkit/components/em-call-stage' },
              { text: 'AgoraCallOneToOne 单聊视图', link: '/callkit/components/agora-call-one-to-one' },
              { text: 'AgoraCallGroup 群聊网格', link: '/callkit/components/agora-call-group' },
              { text: 'EmCallVideoView 原生视频', link: '/callkit/components/em-call-video-view' },
            ],
          },
        ],
        '/callkit/api/': [
          { text: 'API 总览', link: '/callkit/api/' },
          { text: '组件 Components', link: '/callkit/api/components' },
          {
            text: 'Composables',
            items: [
              { text: '分类总览', link: '/callkit/api/composables/' },
              { text: 'useCallKit', link: '/callkit/api/composables/use-callkit' },
              { text: 'useCallKitEvents', link: '/callkit/api/composables/use-callkit-events' },
              { text: 'useMediaDevices', link: '/callkit/api/composables/use-media-devices' },
              { text: 'useCallKitCore', link: '/callkit/api/composables/use-callkit-core' },
            ],
          },
          {
            text: 'App Host API',
            items: [
              { text: '分类总览', link: '/callkit/api/host/' },
              { text: 'createCallKitHost', link: '/callkit/api/host/create-callkit-host' },
              { text: 'createUniappAppCallKit', link: '/callkit/api/host/create-uniapp-app-callkit' },
              { text: 'attachCallWindow / attachCallStageHost', link: '/callkit/api/host/attach-call-stage-host' },
            ],
          },
          {
            text: 'Stores',
            items: [
              { text: '分类总览', link: '/callkit/api/stores/' },
              { text: 'useSingleCallStore', link: '/callkit/api/stores/use-single-call-store' },
              { text: 'useGroupCallStore', link: '/callkit/api/stores/use-group-call-store' },
              { text: 'useGlobalCallStore', link: '/callkit/api/stores/use-global-call-store' },
            ],
          },
          {
            text: 'Types & Constants',
            items: [
              { text: '分类总览', link: '/callkit/api/types/' },
              { text: '通话类型与枚举常量', link: '/callkit/api/types/constants' },
              { text: '通话状态与舞台快照', link: '/callkit/api/types/call-state' },
              { text: '用户与群组资料类型', link: '/callkit/api/types/profiles' },
            ],
          },
          { text: '配置 Configuration', link: '/callkit/api/configuration' },
        ],
      },
      editLink: {
        pattern: ({ relativePath }) => {
          if (!relativePath.startsWith('callkit/'))
            throw new Error(`No CallKit source mapping for ${relativePath}`)
          return `https://github.com/Easemob-Community/easemob-uikit-callkit/edit/dev/docs/${relativePath.slice('callkit/'.length)}`
        },
        text: '在 GitHub 上编辑此页',
      },
    },
  },
}
