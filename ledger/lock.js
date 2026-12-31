// A simple app lock using the phone's own fingerprint, face or PIN. It hides the app; it does not encrypt entries.
// The setting belongs to one device and is never synced.
const Lock = (() => {
  const KEY = 'studio-ledger-lock', rnd = () => crypto.getRandomValues(new Uint8Array(32));
  const enc = b => btoa(String.fromCharCode(...new Uint8Array(b))), dec = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const id = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  const on = () => !!id();
  const off = () => { try { localStorage.removeItem(KEY); } catch {} };
  const supported = async () => { try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } };
  async function check() {
    const c = await navigator.credentials.get({publicKey: {challenge: rnd(), allowCredentials: [{type: 'public-key', id: dec(id()), transports: ['internal']}], userVerification: 'required', timeout: 60000}});
    return !!c && c.type === 'public-key' && !!(new Uint8Array(c.response.authenticatorData)[32] & 4);
  }
  async function enrol() {
    const c = await navigator.credentials.create({publicKey: {challenge: rnd(), rp: {name: 'Studio ledger'}, user: {id: rnd(), name: 'Studio ledger lock', displayName: 'Studio ledger lock'},
      pubKeyCredParams: [{type: 'public-key', alg: -7}, {type: 'public-key', alg: -257}], authenticatorSelection: {authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged'}, timeout: 60000}});
    if (!c) return false;
    localStorage.setItem(KEY, enc(c.rawId)); return true;
  }
  return {on, off, supported, check, enrol};
})();
