// The transaction reads the latest committed list even when another tab's
// localStorage cache has not caught up. The original key remains a local copy.
function openTaskDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('daymark', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('lists');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
    });
}

async function taskTransaction(action, signal) {
    const database = await openTaskDatabase();
    try {
        return await new Promise((resolve, reject) => {
            const transaction = database.transaction('lists', 'readwrite');
            const lists = transaction.objectStore('lists');
            const read = lists.get(taskStorageKey);
            let result;
            let failure;
            function stop(error) {
                failure = error;
                transaction.abort();
            }
            transaction.onabort = () => reject(failure || transaction.error);
            transaction.oncomplete = () => resolve(result);

            read.onsuccess = () => {
                try {
                    if (signal?.aborted) throw new DOMException('Dialog closed', 'AbortError');
                    // Import localStorage only on first use. Backups keep their original keys.
                    const initial = read.result ?? localStorage.getItem(taskStorageKey);
                    let next = initial;
                    result = action({
                        getItem(key) {
                            return key === taskStorageKey ? next : localStorage.getItem(key);
                        },
                        setItem(key, value) {
                            if (key === taskStorageKey) next = value;
                            else localStorage.setItem(key, value);
                        }
                    });
                    if (next === null || next === read.result) return;
                    const write = lists.put(next, taskStorageKey);
                    if (next !== initial) {
                        write.onsuccess = () => {
                            try {
                                // Keep a compatible snapshot and notify other tabs. A failed
                                // snapshot write aborts the change so the user can retry it.
                                localStorage.setItem(taskStorageKey, next);
                            } catch (error) {
                                stop(error);
                            }
                        };
                    }
                } catch (error) {
                    stop(error);
                }
            };
        });
    } finally {
        database.close();
    }
}
