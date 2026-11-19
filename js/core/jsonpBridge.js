import { LIMITS, STEAM } from '../config.js';

const ALLOWED_BASE = STEAM.apiBase + '/';

export class BridgeError extends Error {
  constructor(code) {
    super(code);
    this.name = 'BridgeError';
    this.code = code;
  }
}

/**
 * Мост к изолированному iframe (jsonp-sandbox.html).
 * JSONP-скрипт Valve выполняется в sandbox-iframe с opaque origin,
 * поэтому не имеет доступа к DOM и localStorage приложения.
 */
export class JsonpBridge {
  constructor(frame) {
    this.frame = frame;
    this.pending = new Map();
    this.sequence = 0;
    this.ready = false;
    this.destroyed = false;
    this.readyPromise = new Promise((resolve) => {
      this.resolveReady = resolve;
    });
    this.onMessage = this.handleMessage.bind(this);
    this.onFrameLoad = this.handleFrameLoad.bind(this);
    window.addEventListener('message', this.onMessage);
    frame?.addEventListener('load', this.onFrameLoad);
  }

  /**
   * iframe мог отправить ready до того, как мы повесили обработчик.
   * Поэтому после загрузки и перед каждым ожиданием просим его представиться снова.
   */
  ping() {
    if (this.destroyed || !this.frame?.contentWindow) return;
    try {
      this.frame.contentWindow.postMessage({ type: 'ping' }, '*');
    } catch {
      /* ignore */
    }
  }

  handleFrameLoad() {
    this.ready = false;
    this.ping();
  }

  handleMessage(event) {
    if (!this.frame || event.source !== this.frame.contentWindow) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;

    if (data.type === 'ready') {
      this.ready = true;
      this.resolveReady?.(true);
      return;
    }

    if (data.type !== 'response' || typeof data.id !== 'string') return;
    const entry = this.pending.get(data.id);
    if (!entry) return;
    this.pending.delete(data.id);
    clearTimeout(entry.timer);
    if (data.ok) {
      entry.resolve(data.data);
    } else {
      entry.reject(new BridgeError(data.error?.code || 'unknown'));
    }
  }

  waitReady() {
    if (this.ready) return Promise.resolve(true);
    const timeout = new Promise((_, reject) => {
      window.setTimeout(
        () => reject(new BridgeError('bridge-timeout')),
        LIMITS.bridgeReadyTimeout,
      );
    });
    this.ping();
    return Promise.race([this.readyPromise, timeout]);
  }

  async request(url, params, timeoutMs = LIMITS.jsonpTimeout) {
    if (this.destroyed) throw new BridgeError('bridge-destroyed');
    if (typeof url !== 'string' || !url.startsWith(ALLOWED_BASE)) {
      throw new BridgeError('bad-url');
    }
    await this.waitReady();
    const id = 'r' + ++this.sequence;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new BridgeError('timeout'));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.frame.contentWindow.postMessage(
          { type: 'request', id, url, params: params || {} },
          '*',
        );
      } catch {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(new BridgeError('bridge-post-failed'));
      }
    });
  }

  rejectAll(code) {
    for (const [, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.reject(new BridgeError(code));
    }
    this.pending.clear();
  }

  destroy() {
    this.destroyed = true;
    this.rejectAll('bridge-destroyed');
    window.removeEventListener('message', this.onMessage);
    this.frame?.removeEventListener('load', this.onFrameLoad);
  }
}
