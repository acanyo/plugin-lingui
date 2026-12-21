if (typeof globalThis.ResizeObserver === 'undefined') {
  class ResizeObserverStub implements ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverStub
}

if (typeof globalThis.localStorage?.getItem !== 'function') {
  const stores = new WeakMap<Storage, Map<string, string>>()
  const getStore = (target: Storage) => {
    let store = stores.get(target)
    if (!store) {
      store = new Map<string, string>()
      stores.set(target, store)
    }
    return store
  }

  class MemoryStorage implements Storage {
    get length(): number {
      return getStore(this).size
    }
    clear() {
      getStore(this).clear()
    }
    getItem(key: string) {
      const store = getStore(this)
      return store.has(key) ? store.get(key)! : null
    }
    key(index: number) {
      return [...getStore(this).keys()][index] ?? null
    }
    removeItem(key: string) {
      getStore(this).delete(key)
    }
    setItem(key: string, value: string) {
      getStore(this).set(String(key), String(value))
    }
  }

  const StorageCtor = typeof globalThis.Storage === 'function' ? globalThis.Storage : MemoryStorage
  if (typeof globalThis.Storage === 'function') {
    Object.defineProperties(StorageCtor.prototype, {
      length: {
        configurable: true,
        get() {
          return getStore(this).size
        },
      },
      clear: {
        configurable: true,
        writable: true,
        value: MemoryStorage.prototype.clear,
      },
      getItem: {
        configurable: true,
        writable: true,
        value: MemoryStorage.prototype.getItem,
      },
      key: {
        configurable: true,
        writable: true,
        value: MemoryStorage.prototype.key,
      },
      removeItem: {
        configurable: true,
        writable: true,
        value: MemoryStorage.prototype.removeItem,
      },
      setItem: {
        configurable: true,
        writable: true,
        value: MemoryStorage.prototype.setItem,
      },
    })
  } else {
    Object.defineProperty(globalThis, 'Storage', {
      value: MemoryStorage,
      configurable: true,
      writable: true,
    })
  }

  const storage = Object.create(StorageCtor.prototype) as Storage
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  })
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'localStorage', {
      value: storage,
      configurable: true,
      writable: true,
    })
  }
}
