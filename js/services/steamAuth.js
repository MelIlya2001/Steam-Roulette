import { STEAM } from '../config.js';
import { clearAuthState, setAuthState, takeAuthState } from '../core/storage.js';

const AUTH_TTL = 15 * 60 * 1000;

function randomState() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function isFileProtocol() {
  return location.protocol === 'file:';
}

export function beginSteamLogin() {
  if (isFileProtocol()) throw new Error('file-protocol');
  const state = randomState();
  const returnUrl = new URL(location.href);
  returnUrl.search = '';
  returnUrl.hash = '';
  returnUrl.searchParams.set('steam_auth', '1');
  returnUrl.searchParams.set('state', state);
  const returnTo = returnUrl.toString();
  const realm = new URL('./', returnTo).toString();

  setAuthState({ state, createdAt: Date.now() });

  const params = new URLSearchParams({
    'openid.ns': STEAM.openIdNs,
    'openid.mode': 'checkid_setup',
    'openid.return_to': returnTo,
    'openid.realm': realm,
    'openid.identity': STEAM.identifierSelect,
    'openid.claimed_id': STEAM.identifierSelect,
  });
  return STEAM.openIdEndpoint + '?' + params.toString();
}

export function goToSteamLogin() {
  location.assign(beginSteamLogin());
}

function fail(reason) {
  return { status: 'error', reason };
}

export function parseSteamLoginReturn() {
  const params = new URLSearchParams(location.search);
  if (!params.has('steam_auth') && !params.has('openid.mode')) return null;

  const authState = takeAuthState();
  const expectedState = authState?.state;
  const state = params.get('state') || '';
  const createdAt = Number(authState?.createdAt) || 0;

  if (!expectedState || state !== expectedState) return fail('state');
  if (!createdAt || Date.now() - createdAt > AUTH_TTL) return fail('expired');

  const mode = params.get('openid.mode');
  if (mode === 'cancel') return { status: 'cancelled' };
  if (mode !== 'id_res') return fail('mode');

  const endpoint = params.get('openid.op_endpoint') || '';
  try {
    const endpointUrl = new URL(endpoint);
    if (endpointUrl.protocol !== 'https:' || endpointUrl.hostname !== 'steamcommunity.com') {
      return fail('endpoint');
    }
  } catch {
    return fail('endpoint');
  }

  const claimedId = params.get('openid.claimed_id') || '';
  const match = claimedId.match(/^https:\/\/steamcommunity\.com\/openid\/id\/(7656119\d{10})$/);
  if (!match) return fail('claimed-id');

  return {
    status: 'success',
    steamid: match[1],
    /** Подпись OpenID проверяется только сервером. Без сервера это идентификатор для удобства. */
    verified: false,
  };
}

export function cleanAuthQuery() {
  const url = new URL(location.href);
  const keys = [];
  for (const key of url.searchParams.keys()) {
    if (key === 'steam_auth' || key === 'state' || key.startsWith('openid.')) keys.push(key);
  }
  if (keys.length === 0) return;
  for (const key of keys) url.searchParams.delete(key);
  history.replaceState(null, '', url.pathname + (url.search ? url.search : '') + url.hash);
}

export function parseManualSteamId(input) {
  const value = String(input || '').trim();
  if (!value) return { error: 'empty' };
  if (STEAM.steamIdPattern.test(value)) return { steamid: value };

  try {
    const url = new URL(value.startsWith('http') ? value : 'https://' + value);
    if (!/(^|\.)steamcommunity\.com$/i.test(url.hostname)) return { error: 'format' };
    const match = url.pathname.match(/^\/profiles\/(7656119\d{10})\/?$/);
    if (match) return { steamid: match[1] };
    if (/^\/id\//.test(url.pathname)) return { error: 'vanity' };
  } catch {
    /* ignore */
  }

  return { error: 'format' };
}

export function logoutLocalState() {
  clearAuthState();
}
