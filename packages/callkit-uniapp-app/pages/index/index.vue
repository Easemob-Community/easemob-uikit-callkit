<template>
	<view class="page" :style="pageStyle">
		<view class="header">
			<view class="brand">
				<text class="brand-text">C</text>
			</view>
			<view class="header-text">
				<text class="title">环信 CallKit</text>
				<text class="subtitle">UniApp · em-agora-rtc-uts 原生 UI</text>
			</view>
		</view>

		<view class="window-test-link" @click="openWindowTest">
			<text class="window-test-title">小窗跳转测试</text>
			<text class="window-test-arrow">进入测试页 ›</text>
		</view>

		<!-- 登录 -->
		<view v-if="!loggedIn" class="card">
			<view class="mode-switch">
				<view class="mode-item" :class="{ 'mode-item-active': loginMode === 'token' }"
					@click="switchLoginMode('token')">
					<text class="mode-text" :class="{ 'mode-text-active': loginMode === 'token' }">Token 登录</text>
				</view>
				<view class="mode-item" :class="{ 'mode-item-active': loginMode === 'password' }"
					@click="switchLoginMode('password')">
					<text class="mode-text" :class="{ 'mode-text-active': loginMode === 'password' }">账号密码登录</text>
				</view>
			</view>
			<view class="field">
				<text class="label">App Key</text>
				<input class="input" v-model="appKey" placeholder="org#app" placeholder-style="color:#b3b8c6" />
			</view>
			<view class="field">
				<text class="label">用户 ID</text>
				<input class="input" v-model="userId" placeholder="user001" placeholder-style="color:#b3b8c6" />
			</view>
			<view class="field">
				<text class="label">{{ loginMode === 'password' ? '密码' : 'Token' }}</text>
				<!-- 密码登录时前端直调环信 password grant 换取 token；token 模式保留超长输入上限 -->
				<input v-if="loginMode === 'password'" class="input" v-model="password" password placeholder="IM 登录密码"
					placeholder-style="color:#b3b8c6" />
				<input v-else class="input" v-model="token" :maxlength="-1" placeholder="IM 登录 token（由服务端换取）"
					placeholder-style="color:#b3b8c6" />
			</view>
			<view class="field field-last">
				<text class="label">Agora AppId（兜底）</text>
				<input class="input" v-model="rtcAppId" placeholder="getRTCToken 未返回 appId 时使用"
					placeholder-style="color:#b3b8c6" />
			</view>

			<view v-if="loginMode === 'password'" class="login-hint">
				<text class="login-hint-text">密码仅用于调用环信接口换取 token，不会本地保存。</text>
			</view>

			<view class="btn btn-primary" hover-class="btn-pressed" @click="handleLogin">
				<text class="btn-text">{{ submitting ? '登录中…' : '登录' }}</text>
			</view>

			<view v-if="message" class="message" :class="messageType === 'info' ? 'message-info' : 'message-error'">
				<text class="message-text">{{ message }}</text>
			</view>
		</view>

		<!-- 呼叫 -->
		<view v-else class="card">
			<view class="user-row">
				<view class="avatar">
					<text class="avatar-text">{{ userInitial }}</text>
				</view>
				<view class="user-info">
					<text class="user-name">{{ userId }}</text>
					<text class="user-state">已登录 · 等待呼叫</text>
				</view>
			</view>

			<view class="divider" />

			<view class="field field-last">
				<text class="label">对方用户 ID</text>
				<input class="input" v-model="targetId" placeholder="user002" placeholder-style="color:#b3b8c6" />
			</view>

			<view class="btn-row">
				<view class="btn btn-row-item btn-row-first" hover-class="btn-pressed" @click="call(0)">
					<text class="btn-text">语音呼叫</text>
				</view>
				<view class="btn btn-row-item btn-row-last" hover-class="btn-pressed" @click="call(1)">
					<text class="btn-text">视频呼叫</text>
				</view>
			</view>

			<view class="divider divider-gap" />

			<view class="field field-last">
				<text class="label">群 ID（群聊音视频）</text>
				<input class="input" v-model="groupId" placeholder="groupId" placeholder-style="color:#b3b8c6" />
			</view>

			<view class="btn-row">
				<view class="btn btn-row-item btn-row-first" hover-class="btn-pressed" @click="chooseGroupMembers(0)">
					<text class="btn-text">群语音</text>
				</view>
				<view class="btn btn-row-item btn-row-last" hover-class="btn-pressed" @click="chooseGroupMembers(1)">
					<text class="btn-text">群视频</text>
				</view>
			</view>

			<view class="btn btn-ghost" hover-class="btn-ghost-pressed" @click="handleLogout">
				<text class="btn-text btn-text-ghost">退出登录</text>
			</view>

			<view v-if="message" class="message" :class="messageType === 'info' ? 'message-info' : 'message-error'">
				<text class="message-text">{{ message }}</text>
			</view>
		</view>

		<text class="tip">单聊直接输对方 ID；群聊输群 ID，点击群语音/群视频后选择成员。</text>

		<!-- 群成员选择 -->
		<view v-if="memberPickerVisible" class="member-mask" @click="closeMemberPicker">
			<view class="member-panel" @click.stop>
				<view class="member-header">
					<view class="member-header-text">
						<text class="member-title">选择群成员</text>
						<text v-if="members.length" class="member-subtitle">
							{{ selectedCount }}/{{ members.length }} 人
						</text>
					</view>
					<view class="member-close" hover-class="member-close-pressed" @click="closeMemberPicker">
						<text class="member-close-text">关闭</text>
					</view>
				</view>

				<view v-if="memberLoading" class="member-empty">
					<text class="member-empty-text">正在加载群成员…</text>
				</view>
				<view v-else-if="!members.length" class="member-empty">
					<text class="member-empty-text">暂无可邀请的成员</text>
				</view>
				<scroll-view v-else scroll-y class="member-list">
					<view v-for="(member, index) in members" :key="member.userId" class="member-item"
						hover-class="member-item-pressed" @click="toggleMember(index)">
						<view class="member-avatar">
							<text class="member-avatar-text">{{ member.initial }}</text>
						</view>
						<view class="member-info">
							<text class="member-name">{{ member.nickname }}</text>
							<text v-if="member.nickname !== member.userId" class="member-id">{{ member.userId }}</text>
						</view>
						<view class="member-check" :class="{ 'member-check-on': member.selected }">
							<view class="member-check-dot" />
						</view>
					</view>
				</scroll-view>

				<view v-if="memberError" class="member-error">
					<text class="member-error-text">{{ memberError }}</text>
				</view>

				<view class="member-footer">
					<view class="member-btn member-btn-cancel" hover-class="member-btn-pressed" @click="closeMemberPicker">
						<text class="member-btn-text member-btn-text-cancel">取消</text>
					</view>
					<view class="member-btn member-btn-primary" hover-class="member-btn-pressed" @click="confirmGroupCall">
						<text class="member-btn-text">{{ submitting ? '发起中…' : pendingCallLabel }}</text>
					</view>
				</view>
			</view>
		</view>
	</view>
</template>

<script setup>
import { onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { registerCallSurface } from '@/uni_modules/em-callkit-app/index'
const surface = registerCallSurface('call-overlay-index')
onShow(surface.show)
onHide(surface.hide)
onUnload(surface.dispose)

import { computed, ref } from 'vue'
import { CALL_TYPE, getCallKit, inviteGroupCall, loginAndCreateCallKit, primeUserProfiles, logout } from '@/common/callkit'

const appKey = ref('easemob-demo#support')
const userId = ref('xf')
const token = ref('')
const password = ref('')
// 登录方式：token = 用户 ID + Token，password = 用户 ID + 密码（前端直调环信 REST 换 token）
const loginMode = ref('token')
const rtcAppId = ref('')
const loggedIn = ref(false)
const targetId = ref('')
const groupId = ref('331373328007173')
const message = ref('')
const messageType = ref('error')
const submitting = ref(false)
// 群成员选择弹窗
const memberPickerVisible = ref(false)
const memberLoading = ref(false)
const memberError = ref('')
const members = ref([])
const pendingCallType = ref(CALL_TYPE.AUDIO_MULTI)

function setMessage(text, type = 'error') {
	message.value = text
	messageType.value = type
}

/**
 * 自定义导航（pages.json 里 navigationStyle: custom）后页面会顶到状态栏下面，必须自己避让。
 * 不用 CSS 变量 --status-bar-height：它在部分基座/平台上取不到值，会让整条
 * `padding-top: calc(var(--status-bar-height) + 22px)` 失效，结果就是我之前遇到的被状态栏压住。
 * 这里直接问运行时：小程序优先用胶囊按钮位置（bottom 就是安全起点），其余平台用 statusBarHeight。
 */
function resolveTopInset() {
	try {
		if (typeof uni.getMenuButtonBoundingClientRect === 'function') {
			const menu = uni.getMenuButtonBoundingClientRect()
			if (menu && menu.bottom) return menu.bottom + 8
		}
	} catch (error) {
		// H5 / App 上没有胶囊，忽略
	}
	try {
		const info = uni.getSystemInfoSync()
		const statusBarHeight = Number(info && info.statusBarHeight) || 0
		// 状态栏高度之上再留 12px 呼吸位；H5 取不到时用 22px
		return statusBarHeight > 0 ? statusBarHeight + 12 : 22
	} catch (error) {
		return 22
	}
}

const pageStyle = { paddingTop: `${resolveTopInset()}px` }

const userInitial = computed(() => {
	const value = String(userId.value || '').trim()
	return value ? value.slice(-1).toUpperCase() : '?'
})

const selectedCount = computed(() => members.value.filter((member) => member.selected).length)

const pendingCallLabel = computed(() =>
	pendingCallType.value === CALL_TYPE.VIDEO_MULTI ? '发起群视频' : '发起群语音'
)

function switchLoginMode(mode) {
	if (loginMode.value === mode) return
	loginMode.value = mode
	message.value = ''
}

/**
 * 前端直调环信 REST「用户 ID + 密码换 token」接口（password grant）。
 * 该接口无需 Authorization 头，凭据即用户 ID + 密码；官方已标记废弃，仅建议调试/测试环境使用。
 */
function exchangeTokenByPassword(appKeyValue, userIdValue, passwordValue) {
	return new Promise((resolve, reject) => {
		const parts = String(appKeyValue || '').split('#')
		const orgName = (parts[0] || '').trim()
		const appName = (parts[1] || '').trim()
		if (!orgName || !appName) {
			reject(new Error('App Key 格式应为 org#app'))
			return
		}
		uni.request({
			url: `https://a1.easemob.com/${orgName}/${appName}/token`,
			method: 'POST',
			header: { 'Content-Type': 'application/json', Accept: 'application/json' },
			data: { grant_type: 'password', username: userIdValue, password: passwordValue },
			success: (res) => {
				const data = (res && res.data) || {}
				if (res.statusCode === 200 && data.access_token) {
					resolve(data.access_token)
					return
				}
				const reason = data.error_description || data.error || `HTTP ${res.statusCode}`
				reject(new Error(`获取 token 失败：${reason}`))
			},
			fail: (error) => {
				reject(new Error(`获取 token 失败：${(error && error.errMsg) || '网络异常'}`))
			}
		})
	})
}

async function handleLogin() {
	if (submitting.value) return
	const account = String(userId.value || '').trim()
	if (!appKey.value || !account) {
		setMessage('App Key 和用户 ID 都要填')
		return
	}
	if (loginMode.value === 'password' ? !password.value : !token.value) {
		setMessage(loginMode.value === 'password' ? '请输入登录密码' : '请输入 Token')
		return
	}
	submitting.value = true
	message.value = ''
	try {
		let loginToken = token.value
		if (loginMode.value === 'password') {
			loginToken = await exchangeTokenByPassword(appKey.value, account, password.value)
			// 换到的 token 回填表单，退出后可直接用 Token 模式登录
			token.value = loginToken
			password.value = ''
		}
		await loginAndCreateCallKit({
			appKey: appKey.value,
			userId: account,
			token: loginToken,
			defaultRtcAppId: rtcAppId.value || undefined
		})
		loggedIn.value = true
	} catch (error) {
		setMessage(String((error && error.message) || error))
	} finally {
		submitting.value = false
	}
}

async function call(callType) {
	const callkit = getCallKit()
	if (!callkit) return
	if (!targetId.value) {
		setMessage('请输入对方用户 ID')
		return
	}
	message.value = ''
	try {
		await primeUserProfiles([targetId.value])
		await callkit.core.inviteCall({
			calleeUserId: targetId.value,
			callType: callType === CALL_TYPE.VIDEO_1V1 ? CALL_TYPE.VIDEO_1V1 : CALL_TYPE.AUDIO_1V1
		})
	} catch (error) {
		setMessage(String((error && error.message) || error))
	}
}

async function handleLogout() {
	await logout()
	loggedIn.value = false
	message.value = ''
}

/**
 * 群聊呼叫入口：先拉群成员（排除自己）并展示选择弹窗，
 * 用户确认后再按所选成员发起通话。
 * callType 只能传 VIDEO_MULTI(2) / AUDIO_MULTI(3)，传单聊枚举 core 会当成单聊处理。
 */
async function chooseGroupMembers(callType) {
	const callkit = getCallKit()
	if (!callkit) return
	if (!groupId.value) {
		setMessage('请输入群 ID')
		return
	}
	pendingCallType.value = callType === 1 ? CALL_TYPE.VIDEO_MULTI : CALL_TYPE.AUDIO_MULTI
	memberPickerVisible.value = true
	memberLoading.value = true
	memberError.value = ''
	members.value = []
	try {
		const ids = await callkit.fetchGroupMemberIds(groupId.value)
		if (!ids.length) {
			memberError.value = '群里没有其他可邀请的成员'
			return
		}
		let profiles = []
		try {
			profiles = await callkit.imAdapter.fetchUserInfoById(ids)
		} catch (error) {
			profiles = []
		}
		const profileMap = new Map(profiles.map((profile) => [profile.userId, profile]))
		members.value = ids.map((id) => {
			const profile = profileMap.get(id) || {}
			const nickname = profile.nickname || id
			return {
				userId: id,
				nickname,
				initial: String(nickname).slice(-1).toUpperCase(),
				selected: true
			}
		})
	} catch (error) {
		memberError.value = String((error && error.message) || error)
	} finally {
		memberLoading.value = false
	}
}

function toggleMember(index) {
	const member = members.value[index]
	if (member) member.selected = !member.selected
}

function closeMemberPicker() {
	if (submitting.value) return
	memberPickerVisible.value = false
	memberError.value = ''
}

async function confirmGroupCall() {
	if (submitting.value) return
	const participantIds = members.value.filter((member) => member.selected).map((member) => member.userId)
	if (!participantIds.length) {
		memberError.value = '请至少选择一名成员'
		return
	}
	submitting.value = true
	memberError.value = ''
	try {
		const count = await inviteGroupCall({
			groupId: groupId.value,
			callType: pendingCallType.value,
			participantIds
		})
		memberPickerVisible.value = false
		setMessage(`已邀请 ${count} 人`, 'info')
	} catch (error) {
		memberError.value = String((error && error.message) || error)
	} finally {
		submitting.value = false
	}
}

let openingTest = false
onShow(() => { openingTest = false })
function openWindowTest() {
	if (openingTest) return
	openingTest = true
	uni.navigateTo({
		url: '/pages/window-test/index',
		fail: () => {
			openingTest = false
			uni.showToast({ title: '测试页打开失败，请重试', icon: 'none' })
		}
	})
}
</script>

<style>
/*
 * 说明：App-vue / H5 下 `view` 默认是 block，`align-items` / `justify-content` 不生效，
 * 这正是之前按钮文字贴左上角的根因。下面所有容器都显式声明 flex。
 * 同时 text 只有作为 flex item 时 margin 才生效，所以 label / tip 都放在 flex 容器里。
 */
.page {
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	/* 用 min-height 而不是 flex:1：小屏（如 SE）上内容超高时页面仍可滚动，不会被裁掉 */
	min-height: 100vh;
	background-color: #f5f6fa;
	/* 自绘导航：真实顶部内边距由 :style 绑定（JS 读状态栏高度），这里只是兜底 */
	padding-top: 22px;
	padding-left: 20px;
	padding-right: 20px;
	padding-bottom: 28px;
	/* iPhone 底部 home indicator 别压住说明文字 */
	padding-bottom: calc(28px + env(safe-area-inset-bottom));
}

/* ---------- 头部 ---------- */
.header {
	display: flex;
	flex-direction: row;
	align-items: center;
	margin-bottom: 22px;
}

.brand {
	width: 44px;
	height: 44px;
	border-radius: 14px;
	background-color: #4d7cfe;
	display: flex;
	align-items: center;
	justify-content: center;
	margin-right: 12px;
}

.brand-text {
	font-size: 20px;
	font-weight: 700;
	color: #ffffff;
	line-height: 24px;
	text-align: center;
}

.header-text {
	display: flex;
	flex-direction: column;
	flex: 1;
}

.title {
	font-size: 22px;
	font-weight: 600;
	color: #171a22;
	line-height: 28px;
}

.subtitle {
	margin-top: 4px;
	font-size: 12px;
	color: #8a90a2;
	line-height: 16px;
}

/* ---------- 卡片 ---------- */
.card {
	display: flex;
	flex-direction: column;
	background-color: #ffffff;
	border-radius: 16px;
	padding: 20px 18px;
	box-shadow: 0 8px 24px rgba(23, 26, 34, 0.06);
}

/* ---------- 表单 ---------- */
.field {
	display: flex;
	flex-direction: column;
	margin-bottom: 16px;
}

.field-last {
	margin-bottom: 0;
}

.label {
	font-size: 12px;
	color: #8a90a2;
	margin-bottom: 8px;
	line-height: 16px;
}

.input {
	display: block;
	box-sizing: border-box;
	width: 100%;
	height: 44px;
	padding: 0 14px;
	border-radius: 10px;
	background-color: #f3f5f9;
	font-size: 14px;
	color: #171a22;
}

/* ---------- 登录方式切换 ---------- */
.mode-switch {
	display: flex;
	flex-direction: row;
	background-color: #f3f5f9;
	border-radius: 10px;
	padding: 4px;
	margin-bottom: 16px;
}

.mode-item {
	flex: 1;
	display: flex;
	align-items: center;
	justify-content: center;
	height: 34px;
	border-radius: 8px;
}

.mode-item-active {
	background-color: #ffffff;
	box-shadow: 0 2px 6px rgba(23, 26, 34, 0.08);
}

.mode-text {
	font-size: 13px;
	color: #8a90a2;
	line-height: 18px;
}

.mode-text-active {
	color: #4d7cfe;
	font-weight: 500;
}

.login-hint {
	margin-top: 10px;
}

.login-hint-text {
	font-size: 11px;
	color: #8a90a2;
	line-height: 16px;
}

/* ---------- 按钮 ---------- */
.btn {
	display: flex;
	flex-direction: row;
	align-items: center;
	justify-content: center;
	box-sizing: border-box;
	width: 100%;
	height: 46px;
	border-radius: 23px;
	background-color: #4d7cfe;
}

.btn-primary {
	margin-top: 20px;
}

.btn-pressed {
	opacity: 0.86;
}

.btn-ghost {
	margin-top: 12px;
	background-color: #ffffff;
	border-width: 1px;
	border-style: solid;
	border-color: #e3e6ef;
}

.btn-ghost-pressed {
	background-color: #f3f5f9;
}

.btn-text {
	font-size: 15px;
	font-weight: 500;
	color: #ffffff;
	line-height: 20px;
	text-align: center;
}

.btn-text-ghost {
	color: #6b7285;
}

.btn-row {
	display: flex;
	flex-direction: row;
	margin-top: 18px;
}

/* row 里的按钮不能保留 width:100%，否则会各占满一行 */
.btn-row-item {
	width: auto;
	flex: 1;
}

.btn-row-first {
	margin-right: 6px;
}

.btn-row-last {
	margin-left: 6px;
}

/* ---------- 已登录信息 ---------- */
.user-row {
	display: flex;
	flex-direction: row;
	align-items: center;
	margin-bottom: 18px;
}

.avatar {
	width: 44px;
	height: 44px;
	border-radius: 22px;
	background-color: rgba(77, 124, 254, 0.12);
	display: flex;
	align-items: center;
	justify-content: center;
	margin-right: 12px;
}

.avatar-text {
	font-size: 16px;
	font-weight: 600;
	color: #4d7cfe;
	line-height: 20px;
	text-align: center;
}

.user-info {
	display: flex;
	flex-direction: column;
	flex: 1;
}

.user-name {
	font-size: 16px;
	font-weight: 600;
	color: #171a22;
	line-height: 22px;
}

.user-state {
	margin-top: 2px;
	font-size: 12px;
	color: #8a90a2;
	line-height: 16px;
}

.divider {
	height: 1px;
	background-color: #eef0f5;
	margin-bottom: 18px;
}

/* 单聊 / 群聊两块之间的分隔线 */
.divider-gap {
	margin-top: 22px;
}

/* ---------- 提示 ---------- */
.message {
	display: flex;
	flex-direction: row;
	align-items: center;
	margin-top: 14px;
	padding: 10px 12px;
	border-radius: 10px;
	background-color: #fff1f0;
}

.message-info {
	background-color: rgba(77, 124, 254, 0.08);
}

.message-error {
	background-color: #fff1f0;
}

.message-text {
	font-size: 12px;
	color: #ff3b30;
	line-height: 18px;
}

.message-info .message-text {
	color: #4d7cfe;
}

.tip {
	/* margin-top: auto 在大屏上把说明压到底部，小屏时至少保留 20px 间距 */
	margin-top: auto;
	padding-top: 20px;
	font-size: 12px;
	color: #a2a7b5;
	line-height: 18px;
	text-align: center;
}

/* ---------- 群成员选择 ---------- */
.member-mask {
	position: fixed;
	left: 0;
	top: 0;
	right: 0;
	bottom: 0;
	display: flex;
	flex-direction: column;
	justify-content: flex-end;
	background-color: rgba(23, 26, 34, 0.45);
	z-index: 999;
}

.member-panel {
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	max-height: 76vh;
	padding: 18px 18px calc(18px + env(safe-area-inset-bottom));
	background-color: #ffffff;
	border-top-left-radius: 18px;
	border-top-right-radius: 18px;
}

.member-header {
	display: flex;
	flex-direction: row;
	align-items: center;
	margin-bottom: 14px;
}

.member-header-text {
	display: flex;
	flex-direction: column;
	flex: 1;
}

.member-title {
	font-size: 17px;
	font-weight: 600;
	color: #171a22;
	line-height: 24px;
}

.member-subtitle {
	margin-top: 2px;
	font-size: 12px;
	color: #8a90a2;
	line-height: 16px;
}

.member-close {
	display: flex;
	flex-direction: row;
	align-items: center;
	justify-content: center;
	padding: 4px 8px;
	border-radius: 8px;
}

.member-close-pressed {
	background-color: #f3f5f9;
}

.member-close-text {
	font-size: 14px;
	color: #6b7285;
	line-height: 20px;
}

.member-list {
	height: 46vh;
}

.member-item {
	display: flex;
	flex-direction: row;
	align-items: center;
	padding: 10px 4px;
}

.member-item-pressed {
	background-color: #f7f8fb;
}

.member-avatar {
	display: flex;
	flex-direction: row;
	align-items: center;
	justify-content: center;
	width: 38px;
	height: 38px;
	margin-right: 12px;
	border-radius: 19px;
	background-color: rgba(77, 124, 254, 0.12);
}

.member-avatar-text {
	font-size: 15px;
	font-weight: 600;
	color: #4d7cfe;
	line-height: 20px;
}

.member-info {
	display: flex;
	flex-direction: column;
	flex: 1;
}

.member-name {
	font-size: 15px;
	color: #171a22;
	line-height: 20px;
}

.member-id {
	margin-top: 2px;
	font-size: 12px;
	color: #a2a7b5;
	line-height: 16px;
}

.member-check {
	display: flex;
	flex-direction: row;
	align-items: center;
	justify-content: center;
	box-sizing: border-box;
	width: 22px;
	height: 22px;
	border-width: 1px;
	border-style: solid;
	border-color: #d5d9e3;
	border-radius: 11px;
}

.member-check-on {
	border-color: #4d7cfe;
	background-color: #4d7cfe;
}

.member-check-dot {
	width: 8px;
	height: 8px;
	border-radius: 4px;
	background-color: #ffffff;
	/* 未选中时不显示圆点 */
	opacity: 0;
}

.member-check-on .member-check-dot {
	opacity: 1;
}

.member-empty {
	display: flex;
	flex-direction: row;
	align-items: center;
	justify-content: center;
	height: 120px;
}

.member-empty-text {
	font-size: 13px;
	color: #8a90a2;
	line-height: 18px;
}

.member-error {
	display: flex;
	flex-direction: row;
	align-items: center;
	margin-top: 10px;
	padding: 8px 10px;
	border-radius: 8px;
	background-color: #fff1f0;
}

.member-error-text {
	font-size: 12px;
	color: #ff3b30;
	line-height: 18px;
}

.member-footer {
	display: flex;
	flex-direction: row;
	margin-top: 14px;
}

.member-btn {
	display: flex;
	flex-direction: row;
	align-items: center;
	justify-content: center;
	flex: 1;
	height: 44px;
	border-radius: 22px;
}

.member-btn-pressed {
	opacity: 0.86;
}

.member-btn-cancel {
	margin-right: 10px;
	background-color: #f3f5f9;
}

.member-btn-primary {
	background-color: #4d7cfe;
}

.member-btn-text {
	font-size: 15px;
	font-weight: 500;
	color: #ffffff;
	line-height: 20px;
}

.member-btn-text-cancel {
	color: #6b7285;
}

.window-test-link {
	display: flex;
	flex-direction: row;
	align-items: center;
	justify-content: space-between;
	padding: 0 16px;
	height: 44px;
	margin-bottom: 12px;
	border-radius: 12px;
	background-color: #e4ecff;
}
.window-test-title { color: #244991; font-size: 15px; font-weight: 600; }
.window-test-arrow { color: #305cc6; font-size: 13px; }
</style>
