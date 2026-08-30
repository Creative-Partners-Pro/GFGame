/**
 * Gravity Falls - Supabase Integration Module
 * Handles cloud sync for tasks, map presets, cart presets, and live game states.
 * Fallbacks seamlessly to localStorage if Supabase is not configured or offline.
 */

const SUPABASE_STORAGE_KEYS = {
    URL: 'gf_supabase_url',
    KEY: 'gf_supabase_key'
};

let supabaseClient = null;

function getSupabaseConfig() {
    return {
        url: localStorage.getItem(SUPABASE_STORAGE_KEYS.URL) || '',
        key: localStorage.getItem(SUPABASE_STORAGE_KEYS.KEY) || ''
    };
}

function saveSupabaseConfig(url, key) {
    localStorage.setItem(SUPABASE_STORAGE_KEYS.URL, url.trim());
    localStorage.setItem(SUPABASE_STORAGE_KEYS.KEY, key.trim());
    initSupabase();
}

function initSupabase() {
    const config = getSupabaseConfig();
    if (config.url && config.key && window.supabase) {
        try {
            supabaseClient = window.supabase.createClient(config.url, config.key);
            console.log('✅ Supabase успешно инициализирован.');
            return true;
        } catch (e) {
            console.error('❌ Ошибка инициализации Supabase:', e);
            supabaseClient = null;
        }
    } else {
        supabaseClient = null;
    }
    return false;
}

// Auto-initialize on load
document.addEventListener('DOMContentLoaded', () => {
    initSupabase();
});

// --- API ФУНКЦИИ ---

/**
 * Синхронизация заданий библиотеки
 */
async function cloudSyncTasks(tasks) {
    if (!supabaseClient) return false;
    try {
        const { error } = await supabaseClient
            .from('gf_tasks')
            .upsert(tasks.map(t => ({ id: t.id, data: t })));
        if (error) throw error;
        return true;
    } catch (e) {
        console.warn('Облачная синхронизация заданий не удалась:', e.message || e);
        return false;
    }
}

async function cloudFetchTasks() {
    if (!supabaseClient) return null;
    try {
        const { data, error } = await supabaseClient
            .from('gf_tasks')
            .select('*');
        if (error) throw error;
        return data ? data.map(item => item.data || item) : [];
    } catch (e) {
        console.warn('Не удалось загрузить задания из облака:', e.message || e);
        return null;
    }
}

/**
 * Синхронизация пресетов карт
 */
async function cloudSyncMapPresets(presets) {
    if (!supabaseClient) return false;
    try {
        const { error } = await supabaseClient
            .from('gf_map_presets')
            .upsert(presets.map(p => ({ name: p.name, layout: p.layout })));
        if (error) throw error;
        return true;
    } catch (e) {
        console.warn('Облачная синхронизация пресетов карт не удалась:', e.message || e);
        return false;
    }
}

async function cloudFetchMapPresets() {
    if (!supabaseClient) return null;
    try {
        const { data, error } = await supabaseClient
            .from('gf_map_presets')
            .select('*');
        if (error) throw error;
        return data ? data.map(item => ({ name: item.name, layout: item.layout })) : [];
    } catch (e) {
        console.warn('Не удалось загрузить пресеты карт из облака:', e.message || e);
        return null;
    }
}

/**
 * Синхронизация состояния игры
 */
async function cloudSaveGameState(roomId, gameState, cellsData) {
    if (!supabaseClient) return false;
    try {
        const { error } = await supabaseClient
            .from('gf_game_rooms')
            .upsert([{ id: roomId, game_state: gameState, cells_data: cellsData, updated_at: new Date() }]);
        if (error) throw error;
        return true;
    } catch (e) {
        console.warn('Ошибка сохранения состояния игры в облако:', e.message || e);
        return false;
    }
}

async function cloudSubscribeRoom(roomId, onUpdate) {
    if (!supabaseClient) return null;
    return supabaseClient
        .channel(`room:${roomId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'gf_game_rooms', filter: `id=eq.${roomId}` }, payload => {
            if (payload.new) {
                onUpdate(payload.new);
            }
        })
        .subscribe();
}

/**
 * Модальное окно настроек Supabase
 */
function openSupabaseSettingsModal() {
    let modal = document.getElementById('modal-supabase-config');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-supabase-config';
        modal.className = 'fixed inset-0 bg-black/80 z-[250] flex items-center justify-center backdrop-blur-sm';
        modal.innerHTML = `
            <div class="bg-gray-800 border-2 border-emerald-500 rounded-xl w-full max-w-md p-6 shadow-2xl relative">
                <div class="flex justify-between items-center mb-4 border-b border-gray-700 pb-2">
                    <h2 class="text-xl text-emerald-400 font-bold flex items-center gap-2">
                        <i class="fa-solid fa-bolt"></i> Настройка Supabase
                    </h2>
                    <button onclick="document.getElementById('modal-supabase-config').classList.add('hidden')" class="text-gray-400 hover:text-white">
                        <i class="fa-solid fa-times text-xl"></i>
                    </button>
                </div>
                <p class="text-xs text-gray-300 mb-4 leading-relaxed">
                    Вставьте ваши <b>Project URL</b> и <b>Anon API Key</b> из панели управления Supabase для синхронизации карт, заданий и ходов онлайн.
                </p>
                <div class="space-y-4">
                    <div>
                        <label class="block text-xs text-gray-400 mb-1 font-bold">Project URL:</label>
                        <input type="text" id="sb-input-url" placeholder="https://xxxx.supabase.co" class="w-full bg-gray-900 border border-gray-600 rounded p-2 text-white text-sm outline-none focus:border-emerald-500">
                    </div>
                    <div>
                        <label class="block text-xs text-gray-400 mb-1 font-bold">Anon API Key:</label>
                        <input type="password" id="sb-input-key" placeholder="eyJhbGciOiJIUzI1NiIsInR5..." class="w-full bg-gray-900 border border-gray-600 rounded p-2 text-white text-sm outline-none focus:border-emerald-500">
                    </div>
                    <div id="sb-status-msg" class="text-xs font-bold text-center min-h-[1.5rem]"></div>
                    <div class="flex gap-2 pt-2">
                        <button onclick="saveSupabaseUIConfig()" class="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 rounded-lg shadow transition">Сохранить</button>
                        <button onclick="clearSupabaseUIConfig()" class="bg-red-900/60 hover:bg-red-800 text-red-200 px-3 py-2 rounded-lg font-bold text-xs">Сбросить</button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }

    const cfg = getSupabaseConfig();
    document.getElementById('sb-input-url').value = cfg.url;
    document.getElementById('sb-input-key').value = cfg.key;
    const statusEl = document.getElementById('sb-status-msg');
    if (supabaseClient) {
        statusEl.className = 'text-xs font-bold text-center text-emerald-400';
        statusEl.innerText = '● Облако подключено';
    } else if (cfg.url || cfg.key) {
        statusEl.className = 'text-xs font-bold text-center text-red-400';
        statusEl.innerText = '● Ошибка подключения к Supabase';
    } else {
        statusEl.className = 'text-xs font-bold text-center text-gray-400';
        statusEl.innerText = 'Облако не подключено (работает локальный режим)';
    }

    modal.classList.remove('hidden');
}

function saveSupabaseUIConfig() {
    const url = document.getElementById('sb-input-url').value;
    const key = document.getElementById('sb-input-key').value;
    saveSupabaseConfig(url, key);
    const statusEl = document.getElementById('sb-status-msg');
    if (supabaseClient) {
        statusEl.className = 'text-xs font-bold text-center text-emerald-400';
        statusEl.innerText = '✅ Успешно подключено!';
        setTimeout(() => {
            document.getElementById('modal-supabase-config').classList.add('hidden');
        }, 1000);
    } else {
        statusEl.className = 'text-xs font-bold text-center text-red-400';
        statusEl.innerText = '❌ Не удалось подключиться. Проверьте параметры.';
    }
}

function clearSupabaseUIConfig() {
    saveSupabaseConfig('', '');
    document.getElementById('sb-input-url').value = '';
    document.getElementById('sb-input-key').value = '';
    const statusEl = document.getElementById('sb-status-msg');
    statusEl.className = 'text-xs font-bold text-center text-gray-400';
    statusEl.innerText = 'Настройки сброшены.';
}
