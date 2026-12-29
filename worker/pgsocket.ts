// The database shows a certificate signed by its own authority. Workers' built-in TLS only trusts public ones and has no setting for another.
// So the TLS 1.3 handshake runs here, over WebCrypto (subtls), and accepts that one authority and that one host name. Nothing is sent if the check fails.
import { Duplex } from 'node:stream';
import { connect } from 'cloudflare:sockets';
import { LazyReadFunctionReadQueue, startTls } from 'subtls';

const SSL_REQUEST = new Uint8Array([0, 0, 0, 8, 4, 210, 22, 47]);
export class PinnedSocket extends Duplex {
  private raw: any; private out: any; private box: Awaited<ReturnType<typeof startTls>> | null = null; private ca: string; private last: Promise<unknown> = Promise.resolve();
  constructor(ca: string) { super(); this.ca = ca; }
  setNoDelay() { return this; } setKeepAlive() { return this; } ref() { return this; } unref() { return this; }
  connect(port: number, host: string) { this.open(port, host).then(() => { this.emit('connect'); this.pump(); }, (e) => this.destroy(e instanceof Error ? e : new Error(String(e)))); return this; }
  private async open(port: number, hostname: string) {
    this.raw = connect({ hostname, port }, { secureTransport: 'off', allowHalfOpen: false }); this.out = this.raw.writable.getWriter(); const reader = this.raw.readable.getReader();
    // Reads may also peek, so the library's own queue does the bookkeeping.
    const queue = new LazyReadFunctionReadQueue(async () => { const { value, done } = await reader.read(); return done ? undefined : value; }); const read = queue.read.bind(queue);
    await this.out.write(SSL_REQUEST); const yes = await read(1); if (yes?.[0] !== 83) throw new Error('The database did not offer TLS');
    this.box = await startTls(hostname, this.ca, read, (d) => { this.last = this.out.write(d); });
  }
  private async pump() { try { for (;;) { const d = await this.box!.read(); if (!d) break; this.push(Buffer.from(d)); } this.push(null); } catch (e) { if (!this.destroyed) this.destroy(e as Error); } }
  _read() { /* pump() pushes */ }
  _write(chunk: Uint8Array, _: string, done: (e?: Error | null) => void) { this.box!.write(new Uint8Array(chunk)).then(() => this.last).then(() => done(), done); }
  _final(done: () => void) { done(); this.destroy(); }
  _destroy(e: Error | null, done: (e: Error | null) => void) { this.raw?.close?.().catch?.(() => {}); done(e); }
}
