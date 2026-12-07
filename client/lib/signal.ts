import { x25519, ed25519 } from "@noble/curves/ed25519.js";
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { getRandomBytes } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import * as FileSystem from "expo-file-system/legacy";
import type { Message } from "@/types";

type KP = { priv: string; pub: string }; // base64 encoded keys
type Init = { ik: string; ek: string; spkId: number; opkId?: number };
type Envelope = { v: 1; h: string; ct: string; init?: Init };
type Identity = { ik: KP; sik: KP; spk: { id: number; kp: KP; sig: string } };
type Session = {
  rk: string; 
  dhs: KP; 
  dhr: string | null; 
  cks: string | null; 
  ckr: string | null;
  ns: number; 
  nr: number; 
  pn: number; 
  skipped: Record<string, string>;
  myIk: string; 
  peerIk: string; 
  init?: Init; 
  lastEk?: string;
};

export type PublicBundle = {
  ik: string; 
  sik: string;
  spk: { id: number; pub: string; sig: string };
  opks: { id: number; pub: string }[];
};

export type FetchedBundle = Omit<PublicBundle, "opks"> & { opk: { id: number; pub: string } | null };
type Fetcher = (userId: string) => Promise<FetchedBundle | null>;

/* ---------- Utilities ---------- */
const te = new TextEncoder();
const td = new TextDecoder();

/**
 * Encodes a Uint8Array to a Base64 string.
 * Chunked to prevent stack overflow on large arrays in React Native.
 */
const b64 = (b: Uint8Array): string => {
  let s = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < b.length; i += chunkSize) {
    s += String.fromCharCode.apply(null, b.subarray(i, i + chunkSize) as any);
  }
  return btoa(s);
};

/**
 * Decodes a Base64 string to a Uint8Array.
 */
const unb64 = (s: string): Uint8Array => {
  const bin = atob(s);
  const o = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i);
  return o;
};

/**
 * Concatenates multiple Uint8Arrays into a single Uint8Array.
 */
const cat = (...a: Uint8Array[]): Uint8Array => {
  const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
  let p = 0;
  for (const x of a) {
    o.set(x, p);
    p += x.length;
  }
  return o;
};

/**
 * Generates a new X25519 Key Pair.
 */
const newKP = (): KP => {
  const priv = getRandomBytes(32);
  return { priv: b64(priv), pub: b64(x25519.getPublicKey(priv)) };
};

/**
 * Computes the X25519 shared secret (Diffie-Hellman).
 */
const dh = (priv: string, pub: string): Uint8Array => x25519.getSharedSecret(unb64(priv), unb64(pub));

/* ---------- Storage ---------- */
const ID_KEY = "halk_signal_identity";
const DIR = FileSystem.documentDirectory + "signal/";
const sessionFile = (peer: string) => `s_${peer.replace(/[^\w-]/g, "_")}.json`;

async function readJson<T>(name: string): Promise<T | null> {
  try { 
    return JSON.parse(await FileSystem.readAsStringAsync(DIR + name)); 
  } catch { 
    return null; 
  }
}

async function writeJson(name: string, v: unknown): Promise<void> {
  await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {});
  await FileSystem.writeAsStringAsync(DIR + name, JSON.stringify(v));
}

async function loadIdentity(): Promise<Identity | null> {
  const s = await SecureStore.getItemAsync(ID_KEY);
  return s ? JSON.parse(s) : null;
}

/**
 * Wipes all Signal Protocol data (identity, sessions, and keys).
 */
export async function wipeSignal(): Promise<void> {
  await SecureStore.deleteItemAsync(ID_KEY);
  await FileSystem.deleteAsync(DIR, { idempotent: true });
}

let ensuring: Promise<void> | null = null;

/**
 * Ensures the local identity and prekeys are generated and published.
 * Uses a locking mechanism to prevent concurrent generation.
 */
export function ensureKeys(publish: (b: PublicBundle) => Promise<unknown>): Promise<void> {
  return (ensuring ??= (async () => {
    if (await SecureStore.getItemAsync(ID_KEY)) {
      return;
    }
    
    const ik = newKP();
    const sikPriv = getRandomBytes(32);
    const sik: KP = { priv: b64(sikPriv), pub: b64(ed25519.getPublicKey(sikPriv)) };
    const spkKp = newKP();
    const sig = b64(ed25519.sign(unb64(spkKp.pub), sikPriv));
    
    const opkPrivs: Record<number, string> = {};
    const opks: { id: number; pub: string }[] = [];
    for (let id = 1; id <= 100; id++) {
      const kp = newKP();
      opkPrivs[id] = kp.priv;
      opks.push({ id, pub: kp.pub });
    }
    
    await publish({ ik: ik.pub, sik: sik.pub, spk: { id: 1, pub: spkKp.pub, sig }, opks });
    await writeJson("opks.json", opkPrivs);
    
    const identity: Identity = { ik, sik, spk: { id: 1, kp: spkKp, sig } };
    await SecureStore.setItemAsync(ID_KEY, JSON.stringify(identity));
  })().catch((e) => { 
    ensuring = null; 
    throw e; 
  }));
}

/**
 * Retrieves the current public bundle (identity, signed prekey, and one-time prekeys).
 */
export async function getPublicBundle(): Promise<PublicBundle | null> {
  const id = await loadIdentity();
  if (!id) return null;
  
  const opks = await readJson<Record<string, string>>("opks.json");
  if (!opks) return null;
  
  const opkList = Object.entries(opks).map(([id, priv]) => ({
    id: Number(id),
    pub: b64(x25519.getPublicKey(unb64(priv))),
  }));
  
  return {
    ik: id.ik.pub,
    sik: id.sik.pub,
    spk: { id: id.spk.id, pub: id.spk.kp.pub, sig: id.spk.sig },
    opks: opkList,
  };
}

/* ---------- X3DH Key Agreement ---------- */
/**
 * Derives the initial shared secret using the X3DH protocol.
 * Prepend a 32-byte 0xFF padding to the concatenated DH outputs.
 */
const x3dh = (parts: Uint8Array[]): Uint8Array =>
  hkdf(sha256, cat(new Uint8Array(32).fill(255), ...parts), new Uint8Array(32), te.encode("halk-x3dh"), 32);

/**
 * Initializes a new session as the initiator (Alice).
 * Verifies the peer's signed prekey signature before deriving the secret.
 */
async function startSession(b: FetchedBundle): Promise<Session> {
  if (!b?.ik || !b?.spk) throw new Error("Peer has no published keys");
  if (!ed25519.verify(unb64(b.spk.sig), unb64(b.spk.pub), unb64(b.sik))) {
    throw new Error("Invalid signed prekey");
  }
  
  const id = await loadIdentity();
  if (!id) throw new Error("Keys not initialized");
  
  const ek = newKP();
  const parts = [
    dh(id.ik.priv, b.spk.pub),
    dh(ek.priv, b.ik),
    dh(ek.priv, b.spk.pub)
  ];
  if (b.opk) parts.push(dh(ek.priv, b.opk.pub));
  
  const sk = x3dh(parts);
  const dhs = newKP();
  const [rk, cks] = kdfRk(b64(sk), dh(dhs.priv, b.spk.pub));
  
  return {
    rk, dhs, dhr: b.spk.pub, cks, ckr: null, ns: 0, nr: 0, pn: 0, skipped: {},
    myIk: id.ik.pub, peerIk: b.ik,
    init: { ik: id.ik.pub, ek: ek.pub, spkId: b.spk.id, opkId: b.opk?.id },
  };
}

/**
 * Initializes a new session as the responder (Bob).
 * Uses the initiator's header to derive the shared secret.
 */
async function acceptSession(init: Init): Promise<Session> {
  const id = await loadIdentity();
  if (!id || init.spkId !== id.spk.id) throw new Error("Unknown signed prekey");
  
  const parts = [
    dh(id.spk.kp.priv, init.ik),
    dh(id.ik.priv, init.ek),
    dh(id.spk.kp.priv, init.ek)
  ];
  
  if (init.opkId != null) {
    const opks = (await readJson<Record<string, string>>("opks.json")) ?? {};
    const p = opks[String(init.opkId)];
    if (!p) throw new Error("Unknown one-time prekey");
    
    parts.push(dh(p, init.ek));
    
    delete opks[String(init.opkId)];
    await writeJson("opks.json", opks);
  }
  
  return {
    rk: b64(x3dh(parts)), dhs: id.spk.kp, dhr: null, cks: null, ckr: null,
    ns: 0, nr: 0, pn: 0, skipped: {}, myIk: id.ik.pub, peerIk: init.ik, lastEk: init.ek,
  };
}

/* ---------- Double Ratchet ---------- */
const MAX_SKIP = 1000;

/**
 * Root Key Derivation Function.
 * Uses the previous Root Key as salt and the DH output as input keying material.
 */
const kdfRk = (rk: string, dhOut: Uint8Array) => {
  const o = hkdf(sha256, dhOut, unb64(rk), te.encode("halk-rk"), 64);
  return [b64(o.slice(0, 32)), b64(o.slice(32))] as const;
};

/**
 * Chain Key Derivation Function.
 * Returns the next Chain Key and the current Message Key.
 */
const kdfCk = (ck: string) => {
  const k = unb64(ck);
  return [
    b64(hmac(sha256, k, Uint8Array.of(2))), 
    b64(hmac(sha256, k, Uint8Array.of(1)))
  ] as const;
};

/**
 * Derives the AEAD key and nonce from the Message Key.
 */
const aead = (mk: string) => {
  const o = hkdf(sha256, unb64(mk), undefined, te.encode("halk-msg"), 56);
  return { key: o.slice(0, 32), nonce: o.slice(32) };
};

/**
 * Performs a DH ratchet step.
 * Updates the root key and chain keys based on the new DH output.
 */
function dhRatchet(s: Session, dhr: string): void {
  s.pn = s.ns; 
  s.ns = 0; 
  s.nr = 0; 
  s.dhr = dhr;
  
  [s.rk, s.ckr] = kdfRk(s.rk, dh(s.dhs.priv, dhr));
  s.dhs = newKP();
  [s.rk, s.cks] = kdfRk(s.rk, dh(s.dhs.priv, dhr));
}

/**
 * Skips message keys up to a certain counter.
 * Prunes old skipped keys to prevent memory exhaustion (DoS).
 */
function skipKeys(s: Session, until: number): void {
  if (!s.ckr) return;
  if (until - s.nr > MAX_SKIP) throw new Error("Too many skipped messages");
  
  while (s.nr < until) {
    const [ck, mk] = kdfCk(s.ckr);
    s.ckr = ck;
    s.skipped[`${s.dhr}:${s.nr}`] = mk;
    s.nr++;
  }
  
  const keys = Object.keys(s.skipped);
  if (keys.length > 2000) {
    for (const k of keys.slice(0, keys.length - 2000)) delete s.skipped[k];
  }
}

/**
 * Encrypts a plaintext payload using the Double Ratchet.
 * Returns the header and the ciphertext.
 */
function ratchetEncrypt(s: Session, pt: Uint8Array): { h: string; ct: Uint8Array } {
  const [ck, mk] = kdfCk(s.cks!);
  s.cks = ck;
  
  const h = JSON.stringify({ dh: s.dhs.pub, pn: s.pn, n: s.ns });
  s.ns++;
  
  const { key, nonce } = aead(mk);
  const ad = cat(unb64(s.myIk), unb64(s.peerIk), te.encode(h));
  const ct = xchacha20poly1305(key, nonce, ad).encrypt(pt);
  
  return { h, ct };
}

/**
 * Decrypts a ciphertext payload using the Double Ratchet.
 * Handles skipped messages and DH ratchet steps.
 */
function ratchetDecrypt(s: Session, hStr: string, ct: Uint8Array): Uint8Array {
  const h = JSON.parse(hStr) as { dh: string; pn: number; n: number };
  const ad = cat(unb64(s.peerIk), unb64(s.myIk), te.encode(hStr));
  
  const open = (mk: string) => {
    const { key, nonce } = aead(mk);
    return xchacha20poly1305(key, nonce, ad).decrypt(ct);
  };
  
  const sk = `${h.dh}:${h.n}`;
  if (s.skipped[sk]) {
    const pt = open(s.skipped[sk]);
    delete s.skipped[sk];
    return pt;
  }
  
  if (h.dh !== s.dhr) {
    skipKeys(s, h.pn);
    dhRatchet(s, h.dh);
  }
  
  skipKeys(s, h.n);
  
  const [ck, mk] = kdfCk(s.ckr!);
  const pt = open(mk);
  s.ckr = ck;
  s.nr++;
  
  return pt;
}

/* ---------- Concurrency Control ---------- */
const locks = new Map<string, Promise<unknown>>();

/**
 * Executes a function with an exclusive lock on a specific ID.
 * Prevents race conditions when reading/writing session states.
 */
function withLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const p = (locks.get(id) ?? Promise.resolve()).catch(() => {}).then(fn);
  locks.set(id, p);
  return p;
}

/* ---------- Public API ---------- */
/**
 * Encrypts a plaintext string for a specific peer.
 * If no session exists, fetches the peer's bundle and initiates one.
 */
export function encryptFor(peerId: string, plaintext: string, fetchBundle: Fetcher): Promise<string> {
  return withLock(peerId, async () => {
    let s = await readJson<Session>(sessionFile(peerId));
    
    if (!s) {
      const b = await fetchBundle(peerId);
      if (!b?.ik) throw new Error("Peer has no published keys");
      s = await startSession(b);
    }
    
    const { h, ct } = ratchetEncrypt(s, te.encode(plaintext));
    const env: Envelope = { v: 1, h, ct: b64(ct), ...(s.init ? { init: s.init } : {}) };
    
    await writeJson(sessionFile(peerId), s);
    return JSON.stringify(env);
  });
}

/**
 * Decrypts an envelope from a specific peer.
 * If the envelope contains an initiator header, creates a new session.
 */
export function decryptFrom(peerId: string, envelope: string): Promise<string> {
  return withLock(peerId, async () => {
    const env = JSON.parse(envelope) as Envelope;
    let s = await readJson<Session>(sessionFile(peerId));
    
    if (env.init && (!s || s.lastEk !== env.init.ek)) {
      s = await acceptSession(env.init);
    }
    
    if (!s) throw new Error("No session");
    
    const work: Session = JSON.parse(JSON.stringify(s));
    const pt = ratchetDecrypt(work, env.h, unb64(env.ct));
    
    delete work.init;
    await writeJson(sessionFile(peerId), work);
    
    return td.decode(pt);
  });
}

/**
 * Generates a safety number for identity verification.
 * Users can compare this number out-of-band to ensure no MITM attack.
 */
export async function getSafetyNumber(peerId: string): Promise<string | null> {
  const s = await readJson<Session>(sessionFile(peerId));
  if (!s) return null;
  
  const [a, b] = [s.myIk, s.peerIk].sort();
  const h = sha256(te.encode(a + b));
  return Array.from(h.slice(0, 15), (v) => String(v).padStart(3, "0")).join("").match(/.{1,5}/g)!.join(" ");
}

/* ---------- Message Helpers ---------- */
/**
 * Encrypts a message payload (content, image, video).
 */
export async function encryptMessage(peerId: string, m: Message, fetchBundle: Fetcher): Promise<Message> {
  const payload = JSON.stringify({ c: m.content, i: m.image, v: m.video });
  const encryptedContent = await encryptFor(peerId, payload, fetchBundle);
  
  return { 
    ...m, 
    content: encryptedContent, 
    image: undefined, 
    video: undefined 
  };
}

/**
 * Decrypts a message payload.
 * Returns a fallback message if decryption fails.
 */
export async function decryptMessage(peerId: string, m: Message): Promise<Message> {
  try {
    const p = JSON.parse(await decryptFrom(peerId, m.content));
    return { ...m, content: p.c, image: p.i, video: p.v };
  } catch (e) {
    console.warn("decrypt failed", e);
    return { 
      ...m, 
      content: "🔒 Não foi possível descriptografar esta mensagem", 
      image: undefined, 
      video: undefined 
    };
  }
}