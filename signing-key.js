// Makes the key that signs the Android app, in the owner's browser. It is only copied, never shown, stored or sent.
const status = document.getElementById('status');
let pem;

document.getElementById('make').addEventListener('click', async () => {
  try {
    if (!pem) {
      const { privateKey } = await crypto.subtle.generateKey(
        { name: 'RSASSA-PKCS1-v1_5', modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'],
      );
      const bytes = new Uint8Array(await crypto.subtle.exportKey('pkcs8', privateKey));
      const text = btoa(String.fromCharCode(...bytes)).match(/.{1,64}/g).join('\n');
      pem = `-----BEGIN PRIVATE KEY-----\n${text}\n-----END PRIVATE KEY-----\n`;
    }
    await navigator.clipboard.writeText(pem);
    status.textContent = 'Key copy ho gayi. Ab GitHub ke Secret box me paste karo.';
  } catch {
    status.textContent = 'Copy nahi hua. Button dobara dabao.';
  }
});
