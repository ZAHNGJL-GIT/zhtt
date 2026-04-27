// 检查浏览器是否支持语音识别
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

// 获取DOM元素
const voiceInputBtn = document.getElementById('voiceInputBtn');
const voiceOutputBtn = document.getElementById('voiceOutputBtn');
const inputText = document.getElementById('inputText');
const outputText = document.getElementById('outputText');
const translateBtn = document.getElementById('translateBtn');
const clearBtn = document.getElementById('clearBtn');
const copyBtn = document.getElementById('copyBtn');
const sourceLang = document.getElementById('sourceLang');
const targetLang = document.getElementById('targetLang');
const swapLangBtn = document.getElementById('swapLang');
const statusMessage = document.getElementById('statusMessage');
const autoSpeakCheckbox = document.getElementById('autoSpeak');

// 语音识别配置
let recognition = null;
let isRecording = false;
let recognitionPending = false; // 添加待处理状态标志

// 检测移动端Chrome
const isMobileChrome = /Chrome/.test(navigator.userAgent) && /Mobile/.test(navigator.userAgent);
console.log('是否为移动端Chrome:', isMobileChrome);
console.log('当前浏览器:', navigator.userAgent);
console.log('当前协议:', location.protocol);
console.log('当前主机:', location.hostname);

if (!SpeechRecognition) {
    voiceInputBtn.disabled = true;
    showStatus('您的浏览器不支持语音识别功能');
    console.error('浏览器不支持语音识别API');
}

// 创建新的语音识别实例
function createRecognition() {
    if (!SpeechRecognition) return null;

    const newRecognition = new SpeechRecognition();
    newRecognition.continuous = false;
    newRecognition.interimResults = true;
    newRecognition.maxAlternatives = 1;

    newRecognition.onstart = () => {
        isRecording = true;
        recognitionPending = false; // 重置待处理状态
        voiceInputBtn.classList.add('recording');
        showStatus('正在聆听...');
        console.log('语音识别已启动');
    };

    newRecognition.onend = () => {
        console.log('语音识别已结束');
        isRecording = false;
        recognitionPending = false; // 重置待处理状态
        voiceInputBtn.classList.remove('recording');
        hideStatus();
    };

    newRecognition.onresult = (event) => {
        let finalTranscript = '';
        let interimTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
                finalTranscript += event.results[i][0].transcript;
            } else {
                interimTranscript += event.results[i][0].transcript;
            }
        }

        console.log('最终结果:', finalTranscript);
        console.log('临时结果:', interimTranscript);

        // 显示临时结果
        if (interimTranscript) {
            inputText.value = finalTranscript + interimTranscript;
        }

        // 显示最终结果
        if (finalTranscript) {
            inputText.value = finalTranscript;
            // 如果有最终结果，停止语音识别
            if (recognition) {
                try {
                    recognition.stop();
                } catch (e) {
                    console.log('停止语音识别时出错:', e);
                }
            }
        }
    };

    newRecognition.onerror = (event) => {
        console.error('=== 语音识别错误 ===');
        console.error('错误类型:', event.error);
        console.error('错误消息:', event.message);
        console.error('错误事件:', event);

        // 保存当前录音状态
        const wasRecording = isRecording;

        isRecording = false;
        voiceInputBtn.classList.remove('recording');
        hideStatus();

        if (event.error === 'aborted') {
            console.log('语音识别被中止');
            console.log('之前的录音状态:', wasRecording);
            // 不再自动重新启动语音识别
            return;
        }

        let errorMsg = '语音识别失败';
        if (event.error === 'not-allowed' || event.error === 'permission-denied') {
            errorMsg = '请允许麦克风权限';
        } else if (event.error === 'no-speech') {
            errorMsg = '未检测到语音，请重试';
        } else if (event.error === 'network') {
            errorMsg = '网络错误，请检查网络连接';
        } else if (event.error === 'audio-capture') {
            errorMsg = '无法捕获音频，请检查麦克风';
        } else {
            errorMsg = '语音识别错误: ' + event.error;
        }
        showStatus(errorMsg);
    };

    return newRecognition;
}

// 语音合成配置
const synth = window.speechSynthesis;
let autoSpeakEnabled = true;

if (!synth) {
    console.warn('您的浏览器不支持语音合成功能');
    voiceOutputBtn.disabled = true;
    autoSpeakCheckbox.disabled = true;
    autoSpeakEnabled = false;
    showStatus('您的浏览器不支持语音合成功能');
    setTimeout(hideStatus, 3000);
}

// 语音输入按钮事件处理
async function startVoiceInput() {
    console.log('语音输入按钮被点击');
    console.log('当前浏览器:', navigator.userAgent);
    console.log('语音识别API支持状态:', !!SpeechRecognition);

    if (!SpeechRecognition) {
        console.error('语音识别不可用');
        showStatus('您的浏览器不支持语音识别功能');
        return;
    }

    try {
        if (isRecording) {
            console.log('停止录音');
            isRecording = false;
            try {
                if (recognition) {
                    recognition.stop();
                }
            } catch (e) {
                console.log('停止语音识别时出错:', e);
            }
            voiceInputBtn.classList.remove('recording');
            hideStatus();
            return;
        }

        // 检查是否是HTTPS环境
        if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
            console.error('非HTTPS环境，语音识别可能无法工作');
            showStatus('请使用HTTPS访问以启用语音识别功能');
            return;
        }

        // 检查是否已经有待处理的识别请求
        if (recognitionPending) {
            console.log('语音识别正在启动中，请稍候...');
            return;
        }

        // 请求麦克风权限
        try {
            console.log('请求麦克风权限...');
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            console.log('麦克风权限已获取');
            stream.getTracks().forEach(track => track.stop());
        } catch (permError) {
            console.error('获取麦克风权限失败:', permError);
            showStatus('请允许麦克风权限');
            return;
        }

        // 创建新的语音识别实例
        try {
            console.log('创建新的语音识别实例...');

            // 如果已有识别实例，先停止它
            if (recognition) {
                try {
                    recognition.stop();
                } catch (e) {
                    console.log('停止旧识别实例时出错:', e);
                }
                recognition = null;
            }

            // 创建新实例
            recognition = createRecognition();
            if (!recognition) {
                throw new Error('无法创建语音识别实例');
            }
            recognition.lang = sourceLang.value;

            // 设置待处理状态，而不是直接设置为录音状态
            recognitionPending = true;
            console.log('设置识别待处理状态');
        } catch (e) {
            console.error('创建语音识别实例失败:', e);
            showStatus('语音识别启动失败: ' + e.message);
            isRecording = false;
            recognitionPending = false;
            voiceInputBtn.classList.remove('recording');
            return;
        }

        console.log('准备启动语音识别，语言:', sourceLang.value);
        console.log('当前录音状态:', isRecording);
        console.log('识别实例:', recognition);

        // 直接启动语音识别
        try {
            console.log('启动语音识别...');
            console.log('识别实例存在:', !!recognition);
            console.log('识别实例语言:', recognition?.lang);
            recognition.start();
            showStatus('正在启动语音识别...');
        } catch (e) {
            console.error('启动语音识别失败:', e);
            console.error('错误详情:', e.message);
            showStatus('语音识别启动失败: ' + e.message);
            isRecording = false;
            recognitionPending = false;
            voiceInputBtn.classList.remove('recording');
        }
    } catch (error) {
        console.error('语音识别操作失败:', error);
        showStatus('语音识别启动失败: ' + error.message);
    }
}

// 添加点击和触摸事件支持
let lastTouchTime = 0;
const TOUCH_DEBOUNCE_DELAY = 500; // 500毫秒的防抖动延迟

// 只在非触摸设备上使用 click 事件
if (!('ontouchstart' in window)) {
    voiceInputBtn.addEventListener('click', (e) => {
        console.log('点击事件触发');
        e.preventDefault();
        e.stopPropagation();
        startVoiceInput();
    });
}

// 触摸设备使用 touchstart 事件
voiceInputBtn.addEventListener('touchstart', (e) => {
    console.log('触摸开始事件触发');
    e.preventDefault();
    e.stopPropagation();

    const currentTime = Date.now();
    if (currentTime - lastTouchTime < TOUCH_DEBOUNCE_DELAY) {
        console.log('触摸事件被防抖动阻止');
        return;
    }

    lastTouchTime = currentTime;

    // 直接启动语音识别
    startVoiceInput();
});

// 添加调试信息
console.log('语音识别支持状态:', !!SpeechRecognition);
console.log('浏览器语音识别API:', window.SpeechRecognition || window.webkitSpeechRecognition);

// 语音输出按钮点击事件
voiceOutputBtn.addEventListener('click', () => {
    const text = outputText.textContent;
    if (!text || text === '翻译结果将显示在这里...') {
        showStatus('没有可朗读的内容');
        return;
    }
    speakText(text, targetLang.value);
});

// 翻译按钮点击事件
translateBtn.addEventListener('click', async () => {
    const text = inputText.value.trim();
    if (!text) {
        showStatus('请输入要翻译的内容');
        return;
    }

    showStatus('正在翻译...');

    try {
        const source = sourceLang.value.split('-')[0];
        const target = targetLang.value.split('-')[0];

        const response = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${source}|${target}`);
        const data = await response.json();

        if (data.responseStatus === 200) {
            outputText.textContent = data.responseData.translatedText;
            hideStatus();

            if (autoSpeakEnabled && data.responseData.translatedText) {
                speakText(data.responseData.translatedText, targetLang.value);
            }
        } else {
            throw new Error(data.responseDetails || '翻译失败');
        }
    } catch (error) {
        console.error('翻译错误:', error);
        showStatus('翻译失败，请稍后重试');
        outputText.textContent = '翻译失败，请稍后重试';
    }
});

// 语音播报函数
function speakText(text, lang) {
    if (!text || text === '翻译结果将显示在这里...') {
        return;
    }

    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 1;
    utterance.pitch = 1;

    utterance.onstart = () => {
        voiceOutputBtn.classList.add('recording');
        showStatus('正在朗读...');
    };

    utterance.onend = () => {
        voiceOutputBtn.classList.remove('recording');
        hideStatus();
    };

    utterance.onerror = (event) => {
        console.error('语音合成错误:', event.error);
        voiceOutputBtn.classList.remove('recording');
        hideStatus();
    };

    synth.speak(utterance);
}

// 清除按钮点击事件
clearBtn.addEventListener('click', () => {
    inputText.value = '';
    outputText.textContent = '翻译结果将显示在这里...';
    synth.cancel();
});

// 复制按钮点击事件
copyBtn.addEventListener('click', async () => {
    const text = outputText.textContent;
    if (!text || text === '翻译结果将显示在这里...') {
        showStatus('没有可复制的内容');
        return;
    }

    try {
        await navigator.clipboard.writeText(text);
        showStatus('已复制到剪贴板');
        setTimeout(hideStatus, 2000);
    } catch (error) {
        console.error('复制失败:', error);
        showStatus('复制失败');
    }
});

// 自动语音播报开关事件
autoSpeakCheckbox.addEventListener('change', (e) => {
    autoSpeakEnabled = e.target.checked;
    if (autoSpeakEnabled) {
        showStatus('已开启自动语音播报');
    } else {
        showStatus('已关闭自动语音播报');
    }
    setTimeout(hideStatus, 2000);
});

// 交换语言按钮点击事件
swapLangBtn.addEventListener('click', () => {
    const tempLang = sourceLang.value;
    sourceLang.value = targetLang.value;
    targetLang.value = tempLang;

    const tempText = inputText.value;
    inputText.value = outputText.textContent === '翻译结果将显示在这里...' ? '' : outputText.textContent;
    outputText.textContent = tempText ? tempText : '翻译结果将显示在这里...';
});

// 显示状态消息
function showStatus(message) {
    statusMessage.textContent = message;
    statusMessage.classList.add('show');
    setTimeout(hideStatus, 3000);
}

// 隐藏状态消息
function hideStatus() {
    statusMessage.classList.remove('show');
}

// 页面加载完成后检查浏览器支持
window.addEventListener('load', () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
        showStatus('您的浏览器不支持语音识别功能，建议使用Chrome浏览器');
    }

    if (!('speechSynthesis' in window)) {
        voiceOutputBtn.disabled = true;
        showStatus('您的浏览器不支持语音合成功能');
    }
});

// 防止页面在移动端缩放
document.addEventListener('gesturestart', function(e) {
    e.preventDefault();
});
