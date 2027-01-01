// ==========================================
// 1. 遊戲核心變數與常數宣告 (1到50測試版 v9.05)
// ==========================================
const STORAGE_PREFIX = '1to50_test_';
const KEY_SAVED_MODE = STORAGE_PREFIX + 'saved_mode';
const KEY_SAVED_STATE = STORAGE_PREFIX + 'saved_state';
const KEY_VOICE_MUTED = STORAGE_PREFIX + 'voice_muted';
const KEY_REWARD_BALANCE = STORAGE_PREFIX + 'reward_balance';
const KEY_PWA_INSTALLED = STORAGE_PREFIX + 'pwa_installed';
const KEY_VISITED_FLAG = STORAGE_PREFIX + 'visited_flag';
const KEY_FEEDBACKS = STORAGE_PREFIX + 'feedbacks';
const FAMILY_STORAGE_KEY = STORAGE_PREFIX + 'family_config';

let currentTarget = 1;
let accumulatedMs = 0;       // 已累計的遊玩毫秒數 (切換背景不暴增秒數)
let sessionStartTime = null; // 本段計時開始的 performance.now()
let timerInterval = null;
let gameActive = false;
let hintRevealed = false;
let currentRoundReported = false;
const TOTAL_CLICKS = 50;     // 所有難度固定點擊 50 次

// ==========================================
// 難度設定 (獨立測試版 localStorage 鍵值)
// ==========================================
const MODES = {
    1: { step: 1, bonus: 10, label: '標準 1~50', shortLabel: '標準 1~50', key: STORAGE_PREFIX + 'history_x1' },
    2: { step: 2, bonus: 20, label: '× 2 倍數',  shortLabel: '× 2 倍數',  key: STORAGE_PREFIX + 'history_x2' },
    5: { step: 5, bonus: 50, label: '× 5 倍數',  shortLabel: '× 5 倍數',  key: STORAGE_PREFIX + 'history_x5' },
    7: { step: 7, bonus: 70, label: '× 7 倍數',  shortLabel: '× 7 倍數',  key: STORAGE_PREFIX + 'history_x7' }
};
let currentMode = 1;

// Google Apps Script 後端 API 網址 (僅用於計數、反饋與家庭守護)
const GAS_API_URL = 'https://script.google.com/macros/s/AKfycbzFXNURbzrMozLkwZ5HlJDiTN9arH5Ihel2gGT2E4I7pjEzQ-RFmU3Cn8eE50LsCyXugQ/exec';

const DOM = {
    grid: document.getElementById('gameGrid'),
    timer: document.getElementById('timerDisplay'),
    hintBtn: document.getElementById('hintDisplay'),
    hintNumber: document.getElementById('hintNumber'),
    calcAugend: document.getElementById('calcAugend'),
    calcAddend: document.getElementById('calcAddend'),
    calcAnswerMask: document.getElementById('calcAnswerMask'),
    resumeBanner: document.getElementById('resumeBanner'),
    rewardHeaderBtn: document.getElementById('btn-header-reward'),
    voiceToggleBtn: document.getElementById('btn-settings-voice'),
    resultModal: document.getElementById('resultModal'),
    finalScore: document.getElementById('finalScore'),
    rewardSummaryBox: document.getElementById('rewardSummaryBox'),
    praiseMsg: document.getElementById('praiseMessage'),
    rankMsg: document.getElementById('rankMessage'),
    historyModal: document.getElementById('historyModal'),
    historyList: document.getElementById('historyList'),
    historyModeLabel: document.getElementById('historyModeLabel'),
    difficultyModal: document.getElementById('difficultyModal'),
    difficultyBtn: document.getElementById('difficultyBtn'),
    rewardModal: document.getElementById('rewardModal')
};

// ==========================================
// 2. 情緒價值語音系統 (高情緒預錄 MP3 + Web Audio 慶祝音效 + Web Speech 備援)
// ==========================================
const AUDIO_FILES = {
    praise_01: { src: 'audio/praise_01.mp3?v=test-9.05', text: '哇賽！你也太強了吧！太神啦！' },
    praise_02: { src: 'audio/praise_02.mp3?v=test-9.05', text: '天哪！速度也太快了吧！根本是神手耶！' },
    praise_03: { src: 'audio/praise_03.mp3?v=test-9.05', text: '噢耶！太厲害了！繼續衝啊！' },
    praise_04: { src: 'audio/praise_04.mp3?v=test-9.05', text: '哇哈！你的腦筋也太靈活了吧！超讚的啦！' },
    halfway:   { src: 'audio/halfway.mp3?v=test-9.05',   text: '哇！已經挑戰到一半囉！超級無敵棒的啦！加油加油！' },
    almost_10: { src: 'audio/almost_10.mp3?v=test-9.05', text: '哇啊！只剩下最後十個了！快破關啦！衝呀！' },
    almost_5:  { src: 'audio/almost_5.mp3?v=test-9.05',  text: '太猛啦！只剩下最後五個囉！勝利就在眼前！加油！' },
    complete:  { src: 'audio/complete.mp3?v=test-9.05',  text: '哇賽！恭喜過關啦！你真的超級無敵厲害！又賺到大把動腦獎金囉！太棒啦！' }
};

let audioCtx = null;
function playCelebrationChime(type) {
    if (isVoiceMuted) return;
    try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        if (!audioCtx) audioCtx = new AudioContextClass();
        if (audioCtx.state === 'suspended') audioCtx.resume();

        const now = audioCtx.currentTime;
        const notes = type === 'complete'
            ? [523.25, 659.25, 783.99, 1046.50] // C5 E5 G5 C6 勝利和弦
            : [659.25, 987.77];                 // E5 B5 輕快雙音上揚

        notes.forEach((freq, i) => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'triangle';
            const start = now + i * (type === 'complete' ? 0.09 : 0.07);
            const dur = type === 'complete' ? 0.28 : 0.16;
            osc.frequency.setValueAtTime(freq, start);
            gain.gain.setValueAtTime(0.001, start);
            gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(start);
            osc.stop(start + dur + 0.02);
        });
    } catch (e) {}
}

const PRAISE_POOL = ['praise_01', 'praise_02', 'praise_03', 'praise_04'];
const preloadedAudios = {};
let lastPraiseKey = '';
let audioUnlocked = false;
let isVoiceMuted = localStorage.getItem(KEY_VOICE_MUTED) === 'true';

function initAudioSystem() {
    Object.keys(AUDIO_FILES).forEach(key => {
        try {
            const audio = new Audio(AUDIO_FILES[key].src);
            audio.preload = 'auto';
            preloadedAudios[key] = audio;
        } catch (e) {}
    });
    updateVoiceButtonUI();
}

function unlockAudioOnGesture() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    try {
        const first = preloadedAudios.praise_01;
        if (first) {
            first.muted = true;
            const p = first.play();
            if (p && typeof p.then === 'function') {
                p.then(() => {
                    first.pause();
                    first.currentTime = 0;
                    first.muted = false;
                }).catch(() => {
                    first.muted = false;
                });
            } else {
                first.muted = false;
            }
        }
    } catch (e) {}
}

function updateVoiceButtonUI() {
    if (!DOM.voiceToggleBtn) return;
    if (isVoiceMuted) {
        DOM.voiceToggleBtn.innerText = '🔇 已靜音';
        DOM.voiceToggleBtn.classList.add('is-muted');
        DOM.voiceToggleBtn.title = '目前已靜音，點擊開啟鼓勵語音';
    } else {
        DOM.voiceToggleBtn.innerText = '🔊 開啟中';
        DOM.voiceToggleBtn.classList.remove('is-muted');
        DOM.voiceToggleBtn.title = '鼓勵語音開啟中，點擊靜音';
    }
}

window.toggleVoiceMute = function toggleVoiceMute() {
    isVoiceMuted = !isVoiceMuted;
    localStorage.setItem(KEY_VOICE_MUTED, isVoiceMuted ? 'true' : 'false');
    updateVoiceButtonUI();
    if (!isVoiceMuted) {
        unlockAudioOnGesture();
        playPraiseClip('praise_01');
    }
};

function speakFallback(text) {
    try {
        if (!('speechSynthesis' in window) || !text) return;
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'zh-TW';
        utter.rate = 1.05;
        window.speechSynthesis.speak(utter);
    } catch (e) {}
}

function playPraiseClip(key) {
    if (isVoiceMuted) return;
    const item = AUDIO_FILES[key];
    if (!item) return;

    playCelebrationChime(key === 'complete' ? 'complete' : 'milestone');

    try {
        const audio = preloadedAudios[key] || new Audio(item.src);
        audio.currentTime = 0;
        const p = audio.play();
        if (p && typeof p.catch === 'function') {
            p.catch(() => {
                speakFallback(item.text);
            });
        }
    } catch (e) {
        speakFallback(item.text);
    }
}

function triggerMilestonePraise(clicksDone) {
    if (clicksDone === 25) {
        playPraiseClip('halfway');
        return;
    }
    if (clicksDone === 40) {
        playPraiseClip('almost_10');
        return;
    }
    if (clicksDone === 45) {
        playPraiseClip('almost_5');
        return;
    }
    if ([5, 10, 15, 20, 30, 35].includes(clicksDone)) {
        const candidates = PRAISE_POOL.filter(k => k !== lastPraiseKey);
        const picked = candidates[Math.floor(Math.random() * candidates.length)] || 'praise_01';
        lastPraiseKey = picked;
        playPraiseClip(picked);
    }
}

// ==========================================
// 3. 5 分鐘螢幕常亮保護 (Screen Wake Lock API)
// ==========================================
let wakeLockSentinel = null;
let wakeLockIdleTimer = null;
const WAKE_LOCK_TIMEOUT_MS = 5 * 60 * 1000; // 5 分鐘無操作自動釋放省電

async function requestScreenWakeLock() {
    try {
        if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
        if (wakeLockSentinel && !wakeLockSentinel.released) return;
        wakeLockSentinel = await navigator.wakeLock.request('screen');
        wakeLockSentinel.addEventListener('release', () => {
            wakeLockSentinel = null;
        });
    } catch (e) {
        // 舊版 iOS 或低耗電模式會忽略，靜默捕捉即可
    }
}

async function releaseScreenWakeLock() {
    try {
        if (wakeLockSentinel) {
            await wakeLockSentinel.release();
            wakeLockSentinel = null;
        }
    } catch (e) {}
}

function resetWakeLockIdleTimer() {
    if (wakeLockIdleTimer) clearTimeout(wakeLockIdleTimer);
    requestScreenWakeLock();
    wakeLockIdleTimer = setTimeout(() => {
        releaseScreenWakeLock();
    }, WAKE_LOCK_TIMEOUT_MS);
}

// ==========================================
// 4. 基礎工具、記憶難度、獎金帳戶與排行邏輯
// ==========================================
function loadSavedMode() {
    try {
        const raw = parseInt(localStorage.getItem(KEY_SAVED_MODE), 10);
        if (MODES[raw]) return raw;
    } catch (e) {}
    return 1;
}

function saveMode(mode) {
    try {
        localStorage.setItem(KEY_SAVED_MODE, String(mode));
    } catch (e) {}
}

function getRewardBalance() {
    try {
        const val = parseInt(localStorage.getItem(KEY_REWARD_BALANCE), 10);
        return isNaN(val) || val < 0 ? 0 : val;
    } catch (e) {
        return 0;
    }
}

function setRewardBalance(amount) {
    try {
        localStorage.setItem(KEY_REWARD_BALANCE, String(Math.max(0, amount)));
    } catch (e) {}
    updateRewardUI();
}

function updateRewardUI() {
    const balance = getRewardBalance();
    if (DOM.rewardHeaderBtn) {
        DOM.rewardHeaderBtn.innerText = `💰 累計獎金 ${balance}元`;
    }
    const modalBal = document.getElementById('rewardModalBalance');
    if (modalBal) modalBal.innerText = String(balance);
}

window.openRewardModal = function openRewardModal() {
    updateRewardUI();
    if (DOM.rewardModal) DOM.rewardModal.classList.remove('hidden');
};

window.closeRewardModal = function closeRewardModal() {
    if (DOM.rewardModal) DOM.rewardModal.classList.add('hidden');
};

window.openRewardModalFromResult = function openRewardModalFromResult() {
    if (DOM.resultModal) DOM.resultModal.classList.add('hidden');
    openRewardModal();
};

// 輔助函式：數字轉國字
function convertToChinese(num) {
    const chinese = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    return (num >= 0 && num <= 10) ? chinese[num] : num.toString();
}

function getHistoryKey() {
    return MODES[currentMode].key;
}

// 雙軌排行演算法
function calculateRankInHistory(currentScore, timestamp) {
    const currentSeconds = parseFloat(currentScore);
    let history = [];

    try {
        const stored = localStorage.getItem(getHistoryKey());
        history = JSON.parse(stored);
        if (!Array.isArray(history)) history = [];
    } catch (e) {
        history = [];
    }

    const currentRecord = { score: currentSeconds, timestamp: timestamp };
    const cleanHistory = history.filter(item => item && typeof item === 'object' && !isNaN(parseFloat(item.score)));
    const allRecords = [...cleanHistory, currentRecord];

    const todayStart = new Date(timestamp).setHours(0, 0, 0, 0);
    const todayRecords = allRecords.filter(item => item.timestamp && item.timestamp >= todayStart);

    if (todayRecords.length === 0) todayRecords.push(currentRecord);
    todayRecords.sort((a, b) => parseFloat(a.score) - parseFloat(b.score));

    const todayRank = todayRecords.findIndex(item => item.timestamp === timestamp) + 1;
    const todayBest = parseFloat(todayRecords[0].score);

    let todayHtml = `<div style="background-color: rgba(56, 189, 248, 0.15); padding: 10px; border-radius: 10px; margin-bottom: 10px; border: 1px solid #38bdf8; color: #e0f2fe;">`;
    if (todayRank === 1) {
        todayHtml += `🏆 <strong>本日戰績：</strong><br>太厲害了！守住今天的冠軍寶座！`;
    } else {
        const diffToFirst = Math.max(0, Math.round(currentSeconds - todayBest));
        todayHtml += `🏆 <strong>本日第${convertToChinese(todayRank)}名：</strong><br>只要再快 ${diffToFirst} 秒<br>就可以達到第一名！`;
    }
    todayHtml += `</div>`;

    allRecords.sort((a, b) => parseFloat(a.score) - parseFloat(b.score));

    let historyHtml = `<div style="background-color: rgba(74, 222, 128, 0.15); padding: 10px; border-radius: 10px; border: 1px solid #4ade80; color: #dcfce7;">`;

    const isNewRecord = (allRecords[0].timestamp === timestamp);
    const historyRank = allRecords.findIndex(item => item.timestamp === timestamp) + 1;

    if (isNewRecord) {
        const oldBest = allRecords.length > 1 ? Math.round(parseFloat(allRecords[1].score)) : null;
        historyHtml += `📈 <strong>恭喜你刷新歷史紀錄 &lt;第一名&gt;</strong><br>`;
        historyHtml += oldBest !== null ? `(之前最佳成績為 ${oldBest} 秒)` : `(這是你的首戰紀錄喔！)`;
    } else if (historyRank <= 5) {
        const historyBest = Math.round(parseFloat(allRecords[0].score));
        historyHtml += `📈 <strong>歷史排行榜第${convertToChinese(historyRank)}名：</strong><br>你的最高紀錄為 ${historyBest} 秒！`;
    } else {
        historyHtml += `📈 <strong>歷史紀錄：</strong><br>快達到歷史排行榜囉！`;
    }
    historyHtml += `</div>`;

    return todayHtml + historyHtml;
}

// 12階情緒價值
function getPraiseMessage(rawSeconds) {
    const seconds = Math.round(parseFloat(rawSeconds));

    if (seconds < 60)  return "👑 好快！教教我！<br>你是怎麼練的呢?";
    if (seconds < 100) return "🌟 哇！太厲害了！<br>你的手眼協調真好！";
    if (seconds < 140) return "🌟 喔！不錯喔！<br>你的腦筋很靈活喔！";
    if (seconds < 200) return "🌟 哇！真快！<br>繼續練習！失智症將會遠離你！";
    if (seconds < 220) return "🌟 哇！不錯喔！<br>有進步喔！";
    if (seconds < 240) return "🌟 喔！蠻快的嘛！<br>再玩一次！你可以更快的！";
    if (seconds < 260) return "🌟 哇！終於完成了！<br>再來一場吧！";
    if (seconds < 280) return "🌟 哇！好強喔！<br>你的速度越來越快了！";
    if (seconds < 300) return "🌟 哇！真快！<br>持續練習，你就不會退化。";
    if (seconds < 350) return "🌟 哇！不錯喔！<br>再練習一次，你一定可以低於300秒的！";
    if (seconds < 400) return "🌟 強！你完成了！<br>再練習一次，你可以更快的！";

    return "🌟 不錯喔！再玩一次，<br>讓我們一定可以突破400秒！";
}

function shouldApplySmallFont(num) {
    const step = MODES[currentMode].step;
    if (step === 5 || step === 7) return true;
    return num >= 100;
}

// ==========================================
// 5. 提示翻牌揭曉 + 直式加法計算式
// ==========================================
function resetHintMask() {
    hintRevealed = false;
    if (DOM.hintBtn) {
        DOM.hintBtn.classList.add('hint-masked');
        DOM.hintBtn.classList.remove('hint-revealed');
    }
    if (DOM.hintNumber) {
        DOM.hintNumber.innerText = '提示';
        DOM.hintNumber.classList.add('hint-label-text');
        DOM.hintNumber.classList.remove('three-digit');
    }
}

window.revealHint = function revealHint() {
    unlockAudioOnGesture();
    resetWakeLockIdleTimer();

    if (!hintRevealed) {
        hintRevealed = true;
        if (DOM.hintBtn) {
            DOM.hintBtn.classList.remove('hint-masked');
            DOM.hintBtn.classList.add('hint-revealed');
        }
        if (DOM.hintNumber) {
            DOM.hintNumber.classList.remove('hint-label-text');
            DOM.hintNumber.innerText = currentTarget;
            if (shouldApplySmallFont(currentTarget)) {
                DOM.hintNumber.classList.add('three-digit');
            } else {
                DOM.hintNumber.classList.remove('three-digit');
            }
        }
    } else {
        resetHintMask();
    }
};

function updateVerticalCalc() {
    const step = MODES[currentMode].step;
    const augend = Math.max(0, currentTarget - step);
    const digits = String(currentTarget).length;
    const qMarks = '?'.repeat(digits);

    if (DOM.calcAugend) DOM.calcAugend.innerText = String(augend);
    if (DOM.calcAddend) DOM.calcAddend.innerText = String(step);
    if (DOM.calcAnswerMask) DOM.calcAnswerMask.innerText = qMarks;
}

function setCellNumber(cell, num) {
    cell.innerText = num;
    if (shouldApplySmallFont(num)) {
        cell.classList.add('three-digit');
    } else {
        cell.classList.remove('three-digit');
    }
}

function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
}

function saveScoreToLocal(score, timestamp) {
    let history = [];
    try {
        const stored = localStorage.getItem(getHistoryKey());
        history = JSON.parse(stored);
        if (!Array.isArray(history)) history = [];
    } catch (e) {
        history = [];
    }

    const d = new Date(timestamp);
    const dateString = `${d.getMonth() + 1}/${d.getDate()} ${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;

    history.unshift({ date: dateString, score: score, timestamp: timestamp });
    const ninetyDaysAgo = Date.now() - (90 * 24 * 60 * 60 * 1000);
    history = history.filter(item => item && item.timestamp && item.timestamp > ninetyDaysAgo);
    localStorage.setItem(getHistoryKey(), JSON.stringify(history));
}

// ==========================================
// 6. 殘局自動存檔與無縫接續
// ==========================================
function getElapsedMs() {
    if (gameActive && sessionStartTime !== null) {
        return accumulatedMs + (performance.now() - sessionStartTime);
    }
    return accumulatedMs;
}

function startTimerLoop() {
    clearInterval(timerInterval);
    sessionStartTime = performance.now();
    timerInterval = setInterval(updateTimer, 200);
}

function pauseTimerAndSave() {
    if (gameActive && sessionStartTime !== null) {
        accumulatedMs += (performance.now() - sessionStartTime);
        sessionStartTime = null;
    }
    clearInterval(timerInterval);
    saveGameState();
}

function saveGameState() {
    try {
        const step = MODES[currentMode].step;
        // 還沒開始按任何一格，或已經過關，就不必存殘局
        if (currentTarget <= step || currentTarget > step * TOTAL_CLICKS) {
            return;
        }
        const cellNodes = DOM.grid ? Array.from(DOM.grid.children) : [];
        if (cellNodes.length !== 25) return;

        const cells = cellNodes.map(node => ({
            val: parseInt(node.getAttribute('data-val'), 10),
            hidden: node.style.visibility === 'hidden'
        }));

        const payload = {
            mode: currentMode,
            currentTarget: currentTarget,
            accumulatedMs: getElapsedMs(),
            cells: cells,
            savedAt: Date.now()
        };
        localStorage.setItem(KEY_SAVED_STATE, JSON.stringify(payload));
    } catch (e) {}
}

function clearSavedGameState() {
    try {
        localStorage.removeItem(KEY_SAVED_STATE);
    } catch (e) {}
}

function showResumeBanner() {
    if (!DOM.resumeBanner) return;
    DOM.resumeBanner.classList.remove('hidden');
    setTimeout(() => {
        if (DOM.resumeBanner) DOM.resumeBanner.classList.add('hidden');
    }, 4000);
}

function createGridCell(val, isHidden) {
    const cell = document.createElement('div');
    cell.className = 'grid-cell';
    cell.setAttribute('data-val', val);
    if (isHidden) {
        cell.innerText = '';
        cell.style.visibility = 'hidden';
    } else {
        setCellNumber(cell, val);
    }
    cell.addEventListener('pointerdown', () => {
        unlockAudioOnGesture();
        resetWakeLockIdleTimer();
        handleCellClick(cell);
    });
    return cell;
}

function tryRestoreGameState() {
    try {
        const raw = localStorage.getItem(KEY_SAVED_STATE);
        if (!raw) return false;
        const state = JSON.parse(raw);
        if (!state || !MODES[state.mode] || !Array.isArray(state.cells) || state.cells.length !== 25) {
            clearSavedGameState();
            return false;
        }
        const step = MODES[state.mode].step;
        if (state.currentTarget <= step || state.currentTarget > step * TOTAL_CLICKS) {
            clearSavedGameState();
            return false;
        }

        currentRoundReported = false;
        currentMode = state.mode;
        saveMode(currentMode);
        currentTarget = state.currentTarget;
        accumulatedMs = Math.max(0, Number(state.accumulatedMs) || 0);
        sessionStartTime = null;
        gameActive = false; // 等使用者點下下一格再恢復計時，避免打開瞬間開始跑秒

        updateTimerDisplay(accumulatedMs);
        resetHintMask();
        updateVerticalCalc();

        DOM.grid.innerHTML = '';
        state.cells.forEach(item => {
            DOM.grid.appendChild(createGridCell(item.val, !!item.hidden));
        });

        updateDifficultyModal();
        showResumeBanner();
        return true;
    } catch (e) {
        clearSavedGameState();
        return false;
    }
}

// ==========================================
// 7. 遊戲核心運行邏輯
// ==========================================
function initGame() {
    clearSavedGameState();
    currentRoundReported = false;
    const step = MODES[currentMode].step;
    currentTarget = step * 1;
    accumulatedMs = 0;
    sessionStartTime = null;
    gameActive = false;
    clearInterval(timerInterval);
    updateTimerDisplay(0);
    resetHintMask();
    updateVerticalCalc();

    DOM.grid.innerHTML = '';

    const firstHalf = Array.from({ length: 25 }, (_, i) => step * (i + 1));
    shuffleArray(firstHalf);

    firstHalf.forEach(num => {
        DOM.grid.appendChild(createGridCell(num, false));
    });

    updateDifficultyModal();
}

function handleCellClick(cell) {
    if (cell.style.visibility === 'hidden') return;
    const currentVal = parseInt(cell.getAttribute('data-val'), 10);
    if (currentVal !== currentTarget) {
        if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
        cell.classList.add('wrong');
        setTimeout(() => cell.classList.remove('wrong'), 300);
        return;
    }

    const step = MODES[currentMode].step;
    if (navigator.vibrate) {
        if (currentTarget === step) {
            setTimeout(() => {
                if (navigator.vibrate) navigator.vibrate(20);
            }, 150);
        } else {
            navigator.vibrate(20);
        }
    }

    // 第一格點擊 或 接續殘局後點擊下一格：啟動計時
    if (!gameActive) {
        gameActive = true;
        startTimerLoop();
    }

    // 第一輪 → 替換成第二輪
    if (currentVal <= step * 25) {
        const nextVal = currentVal + step * 25;
        cell.setAttribute('data-val', nextVal);
        setCellNumber(cell, nextVal);
    } else {
        cell.innerText = '';
        cell.style.visibility = 'hidden';
    }

    const clicksDone = Math.round(currentVal / step);
    currentTarget += step;

    if (currentTarget > step * TOTAL_CLICKS) {
        endGame();
    } else {
        resetHintMask();
        updateVerticalCalc();
        saveGameState();
        triggerMilestonePraise(clicksDone);
    }
}

function updateTimerDisplay(ms) {
    if (DOM.timer) {
        DOM.timer.innerText = `⏱️ ${Math.floor(ms / 1000)} 秒`;
    }
}

function updateTimer() {
    updateTimerDisplay(getElapsedMs());
}

function endGame() {
    const finalMs = getElapsedMs();
    gameActive = false;
    sessionStartTime = null;
    clearInterval(timerInterval);
    clearSavedGameState();

    const finalTime = String(Math.floor(finalMs / 1000));
    const nowTimestamp = Date.now();

    if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 200]);

    // 累加動腦獎金
    const earned = MODES[currentMode].bonus;
    const newBalance = getRewardBalance() + earned;
    setRewardBalance(newBalance);

    if (DOM.rewardSummaryBox) {
        const upgradeTip = currentMode < 7
            ? `🔥 挑戰更高倍數（×7 倍數）每局可賺 <strong>70 元</strong>！`
            : `👑 太強了！您正在挑戰最高獎金難度（每局 <strong>70 元</strong>）！`;
        DOM.rewardSummaryBox.innerHTML =
            `🎉 本局獲得：<strong>+${earned} 元</strong><br>` +
            `💰 你已獲得 <strong>${newBalance} 元</strong>的獎金<br>` +
            `🏛️ 獎金由銀髮失智預防協會提供<br>` +
            upgradeTip;
    }

    DOM.rankMsg.innerHTML = calculateRankInHistory(finalTime, nowTimestamp);
    DOM.finalScore.innerText = `本次成績：${finalTime} 秒`;
    DOM.praiseMsg.innerHTML = getPraiseMessage(finalTime);

    DOM.resultModal.classList.remove('hidden');
    saveScoreToLocal(finalTime, nowTimestamp);
    playPraiseClip('complete');

    // 長輩機自動雲端同步 (不含任何銀行資料)
    if (!currentRoundReported) {
        currentRoundReported = true;
        reportElderPlayToCloud(finalTime, MODES[currentMode].label);
    }
}

// ==========================================
// 8. 難度選擇彈窗邏輯
// ==========================================
function updateDifficultyModal() {
    Object.keys(MODES).forEach(step => {
        const el = document.getElementById(`diff-x${step}`);
        if (el) {
            if (parseInt(step, 10) === currentMode) {
                el.classList.add('active');
            } else {
                el.classList.remove('active');
            }
        }
    });
}

window.openDifficultyModal = function openDifficultyModal() {
    updateDifficultyModal();
    const modal = document.getElementById('difficultyModal');
    if (modal) modal.classList.remove('hidden');
};

window.closeDifficultyModal = function closeDifficultyModal() {
    const modal = document.getElementById('difficultyModal');
    if (modal) modal.classList.add('hidden');
};

window.openSettingsModal = function openSettingsModal() {
    updateVoiceButtonUI();
    renderFamilyView();
    const modal = document.getElementById('settingsModal');
    if (modal) modal.classList.remove('hidden');
};

window.closeSettingsModal = function closeSettingsModal() {
    const modal = document.getElementById('settingsModal');
    if (modal) modal.classList.add('hidden');
};

// ==========================================
// 9. PWA 一鍵安裝機制 (獨立測試版鍵值)
// ==========================================
window.deferredPrompt = null;

function updatePWAInstallVisibility() {
    const isPWA = (window.matchMedia && (
                    window.matchMedia('(display-mode: standalone)').matches ||
                    window.matchMedia('(display-mode: fullscreen)').matches ||
                    window.matchMedia('(display-mode: minimal-ui)').matches
                )) ||
                window.navigator.standalone === true ||
                window.location.search.indexOf('source=pwa') !== -1 ||
                (document.referrer && document.referrer.indexOf('android-app://') === 0) ||
                localStorage.getItem(KEY_PWA_INSTALLED) === 'true';

    const btnHeader = document.getElementById('btn-header-install');
    if (isPWA) {
        document.documentElement.classList.add('is-pwa-standalone');
        if (btnHeader) btnHeader.classList.add('hidden');
    }
}

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.deferredPrompt = e;
    if (!window.matchMedia('(display-mode: standalone)').matches && !window.navigator.standalone) {
        localStorage.removeItem(KEY_PWA_INSTALLED);
        document.documentElement.classList.remove('is-pwa-standalone');
        const btnHeader = document.getElementById('btn-header-install');
        if (btnHeader) btnHeader.classList.remove('hidden');
    }
});

window.triggerPWAInstall = function triggerPWAInstall() {
    const ua = (navigator.userAgent || '').toLowerCase();
    const isIOS = /ipad|iphone|ipod/.test(ua) && !window.MSStream;

    if (window.deferredPrompt) {
        window.deferredPrompt.prompt();
        window.deferredPrompt.userChoice.then((choiceResult) => {
            if (choiceResult && choiceResult.outcome === 'accepted') {
                localStorage.setItem(KEY_PWA_INSTALLED, 'true');
                document.documentElement.classList.add('is-pwa-standalone');
                const btnHeader = document.getElementById('btn-header-install');
                if (btnHeader) btnHeader.classList.add('hidden');
            }
            window.deferredPrompt = null;
        });
        return;
    }

    if (isIOS) {
        const iosModal = document.getElementById('iosInstallModal');
        if (iosModal) iosModal.classList.remove('hidden');
        return;
    }

    const androidModal = document.getElementById('androidInstallGuideModal');
    if (androidModal) {
        androidModal.classList.remove('hidden');
    } else {
        alert('📲 請點擊瀏覽器右上角「⋮」➜ 選擇「安裝應用程式」或「加到主畫面」即可安裝「1到50測試版」！');
    }
};

window.addEventListener('appinstalled', () => {
    localStorage.setItem(KEY_PWA_INSTALLED, 'true');
    document.documentElement.classList.add('is-pwa-standalone');
    const btnHeader = document.getElementById('btn-header-install');
    if (btnHeader) btnHeader.classList.add('hidden');
    window.deferredPrompt = null;
});

updatePWAInstallVisibility();

// ==========================================
// 10. 建議反饋彈窗
// ==========================================
window.openFeedbackModal = function openFeedbackModal() {
    const modal = document.getElementById('feedbackModal');
    if (modal) modal.classList.remove('hidden');
};

window.closeFeedbackModal = function closeFeedbackModal() {
    const modal = document.getElementById('feedbackModal');
    if (modal) modal.classList.add('hidden');
};

window.submitFeedback = function submitFeedback() {
    const name = (document.getElementById('feedback-input-name').value || '').trim();
    const phone = (document.getElementById('feedback-input-phone').value || '').trim();
    const content = (document.getElementById('feedback-input-content').value || '').trim();

    if (!content) {
        alert('請先填寫您的寶貴建議事項喔！謝謝您！');
        return;
    }

    const btnSubmit = document.getElementById('btn-submit-feedback');
    if (btnSubmit) {
        btnSubmit.disabled = true;
        btnSubmit.textContent = '✉️ 正在送出中...';
    }

    try {
        const feedbackList = JSON.parse(localStorage.getItem(KEY_FEEDBACKS) || '[]');
        feedbackList.push({
            name: name || '熱心玩家',
            phone: phone || '未提供',
            content: content,
            time: new Date().toLocaleString('zh-TW')
        });
        localStorage.setItem(KEY_FEEDBACKS, JSON.stringify(feedbackList));

        if (GAS_API_URL) {
            const feedbackUrl = GAS_API_URL + (GAS_API_URL.includes('?') ? '&' : '?')
                + 'action=feedback'
                + '&name=' + encodeURIComponent(name || '熱心玩家')
                + '&phone=' + encodeURIComponent(phone || '未提供')
                + '&content=' + encodeURIComponent('[測試版] ' + content);

            fetch(feedbackUrl, { mode: 'no-cors' }).catch(() => {});
        }
    } catch (e) {}

    setTimeout(() => {
        alert('感謝您的寶貴建議！陳新昱已收到您的回饋，將持續優化遊戲體驗！');
        if (btnSubmit) {
            btnSubmit.disabled = false;
            btnSubmit.textContent = '✉️ 送出建議';
        }
        document.getElementById('feedback-input-content').value = '';
        closeFeedbackModal();
    }, 600);
};

// ==========================================
// 11. 歷史戰績、事件綁定與頁面生命週期
// ==========================================
window.restartGame = function restartGame() {
    if (DOM.resultModal) DOM.resultModal.classList.add('hidden');
    initGame();
};

window.openHistoryModal = function openHistoryModal() {
    let history = [];
    try {
        const stored = localStorage.getItem(getHistoryKey());
        history = JSON.parse(stored);
        if (!Array.isArray(history)) history = [];
    } catch (e) {
        history = [];
    }

    if (DOM.historyModeLabel) {
        DOM.historyModeLabel.textContent = `【${MODES[currentMode].label}】保留近 90 天的最佳紀錄`;
    }

    if (DOM.historyList) {
        DOM.historyList.innerHTML = history.length === 0
            ? '<p style="color: #94a3b8; text-align:center; padding: 20px; font-size: 16px;">目前尚無紀錄，趕快去挑戰一局吧！</p>'
            : history.map((item, i) => `
                <div style="display: flex; justify-content: space-between; padding: 10px 8px; border-bottom: 1px solid rgba(255,255,255,0.1); font-size: 16px;">
                    <span style="color: #cbd5e1;">第 ${history.length - i} 次 (${item.date || '未知'})</span>
                    <strong style="color: #ffcc02;">${Math.round(parseFloat(item.score))} 秒</strong>
                </div>
            `).join('');
    }
    if (DOM.historyModal) DOM.historyModal.classList.remove('hidden');
};

window.closeHistoryModal = function closeHistoryModal() {
    if (DOM.historyModal) DOM.historyModal.classList.add('hidden');
};

// 點擊難度選項：記憶難度、切換並重開局
Object.keys(MODES).forEach(step => {
    const el = document.getElementById(`diff-x${step}`);
    if (el) {
        el.addEventListener('click', (e) => {
            e.stopPropagation();
            currentMode = parseInt(step, 10);
            saveMode(currentMode);
            closeDifficultyModal();
            initGame();
        });
    }
});

const btnHistory = document.getElementById('historyBtn');
if (btnHistory) {
    btnHistory.onclick = () => openHistoryModal();
}

window.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal-overlay')) {
        e.target.classList.add('hidden');
    }
});

// 切換背景 / 關閉分頁時自動暫停計時並保存殘局
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
        pauseTimerAndSave();
        releaseScreenWakeLock();
    } else if (document.visibilityState === 'visible') {
        resetWakeLockIdleTimer();
    }
});
window.addEventListener('pagehide', () => {
    pauseTimerAndSave();
});

// 任何使用者觸碰都重置 5 分鐘螢幕常亮倒數並解鎖音訊
['pointerdown', 'touchstart', 'click'].forEach(evtName => {
    document.addEventListener(evtName, () => {
        unlockAudioOnGesture();
        resetWakeLockIdleTimer();
    }, { passive: true });
});

window.addEventListener('DOMContentLoaded', () => {
    try { localStorage.removeItem(STORAGE_PREFIX + 'reward_profile'); } catch (e) {}
    updatePWAInstallVisibility();
    initAudioSystem();
    updateRewardUI();

    currentMode = loadSavedMode();
    if (!tryRestoreGameState()) {
        initGame();
    }
    resetWakeLockIdleTimer();

    const ua = (navigator.userAgent || '').toLowerCase();
    const isLine = ua.includes('line');
    const lineGuide = document.getElementById('lineGuideModal');

    if (isLine) {
        if (!window.location.search.includes('openExternalBrowser=1')) {
            window.location.href += (window.location.href.includes('?') ? '&' : '?') + 'openExternalBrowser=1';
            return;
        }
        if (lineGuide) lineGuide.classList.remove('hidden');
    }

    // 雲端計數器 (測試版不重複灌水新訪客標記，僅讀取展示或獨立標記)
    const isNewUser = !localStorage.getItem(KEY_VISITED_FLAG);
    if (isNewUser) localStorage.setItem(KEY_VISITED_FLAG, 'true');

    const counterCbName = 'gasCounterCb_' + Math.floor(Math.random() * 1000000);
    window[counterCbName] = function(data) {
        delete window[counterCbName];
        const oldScript = document.getElementById(counterCbName);
        if (oldScript) oldScript.remove();
        updateCounters(data);
    };

    const counterScript = document.createElement('script');
    counterScript.id = counterCbName;
    counterScript.src = `${GAS_API_URL}?callback=${counterCbName}&t=${Date.now()}`;
    counterScript.onerror = function() {
        delete window[counterCbName];
        counterScript.remove();
        fetch(GAS_API_URL)
            .then(res => res.json())
            .then(updateCounters)
            .catch(err => console.error('後端計數連線失敗:', err));
    };
    document.body.appendChild(counterScript);
});

function updateCounters(data) {
    if (!data) return;
    const plays = (data.totalPlays !== undefined) ? data.totalPlays : (data.plays !== undefined ? data.plays : null);
    const visitors = (data.totalVisitors !== undefined) ? data.totalVisitors : (data.visitors !== undefined ? data.visitors : null);

    if (plays !== null) {
        const el = document.getElementById('totalPlays');
        if (el) el.innerText = plays;
    }
    if (visitors !== null) {
        const el = document.getElementById('totalVisitors');
        if (el) el.innerText = visitors;
    }
}

// ==========================================
// 12. 家庭守護與長輩動態模組 (獨立鍵值)
// ==========================================
function getFamilyConfig() {
    try {
        const data = localStorage.getItem(FAMILY_STORAGE_KEY);
        return data ? JSON.parse(data) : null;
    } catch (e) {
        return null;
    }
}

window.saveFamilyConfig = function saveFamilyConfig() {
    const emailInput = document.getElementById('familyInputEmail');
    const email = emailInput ? emailInput.value.trim().toLowerCase() : '';
    const roleRadio = document.querySelector('input[name="familyRole"]:checked');
    const role = roleRadio ? roleRadio.value : '';

    if (!email || !email.includes('@')) {
        alert('請輸入正確的 Gmail 信箱格式！');
        if (emailInput) emailInput.focus();
        return;
    }

    if (!role) {
        alert('請選擇這台手機的使用者角色（爸爸 / 媽媽 / 晚輩）！');
        return;
    }

    const config = {
        email: email,
        role: role,
        name: role === 'father' ? '爸爸' : (role === 'mother' ? '媽媽' : '晚輩'),
        updatedAt: Date.now()
    };

    localStorage.setItem(FAMILY_STORAGE_KEY, JSON.stringify(config));
    alert(`🎉 綁定成功！\n身分：${config.name}\n信箱：${config.email}`);
    renderFamilyView();
};

window.cancelFamilyForm = function cancelFamilyForm() {
    renderFamilyView();
};

window.showFamilyConfigForm = function showFamilyConfigForm() {
    const config = getFamilyConfig();
    const formView = document.getElementById('familyFormView');
    const elderView = document.getElementById('familyElderView');
    const dashView = document.getElementById('familyDashboardView');
    const btnCancel = document.getElementById('btnCancelFamilyForm');

    if (formView) formView.classList.remove('hidden');
    if (elderView) elderView.classList.add('hidden');
    if (dashView) dashView.classList.add('hidden');

    if (config) {
        const emailInput = document.getElementById('familyInputEmail');
        if (emailInput) emailInput.value = config.email || '';
        const radio = document.querySelector(`input[name="familyRole"][value="${config.role}"]`);
        if (radio) radio.checked = true;
        if (btnCancel) btnCancel.classList.remove('hidden');
    } else {
        if (btnCancel) btnCancel.classList.add('hidden');
    }
};

function renderFamilyView() {
    const config = getFamilyConfig();
    const formView = document.getElementById('familyFormView');
    const elderView = document.getElementById('familyElderView');
    const dashView = document.getElementById('familyDashboardView');

    if (!formView || !elderView || !dashView) return;

    if (!config) {
        formView.classList.remove('hidden');
        elderView.classList.add('hidden');
        dashView.classList.add('hidden');
        const btnCancel = document.getElementById('btnCancelFamilyForm');
        if (btnCancel) btnCancel.classList.add('hidden');
    } else if (config.role === 'father' || config.role === 'mother') {
        formView.classList.add('hidden');
        elderView.classList.remove('hidden');
        dashView.classList.add('hidden');

        const avatarIcon = document.getElementById('elderAvatarIcon');
        const roleTitle = document.getElementById('elderRoleTitle');
        const boundEmail = document.getElementById('elderBoundEmail');

        if (avatarIcon) avatarIcon.innerText = config.role === 'father' ? '👨' : '👩';
        if (roleTitle) roleTitle.innerText = `${config.name}的手機 (訓練模式)`;
        if (boundEmail) boundEmail.innerText = config.email;
    } else {
        formView.classList.add('hidden');
        elderView.classList.add('hidden');
        dashView.classList.remove('hidden');

        const dashEmail = document.getElementById('dashFamilyEmail');
        if (dashEmail) dashEmail.innerText = config.email;

        fetchFamilyStatus(false);
    }
}

window.fetchFamilyStatus = function fetchFamilyStatus(isManual) {
    const container = document.getElementById('eldersCardsContainer');
    if (!container) return;

    const config = getFamilyConfig();
    if (!config || !config.email) return;

    container.innerHTML = isManual
        ? '<div class="family-loading">正在同步最新動態... ⏳</div>'
        : '<div class="family-loading">載入長輩動態中... ⏳</div>';

    let isCompleted = false;
    const callbackName = 'gasFamilyCb_' + Math.floor(Math.random() * 1000000);

    const timer = setTimeout(() => {
        if (!isCompleted) {
            isCompleted = true;
            delete window[callbackName];
            const oldScript = document.getElementById(callbackName);
            if (oldScript) oldScript.remove();
            container.innerHTML = `<div class="family-loading" style="color:#fbbf24;">⚠️ 連線稍慢或逾時，請點下方按鈕重新整理</div>`;
        }
    }, 8000);

    window[callbackName] = function(data) {
        if (isCompleted) return;
        isCompleted = true;
        clearTimeout(timer);
        delete window[callbackName];
        const oldScript = document.getElementById(callbackName);
        if (oldScript) oldScript.remove();

        if (data && data.status === 'success' && Array.isArray(data.elders)) {
            renderEldersCards(data.elders);
        } else {
            container.innerHTML = `<div class="family-loading" style="color:#f87171;">⚠️ 尚無長輩遊玩數據或連線異常</div>`;
        }
    };

    const script = document.createElement('script');
    script.id = callbackName;
    script.src = `${GAS_API_URL}?action=get_family_status&email=${encodeURIComponent(config.email)}&callback=${callbackName}&t=${Date.now()}`;
    script.onerror = function() {
        if (isCompleted) return;
        fetch(`${GAS_API_URL}?action=get_family_status&email=${encodeURIComponent(config.email)}&t=${Date.now()}`)
            .then(res => res.json())
            .then(data => {
                if (isCompleted) return;
                isCompleted = true;
                clearTimeout(timer);
                delete window[callbackName];
                script.remove();
                if (data && data.status === 'success' && Array.isArray(data.elders)) {
                    renderEldersCards(data.elders);
                } else {
                    renderEldersCards([
                        { role: 'father', name: '爸爸', todayPlays: 0, bestScore: null, lastPlayTime: '尚無紀錄', streakDays: 0 },
                        { role: 'mother', name: '媽媽', todayPlays: 0, bestScore: null, lastPlayTime: '尚無紀錄', streakDays: 0 }
                    ]);
                }
            })
            .catch(() => {
                if (isCompleted) return;
                isCompleted = true;
                clearTimeout(timer);
                delete window[callbackName];
                script.remove();
                renderEldersCards([
                    { role: 'father', name: '爸爸', todayPlays: 0, bestScore: null, lastPlayTime: '尚無紀錄', streakDays: 0 },
                    { role: 'mother', name: '媽媽', todayPlays: 0, bestScore: null, lastPlayTime: '尚無紀錄', streakDays: 0 }
                ]);
            });
    };
    document.body.appendChild(script);
};

function renderEldersCards(elders) {
    const container = document.getElementById('eldersCardsContainer');
    if (!container) return;

    if (!elders || elders.length === 0) {
        container.innerHTML = `<div class="family-loading">尚未有長輩遊玩數據</div>`;
        return;
    }

    let html = '';
    elders.forEach(elder => {
        const isFather = elder.role === 'father';
        const emoji = isFather ? '👨' : '👩';
        const playedToday = elder.todayPlays > 0;
        const cardClass = playedToday ? 'elder-dash-card card-active' : 'elder-dash-card card-warning';

        const badgeHtml = playedToday
            ? `<span class="elder-status-badge badge-success">🟢 今日已動腦 (${elder.todayPlays}次)</span>`
            : `<span class="elder-status-badge badge-warning">🔴 今日尚未遊玩</span>`;

        let lastPlayStr = '尚無紀錄';
        if (elder.lastPlayTime && elder.lastPlayTime !== '尚無紀錄') {
            const raw = elder.lastPlayTime.toString();
            if (raw.includes('(') && raw.includes(')')) {
                lastPlayStr = raw;
            } else {
                const parsed = new Date(raw);
                if (!isNaN(parsed.getTime())) {
                    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
                    const yyyy = parsed.getFullYear();
                    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
                    const dd = String(parsed.getDate()).padStart(2, '0');
                    const w = weekdays[parsed.getDay()];
                    const hh = String(parsed.getHours()).padStart(2, '0');
                    const min = String(parsed.getMinutes()).padStart(2, '0');
                    lastPlayStr = `${yyyy}/${mm}/${dd} (${w}) ${hh}:${min}`;
                } else {
                    lastPlayStr = raw;
                }
            }
        }
        const bestScoreStr = elder.bestScore ? `${parseFloat(elder.bestScore).toFixed(2)} 秒` : '尚未挑戰';
        const streakStr = elder.streakDays > 0 ? `連續 ${elder.streakDays} 天 🔥` : '今日待開局';

        html += `
            <div class="${cardClass}">
                <div class="elder-card-header">
                    <div class="elder-name-group">
                        <span class="elder-name-emoji">${emoji}</span>
                        <span class="elder-name-text">${elder.name}</span>
                    </div>
                    ${badgeHtml}
                </div>
                <div class="elder-stats-grid">
                    <div class="stat-box-item">
                        <div>今日最佳成績</div>
                        <div class="stat-box-val highlight">${bestScoreStr}</div>
                    </div>
                    <div class="stat-box-item">
                        <div>連續挑戰天數</div>
                        <div class="stat-box-val">${streakStr}</div>
                    </div>
                    <div class="stat-box-item" style="grid-column: span 2;">
                        <div>最後挑戰時間：<strong style="color:#e2e8f0;">${lastPlayStr}</strong></div>
                    </div>
                </div>
                <div class="elder-card-actions">
                    <button type="button" class="btn-line-care" onclick="sendLineCare('${elder.role}', '${elder.name}', ${elder.todayPlays}, '${bestScoreStr}')">
                        <span>💬 LINE 關心${elder.name}</span>
                    </button>
                </div>
            </div>
        `;
    });

    container.innerHTML = html;
}

window.sendLineCare = function sendLineCare(role, name, todayPlays, bestScore) {
    let message = '';
    if (todayPlays > 0) {
        message = `${name}～我看到您今天已經玩了 ${todayPlays} 次 1到50測試版 健腦遊戲，最佳成績 ${bestScore}，太厲害了！繼續保持天天動動腦喔！❤️`;
    } else {
        message = `${name}～今天還沒玩 1到50測試版 延緩失智動動腦遊戲喔！有空時記得打開玩個 2 局，活化大腦放鬆一下～🌟 遊戲網址：https://pod0987183520.github.io/1to50/test/`;
    }

    const lineUrl = `https://line.me/R/msg/text/?${encodeURIComponent(message)}`;
    if (navigator.share) {
        navigator.share({
            title: `關心${name}健腦動態`,
            text: message
        }).catch(() => {
            window.open(lineUrl, '_blank');
        });
    } else {
        window.open(lineUrl, '_blank');
    }
};

function reportElderPlayToCloud(score, modeLabel) {
    const config = getFamilyConfig();
    if (!config || (config.role !== 'father' && config.role !== 'mother')) {
        return;
    }

    const roundId = 'rnd_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    const payload = {
        action: 'report_play',
        email: config.email,
        role: config.role,
        name: config.name,
        score: score,
        mode: modeLabel,
        round_id: roundId,
        t: Date.now()
    };

    const query = Object.keys(payload)
        .map(k => `${encodeURIComponent(k)}=${encodeURIComponent(payload[k])}`)
        .join('&');

    const beacon = new Image();
    beacon.src = `${GAS_API_URL}?${query}`;
}
