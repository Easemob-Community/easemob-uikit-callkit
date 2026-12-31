<template>
	<view class="test-page">
		<view class="panel">
			<text class="title">小窗跳转测试</text>
			<text class="hint">观察小窗是否闪动、黑屏或移位。拖动小窗后，点击下方按钮测试页面响应，也可以点击小窗恢复全屏。</text>
			<view class="action" @click="taps++">
				<text class="action-text">测试点击 · {{ taps }} 次</text>
			</view>
			<view class="action back" @click="goBack">
				<text class="back-text">返回首页</text>
			</view>
		</view>
	</view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { registerCallSurface } from '@/uni_modules/em-callkit-app/index'

const surface = registerCallSurface('call-overlay-window-test')
onShow(surface.show)
onHide(surface.hide)
onUnload(surface.dispose)

const taps = ref(0)
function goBack() {
	uni.navigateBack()
}
</script>

<style>
.test-page {
	display: flex;
	flex-direction: column;
	justify-content: center;
	min-height: 100vh;
	background-color: #e5efff;
}
.panel { display: flex; flex-direction: column; margin: 24px; padding: 24px; background-color: #ffffff; border-radius: 20px; }
.title { color: #17284d; font-size: 22px; font-weight: 600; }
.hint { color: #52627a; font-size: 15px; line-height: 24px; margin-top: 12px; }
.action { display: flex; align-items: center; justify-content: center; height: 48px; margin-top: 24px; border-radius: 12px; background-color: #345fda; }
.action-text { color: #ffffff; font-size: 16px; }
.back { margin-top: 12px; background-color: #edf2ff; }
.back-text { color: #264cad; font-size: 16px; }
</style>
