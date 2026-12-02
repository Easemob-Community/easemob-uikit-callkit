/**
 * 群聊 UI 内联 SVG 图标注册表
 *
 * 不依赖 callkit-static-assets，避免跨包资源耦合。
 */
export interface CallKitIconDef {
  viewBox: string
  /** SVG 内部内容（path 等） */
  body: string
  /** 需要填充的图标 */
  filled?: boolean
}

export const CALL_KIT_ICONS: Record<string, CallKitIconDef> = {
  'mic-on': {
    viewBox: '0 0 24 24',
    body:
      '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/><path d="M8.5 21h7"/>',
  },
  'mic-slash': {
    viewBox: '0 0 24 24',
    body:
      '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 5.2 2"/><path d="M5 11a7 7 0 0 0 11.2 5.6"/><path d="M19 11a7 7 0 0 1-.8 3.2"/><path d="M12 18v3"/><path d="M8.5 21h7"/><path d="M3 3l18 18"/>',
  },
  'video-camera': {
    viewBox: '0 0 24 24',
    body:
      '<rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="M15.5 10.5l5-3v9l-5-3z"/>',
  },
  'video-camera-xmark': {
    viewBox: '0 0 24 24',
    body:
      '<rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="M15.5 10.5l5-3v9l-5-3z"/><path d="M5.5 9.5l7 7"/><path d="M12.5 9.5l-7 7"/>',
  },
  'phone-hang': {
    viewBox: '0 0 24 24',
    filled: true,
    body:
      '<path d="M3.4 12.3c4.9-4.4 12.3-4.4 17.2 0l-3 3a1 1 0 0 1-1.2.2l-2.5-1.2a1 1 0 0 1-.55-1.12l.3-1.6a11.3 11.3 0 0 0-7.7 0l.3 1.6a1 1 0 0 1-.55 1.12l-2.5 1.2a1 1 0 0 1-1.2-.2z"/>',
  },
  'person-add-fill': {
    viewBox: '0 0 24 24',
    filled: true,
    body:
      '<circle cx="9" cy="7.5" r="4"/><path d="M9 13c-3.9 0-7 2.2-7 5v2h11.2A5.5 5.5 0 0 1 13 18.5 5.5 5.5 0 0 1 14.5 15H20v-2c0-2.8-3.1-5-7-5z"/><path d="M19 14v2.5h2.5v2H19V21h-2v-2.5h-2.5v-2H17V14z"/>',
  },
  'chevron-4-cluster': {
    viewBox: '0 0 24 24',
    body:
      '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  },
  'chevron-4-all-around': {
    viewBox: '0 0 24 24',
    body:
      '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><path d="M7 10v4"/><path d="M17 10v4"/>',
  },
  'speaker-wave-2': {
    viewBox: '0 0 24 24',
    body:
      '<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z"/><path d="M15 9a4 4 0 0 1 0 6"/><path d="M17.5 6.5a8 8 0 0 1 0 11"/>',
  },
  close: {
    viewBox: '0 0 24 24',
    body: '<path d="M6 6l12 12"/><path d="M18 6L6 18"/>',
  },
}
