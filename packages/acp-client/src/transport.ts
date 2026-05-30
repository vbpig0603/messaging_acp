import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { EventEmitter } from "node:events";

export interface TransportConfig {
  command: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
}

export class Transport extends EventEmitter {
  private process: ChildProcessWithoutNullStreams | null = null;

  constructor(private config: TransportConfig) {
    super();
  }

  start(): void {
    const env = { ...process.env, ...this.config.env };

    this.process = spawn(this.config.command, this.config.args ?? [], {
      cwd: this.config.cwd,
      env,
      stdio: ["pipe", "pipe", "pipe"],
    });

    this.process.stdout.on("data", (chunk: Buffer) => {
      this.emit("data", chunk.toString());
    });
    this.process.stdout.on("error", (err: Error) => {
      this.emit("error", err);
    });

    this.process.stderr.on("data", (chunk: Buffer) => {
      this.emit("stderr", chunk.toString());
    });
    this.process.stderr.on("error", (err: Error) => {
      this.emit("error", err);
    });

    this.process.on("close", (code: number | null) => {
      this.emit("close", code);
    });

    this.process.on("error", (err: Error) => {
      this.emit("error", err);
    });
  }

  send(data: string): void {
    if (!this.process || !this.process.stdin.writable) {
      throw new Error("Transport not connected");
    }
    this.process.stdin.write(data);
  }

  stop(): void {
    if (this.process) {
      this.process.stdin.end();
      this.process.kill();
      this.process = null;
    }
  }
}
